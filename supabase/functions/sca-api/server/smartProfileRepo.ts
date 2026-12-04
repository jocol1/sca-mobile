import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { contactSourceKey, splitSourceKey } from "../../_shared/sca/core/fromDirectory.ts";
import type { QualityCheck, ScaDataStatus, ScaStrategyStatus } from "../../_shared/sca/core/quality.ts";
import type { ScaDossier } from "../../_shared/sca/types.ts";
import { listScaDossiers } from "./dossierRepo.ts";
import { isMissingScaSchema } from "./schemaError.ts";

export type ScaSmartProfile = {
  source: string;
  source_ref: string;
  status: ScaStrategyStatus;
  data_status: ScaDataStatus;
  dossier_id: string | null;
  assigned_to: string | null;
};

const PROFILE_COLUMNS = "source, source_ref, status, data_status, dossier_id, assigned_to";

function asProfile(raw: unknown): ScaSmartProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const source = typeof row.source === "string" ? row.source : "";
  const source_ref = typeof row.source_ref === "string" ? row.source_ref : "";
  const status = row.status;
  const data_status = row.data_status;
  if (!source || !source_ref) return null;
  if (status !== "source" && status !== "smart_active" && status !== "smart_archived") return null;
  const data: ScaDataStatus =
    data_status === "valid" ||
    data_status === "needs_data" ||
    data_status === "suspected_dup" ||
    data_status === "merged" ||
    data_status === "discarded"
      ? data_status
      : "unprocessed";
  return {
    source,
    source_ref,
    status,
    data_status: data,
    dossier_id: typeof row.dossier_id === "string" ? row.dossier_id : null,
    assigned_to: typeof row.assigned_to === "string" ? row.assigned_to : null,
  };
}

function profilesFromDossiers(dossiers: ScaDossier[]): ScaSmartProfile[] {
  const items: ScaSmartProfile[] = [];
  for (const dossier of dossiers) {
    const key = dossier.sourceKey ?? null;
    const split = key ? splitSourceKey(key) : null;
    if (!split) continue;
    items.push({
      source: split.source,
      source_ref: split.source_ref,
      status: dossier.archivedAt ? "smart_archived" : "smart_active",
      data_status: "valid",
      dossier_id: dossier.id,
      assigned_to: null,
    });
  }
  return items;
}

export async function listSmartProfiles(client: SupabaseClient, ownerId: string): Promise<ScaSmartProfile[]> {
  const listed = await client.from("sca_smart_profiles")
    .select(PROFILE_COLUMNS)
    .eq("owner_id", ownerId)
    .limit(2000);
  if (!listed.error) {
    return (Array.isArray(listed.data) ? listed.data : []).map(asProfile).filter((row): row is ScaSmartProfile => Boolean(row));
  }
  if (!isMissingScaSchema(listed.error)) throw new Error(listed.error.message);
  return profilesFromDossiers(await listScaDossiers(client, ownerId, { includeArchived: true }));
}

export async function upsertSmartProfile(
  client: SupabaseClient,
  ownerId: string,
  input: {
    source: string;
    source_ref: string;
    status: ScaStrategyStatus;
    data_status: ScaDataStatus;
    dossier_id: string | null;
    assigned_to: string | null;
  },
): Promise<void> {
  const now = new Date().toISOString();
  const payload = {
    owner_id: ownerId,
    source: input.source,
    source_ref: input.source_ref,
    status: input.status,
    data_status: input.data_status,
    dossier_id: input.dossier_id,
    assigned_to: input.assigned_to ?? ownerId,
    activated_at: input.status === "smart_active" ? now : null,
    archived_at: input.status === "smart_archived" || input.status === "source" ? now : null,
    updated_at: now,
  };
  const saved = await client.from("sca_smart_profiles").upsert(payload, {
    onConflict: "owner_id,source,source_ref",
  });
  if (saved.error && !isMissingScaSchema(saved.error)) throw new Error(saved.error.message);
}

export async function upsertQualityCheck(
  client: SupabaseClient,
  ownerId: string,
  source: string,
  sourceRef: string,
  quality: QualityCheck,
  suggested: boolean,
): Promise<void> {
  const saved = await client.from("sca_contact_quality_checks").upsert(
    {
      owner_id: ownerId,
      source,
      source_ref: sourceRef,
      has_name: quality.hasName,
      has_phone_or_email: quality.hasPhoneOrEmail,
      has_company_or_title: quality.hasCompanyOrTitle,
      format_ok: quality.formatOk,
      has_source_and_date: quality.hasSourceAndDate,
      suggested,
      computed_at: new Date().toISOString(),
    },
    { onConflict: "owner_id,source,source_ref" },
  );
  if (saved.error && !isMissingScaSchema(saved.error)) throw new Error(saved.error.message);
}

export function profileBySourceKey(items: ScaSmartProfile[]): Map<string, ScaSmartProfile> {
  return new Map(items.map((item) => [contactSourceKey(item.source, item.source_ref), item]));
}
