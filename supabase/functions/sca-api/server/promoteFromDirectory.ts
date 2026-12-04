import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { SCA_CONTACT_SOURCES, type ScaContactSource } from "../../_shared/sca/vendor/scaStages.ts";
import {
  asDirectoryRow,
  DIRECTORY_LIST_SELECT,
  DIRECTORY_VIEW,
} from "./directoryRepo.ts";
import { fromSca } from "./untyped.ts";
import { contactSourceKey, draftFromDirectoryRow } from "../../_shared/sca/core/fromDirectory.ts";
import { deriveDataStatus, isQualitySuggested, scoreDirectoryQuality } from "../../_shared/sca/core/quality.ts";
import { evaluatePromoteRow, SCA_PROMOTE_MAX, type PromoteDecision } from "../../_shared/sca/core/workspace.ts";
import type { ScaDossier } from "../../_shared/sca/types.ts";
import { insertScaDossier, listScaDossiers, setScaDossierArchived } from "./dossierRepo.ts";
import { listSmartProfiles, profileBySourceKey, upsertQualityCheck, upsertSmartProfile } from "./smartProfileRepo.ts";

export { SCA_PROMOTE_MAX, SCA_PROMOTE_BULK_HINT } from "../../_shared/sca/core/workspace.ts";

export type PromoteContactKey = { source: ScaContactSource; source_ref: string };

export type PromoteRowCode = Extract<PromoteDecision, "need_identity" | "pending_dup" | "not_found"> | "save_failed";

export type PromoteRowResult = {
  source: string;
  source_ref: string;
  ok: boolean;
  code?: PromoteRowCode;
  dossierId?: string;
  reused?: boolean;
};

export type PromoteDirectoryResult = {
  dossiers: ScaDossier[];
  created: number;
  reused: number;
  failed: number;
  results: PromoteRowResult[];
};

export function parsePromoteContacts(body: unknown): PromoteContactKey[] {
  if (!body || typeof body !== "object") throw new Error("Chọn liên hệ từ danh bạ rác trước.");
  const raw = (body as { contacts?: unknown }).contacts;
  if (!Array.isArray(raw) || raw.length === 0) throw new Error("Chọn liên hệ từ danh bạ rác trước.");
  if (raw.length > SCA_PROMOTE_MAX) throw new Error("Chọn ít liên hệ hơn rồi lọc lại.");
  const seen = new Set<string>();
  const keys: PromoteContactKey[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const source = String((item as { source?: unknown }).source ?? "");
    const source_ref = String((item as { source_ref?: unknown }).source_ref ?? "").trim();
    if (!source_ref || !(SCA_CONTACT_SOURCES as readonly string[]).includes(source)) continue;
    const key = contactSourceKey(source, source_ref);
    if (seen.has(key)) continue;
    seen.add(key);
    keys.push({ source: source as ScaContactSource, source_ref });
  }
  if (keys.length === 0) throw new Error("Chọn liên hệ từ danh bạ rác trước.");
  return keys;
}

async function loadDirectoryRows(client: SupabaseClient, keys: PromoteContactKey[]) {
  const refs = [...new Set(keys.map((item) => item.source_ref))];
  const listed = await fromSca(client, DIRECTORY_VIEW).select(DIRECTORY_LIST_SELECT).in("source_ref", refs);
  if (listed.error) throw new Error(listed.error.message);
  const want = new Set(keys.map((item) => contactSourceKey(item.source, item.source_ref)));
  return (Array.isArray(listed.data) ? listed.data : [])
    .map(asDirectoryRow)
    .filter(
      (row): row is NonNullable<ReturnType<typeof asDirectoryRow>> =>
        row != null && want.has(contactSourceKey(row.source, row.source_ref)),
    );
}

async function pendingDupKeys(client: SupabaseClient): Promise<Set<string>> {
  const listed = await fromSca(client, "sca_duplicate_suggestions")
    .select("a_source, a_ref, b_source, b_ref")
    .eq("status", "pending")
    .limit(200);
  if (listed.error) return new Set();
  const keys = new Set<string>();
  for (const raw of Array.isArray(listed.data) ? listed.data : []) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as { a_source?: string; a_ref?: string; b_source?: string; b_ref?: string };
    if (row.a_source && row.a_ref) keys.add(contactSourceKey(row.a_source, row.a_ref));
    if (row.b_source && row.b_ref) keys.add(contactSourceKey(row.b_source, row.b_ref));
  }
  return keys;
}

