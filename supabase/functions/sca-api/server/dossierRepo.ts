import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "npm:zod@4.4.3";
import { SCA_EXCERPT_MAX, SCA_FIELD_MAX, SCA_LIST_LIMIT, SCA_SOURCE_MAX, scaValueMaxOf } from "../../_shared/sca/constants.ts";
import { hasRequiredIdentity } from "../../_shared/sca/fieldInput.ts";
import { readSourceKey } from "../../_shared/sca/core/fromDirectory.ts";
import { readStoredAnalysis } from "../../_shared/sca/core/analyze.ts";
import { sortDossiers } from "../../_shared/sca/core/person.ts";
import { displayNameFromFields } from "../../_shared/sca/core/review.ts";
import { SCA_FIELD_KEYS, SCA_KINDS, type ScaAiAnalysis, type ScaDossier, type ScaSavedField } from "../../_shared/sca/types.ts";
import { isMissingScaSchema } from "./schemaError.ts";

const savedFieldSchema = z
  .object({
    key: z.enum(SCA_FIELD_KEYS),
    value: z.string().trim().min(1),
    kind: z.enum(SCA_KINDS),
    excerpt: z.string().trim().max(SCA_EXCERPT_MAX).optional().default(""),
  })
  .superRefine((field, ctx) => {
    const max = scaValueMaxOf(field.key);
    if (field.value.length > max) ctx.addIssue({ code: "custom", message: "too long", path: ["value"] });
  });

const saveSchema = z.object({
  sourceText: z.string().trim().min(1).max(SCA_SOURCE_MAX),
  fields: z.array(savedFieldSchema).max(SCA_FIELD_MAX),
});

export type ScaSaveInput = z.infer<typeof saveSchema>;

export function parseSaveInput(body: unknown): { sourceText: string; fields: ScaSavedField[] } {
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) throw new Error("Hồ sơ chưa hợp lệ. Duyệt lại các trường rồi lưu.");
  if (!hasRequiredIdentity(parsed.data.fields)) throw new Error("Cần bí danh hoặc tên trước khi lưu.");
  return parsed.data;
}

export function parseDossierId(value: unknown): string {
  const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) throw new Error("Hồ sơ chưa hợp lệ. Duyệt lại các trường rồi lưu.");
  return parsed.data;
}

type DossierRow = {
  id: string;
  display_name: string;
  source_text: string;
  fields: unknown;
  created_at: string;
  source_key?: string | null;
  archived_at?: string | null;
  is_favorite?: boolean | null;
  pinned_at?: string | null;
};

function mapRow(row: DossierRow): ScaDossier {
  const fields = z.array(savedFieldSchema).max(SCA_FIELD_MAX).safeParse(row.fields);
  return {
    id: row.id,
    displayName: row.display_name,
    sourceText: row.source_text,
    fields: fields.success ? fields.data : [],
    createdAt: row.created_at,
    sourceKey: row.source_key ?? readSourceKey(row.source_text),
    archivedAt: row.archived_at ?? null,
    // Only read paths select these; writes return without them and the client keeps what it had.
    ...(typeof row.is_favorite === "boolean" ? { isFavorite: row.is_favorite } : {}),
    ...(row.pinned_at !== undefined ? { pinnedAt: row.pinned_at } : {}),
  };
}

const DOSSIER_COLUMNS = "id, display_name, source_text, fields, created_at, source_key, archived_at";
/** Reads also want the star and pin; until those columns exist they fall back. */
const DOSSIER_COLUMNS_READ = `${DOSSIER_COLUMNS}, is_favorite, pinned_at`;
const DOSSIER_COLUMNS_FAVORITE = `${DOSSIER_COLUMNS}, is_favorite`;
const DOSSIER_COLUMNS_BASE = "id, display_name, source_text, fields, created_at";

function dossierErrorMessage(error: { code?: string; message?: string } | null, fallback: string): string {
  if (error?.code === "42P01" || error?.code === "PGRST205") {
    return "Chưa có bảng hồ sơ SCA. Chạy migration sca_dossiers rồi lưu lại.";
  }
  return fallback;
}