/** Optional "người phụ trách" from step 3; omitted means the person converting. */
export function parsePromoteAssignee(body: unknown): string | null {
  const raw = (body as { assignedTo?: unknown } | null)?.assignedTo;
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)) {
    throw new Error("Người phụ trách chưa hợp lệ.");
  }
  return raw;
}

export async function promoteDirectoryContacts(
  client: SupabaseClient,
  ownerId: string,
  keys: PromoteContactKey[],
  opts?: { assignedTo?: string | null },
): Promise<PromoteDirectoryResult> {
  const assignedTo = opts?.assignedTo ?? ownerId;
  const [rows, profiles, dups, dossiers] = await Promise.all([
    loadDirectoryRows(client, keys),
    listSmartProfiles(client, ownerId),
    pendingDupKeys(client),
    listScaDossiers(client, ownerId, { includeArchived: true }),
  ]);
  const byProfile = profileBySourceKey(profiles);
  const byDossier = new Map(
    dossiers
      .map((dossier) => [dossier.sourceKey, dossier] as const)
      .filter((entry): entry is [string, ScaDossier] => Boolean(entry[0])),
  );
  const results: PromoteRowResult[] = [];
  const out: ScaDossier[] = [];
  let created = 0;
  let reused = 0;
  let failed = 0;

  for (const key of keys) {
    const sourceKey = contactSourceKey(key.source, key.source_ref);
    const row = rows.find((item) => contactSourceKey(item.source, item.source_ref) === sourceKey);
    const profile = byProfile.get(sourceKey);
    const existing = (profile?.dossier_id ? dossiers.find((item) => item.id === profile.dossier_id) : null) ?? byDossier.get(sourceKey) ?? null;
    const draft = row ? draftFromDirectoryRow(row) : null;
    const decision = evaluatePromoteRow({
      hasRow: Boolean(row),
      hasIdentity: Boolean(draft),
      pendingDup: dups.has(sourceKey),
      strategy: profile?.status ?? (existing ? (existing.archivedAt ? "smart_archived" : "smart_active") : null),
      hasDossier: Boolean(existing),
    });

    if (decision === "need_identity" || decision === "pending_dup" || decision === "not_found") {
      results.push({ source: key.source, source_ref: key.source_ref, ok: false, code: decision });
      failed += 1;
      continue;
    }

    try {
      let dossier = existing;
      if (decision === "create") {
        if (!draft) throw new Error("need_identity");
        dossier = await insertScaDossier(client, ownerId, { ...draft, sourceKey });
        created += 1;
      } else if (decision === "reactivate" && existing?.archivedAt) {
        dossier = await setScaDossierArchived(client, ownerId, existing.id, false).catch((err) => {
          if (err instanceof Error && err.message.includes("migration")) return existing;
          throw err;
        });
        reused += 1;
      } else {
        reused += 1;
      }
      if (!dossier) throw new Error("save_failed");
      const quality = row ? scoreDirectoryQuality(row) : scoreDirectoryQuality({});
      const dataStatus = deriveDataStatus({ quality, suspectedDup: dups.has(sourceKey) });
      await upsertSmartProfile(client, ownerId, {
        source: key.source,
        source_ref: key.source_ref,
        status: "smart_active",
        data_status: dataStatus,
        dossier_id: dossier.id,
        assigned_to: assignedTo,
      });
      if (row) {
        await upsertQualityCheck(
          client,
          ownerId,
          key.source,
          key.source_ref,
          quality,
          isQualitySuggested({ quality, strategy: "smart_active" }),
        );
      }
      byProfile.set(sourceKey, {
        source: key.source,
        source_ref: key.source_ref,
        status: "smart_active",
        data_status: dataStatus,
        dossier_id: dossier.id,
        assigned_to: assignedTo,
      });
      byDossier.set(sourceKey, dossier);
      out.push(dossier);
      results.push({
        source: key.source,
        source_ref: key.source_ref,
        ok: true,
        dossierId: dossier.id,
        reused: decision !== "create",
      });
    } catch {
      results.push({
        source: key.source,
        source_ref: key.source_ref,
        ok: false,
        code: "save_failed",
      });
      failed += 1;
    }
  }

  return { dossiers: out, created, reused, failed, results };
}