export async function listScaDossiers(
  client: SupabaseClient,
  ownerId: string,
  options?: { includeArchived?: boolean },
): Promise<ScaDossier[]> {
  const run = (columns: string, hideArchived: boolean) => {
    let query = client
      .from("sca_dossiers")
      .select(columns)
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(SCA_LIST_LIMIT);
    if (hideArchived) query = query.is("archived_at", null);
    return query;
  };
  let listed = await run(DOSSIER_COLUMNS_READ, !options?.includeArchived);
  if (listed.error && isMissingScaSchema(listed.error)) listed = await run(DOSSIER_COLUMNS_FAVORITE, !options?.includeArchived);
  if (listed.error && isMissingScaSchema(listed.error)) listed = await run(DOSSIER_COLUMNS, !options?.includeArchived);
  if (listed.error && isMissingScaSchema(listed.error)) {
    listed = await run(DOSSIER_COLUMNS_BASE, false);
  }
  if (listed.error) throw new Error(dossierErrorMessage(listed.error, "Không tải được hồ sơ đã lưu."));
  const rows = (listed.data ?? []).map((row) => mapRow(row as unknown as DossierRow));
  const live = options?.includeArchived ? rows : rows.filter((row) => !row.archivedAt);
  return sortDossiers(live);
}

export async function insertScaDossier(
  client: SupabaseClient,
  ownerId: string,
  input: { sourceText: string; fields: ScaSavedField[]; sourceKey?: string | null },
): Promise<ScaDossier> {
  const displayName = displayNameFromFields(input.fields, input.sourceText);
  const sourceKey = input.sourceKey ?? readSourceKey(input.sourceText);
  const withKey = await client
    .from("sca_dossiers")
    .insert({
      owner_id: ownerId,
      display_name: displayName,
      source_text: input.sourceText,
      fields: input.fields,
      source_key: sourceKey,
    })
    .select(DOSSIER_COLUMNS)
    .single();
  if (!withKey.error && withKey.data) return mapRow(withKey.data as DossierRow);
  if (withKey.error && !isMissingScaSchema(withKey.error)) {
    throw new Error(dossierErrorMessage(withKey.error, "Không lưu được hồ sơ."));
  }
  const fallback = await client
    .from("sca_dossiers")
    .insert({
      owner_id: ownerId,
      display_name: displayName,
      source_text: input.sourceText,
      fields: input.fields,
    })
    .select(DOSSIER_COLUMNS_BASE)
    .single();
  if (fallback.error || !fallback.data) throw new Error(dossierErrorMessage(fallback.error, "Không lưu được hồ sơ."));
  return mapRow(fallback.data as DossierRow);
}

export async function updateScaDossier(
  client: SupabaseClient,
  ownerId: string,
  id: string,
  input: { sourceText: string; fields: ScaSavedField[] },
): Promise<ScaDossier> {
  const displayName = displayNameFromFields(input.fields, input.sourceText);
  const withKey = await client
    .from("sca_dossiers")
    .update({
      display_name: displayName,
      source_text: input.sourceText,
      fields: input.fields,
      source_key: readSourceKey(input.sourceText),
    })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select(DOSSIER_COLUMNS)
    .single();
  if (!withKey.error && withKey.data) return mapRow(withKey.data as DossierRow);
  if (withKey.error && !isMissingScaSchema(withKey.error)) {
    throw new Error(dossierErrorMessage(withKey.error, "Không lưu được hồ sơ."));
  }
  const fallback = await client
    .from("sca_dossiers")
    .update({
      display_name: displayName,
      source_text: input.sourceText,
      fields: input.fields,
    })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select(DOSSIER_COLUMNS_BASE)
    .single();
  if (fallback.error || !fallback.data) throw new Error(dossierErrorMessage(fallback.error, "Không lưu được hồ sơ."));
  return mapRow(fallback.data as DossierRow);
}

const MISSING_ANALYSIS_COLUMN =
  "Chưa có cột lưu phân tích AI. Chạy migration sca_dossier_ai_analysis rồi thử lại.";

/** One dossier the user owns, or null. */
export async function getScaDossier(client: SupabaseClient, ownerId: string, id: string): Promise<ScaDossier | null> {
  const run = (columns: string) =>
    client.from("sca_dossiers").select(columns).eq("id", id).eq("owner_id", ownerId).maybeSingle();
  let read = await run(DOSSIER_COLUMNS_READ);
  if (read.error && isMissingScaSchema(read.error)) read = await run(DOSSIER_COLUMNS);
  if (read.error && isMissingScaSchema(read.error)) read = await run(DOSSIER_COLUMNS_BASE);
  if (read.error) throw new Error(dossierErrorMessage(read.error, "Không tải được hồ sơ."));
  return read.data ? mapRow(read.data as unknown as DossierRow) : null;
}

/** Stored AI analysis; `available: false` while the column is not migrated yet. */
export async function getScaAnalysis(
  client: SupabaseClient,
  ownerId: string,
  id: string,
): Promise<{ analysis: ScaAiAnalysis | null; available: boolean }> {
  const { data, error } = await client
    .from("sca_dossiers")
    .select("ai_analysis")
    .eq("id", id)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error && isMissingScaSchema(error)) return { analysis: null, available: false };
  if (error) throw new Error(dossierErrorMessage(error, "Không tải được phân tích AI."));
  return { analysis: readStoredAnalysis((data as { ai_analysis?: unknown } | null)?.ai_analysis), available: true };
}

export async function saveScaAnalysis(
  client: SupabaseClient,
  ownerId: string,
  id: string,
  analysis: ScaAiAnalysis,
): Promise<void> {
  const { error } = await client
    .from("sca_dossiers")
    .update({ ai_analysis: analysis })
    .eq("id", id)
    .eq("owner_id", ownerId);
  if (error && isMissingScaSchema(error)) throw new Error(MISSING_ANALYSIS_COLUMN);
  if (error) throw new Error(dossierErrorMessage(error, "Không lưu được phân tích AI."));
}

/** Accepting proposals changes fields and the pending list in one write. */
export async function saveScaFieldsAndAnalysis(
  client: SupabaseClient,
  ownerId: string,
  dossier: ScaDossier,
  fields: ScaSavedField[],
  analysis: ScaAiAnalysis,
): Promise<ScaDossier> {
  const { data, error } = await client
    .from("sca_dossiers")
    .update({
      display_name: displayNameFromFields(fields, dossier.sourceText),
      fields,
      ai_analysis: analysis,
    })
    .eq("id", dossier.id)
    .eq("owner_id", ownerId)
    .select(DOSSIER_COLUMNS)
    .single();
  if (error && isMissingScaSchema(error)) throw new Error(MISSING_ANALYSIS_COLUMN);
  if (error || !data) throw new Error(dossierErrorMessage(error, "Không lưu được hồ sơ."));
  return mapRow(data as unknown as DossierRow);
}

export async function setScaDossierFavorite(
  client: SupabaseClient,
  ownerId: string,
  id: string,
  favorite: boolean,
): Promise<void> {
  const { data, error } = await client
    .from("sca_dossiers")
    .update({ is_favorite: favorite })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select("id")
    .maybeSingle();
  if (error && isMissingScaSchema(error)) {
    throw new Error("Chưa có cột yêu thích. Chạy migration sca_dossier_favorite rồi thử lại.");
  }
  if (error) throw new Error(dossierErrorMessage(error, "Không lưu được yêu thích."));
  if (!data) throw new Error("Không tìm thấy hồ sơ này.");
}

export async function setScaDossierPinned(
  client: SupabaseClient,
  ownerId: string,
  id: string,
  pinned: boolean,
): Promise<void> {
  const { data, error } = await client
    .from("sca_dossiers")
    .update({ pinned_at: pinned ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select("id")
    .maybeSingle();
  if (error && isMissingScaSchema(error)) {
    throw new Error("Chưa có cột ghim. Chạy migration sca_dossier_pinned rồi thử lại.");
  }
  if (error) throw new Error(dossierErrorMessage(error, "Không lưu được ghim."));
  if (!data) throw new Error("Không tìm thấy hồ sơ này.");
}

export async function setScaDossierArchived(
  client: SupabaseClient,
  ownerId: string,
  id: string,
  archived: boolean,
): Promise<ScaDossier> {
  const { data, error } = await client
    .from("sca_dossiers")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select(DOSSIER_COLUMNS)
    .single();
  if (error || !data) {
    if (isMissingScaSchema(error)) {
      throw new Error("Chưa có cột lưu trữ hồ sơ. Chạy migration sca_source_workspace rồi thử lại.");
    }
    throw new Error(dossierErrorMessage(error, "Không cập nhật được hồ sơ."));
  }
  return mapRow(data as DossierRow);
}
