import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import type { ScaAiLang, ScaTranslationStatus } from "../../_shared/sca/i18n/core.ts";
import { isMissingScaSchema } from "./schemaError.ts";

/** Stored AI / edited translations of the module's texts (table sca_ui_translations). */
export type ScaUiTranslation = { id: string; hash: string; text: string; status: ScaTranslationStatus; updatedAt: string };

const MISSING_TABLE = "Chưa có bảng bản dịch. Chạy migration sca_i18n rồi thử lại.";

type Row = { msg_id: string; source_hash: string; text: string; status: ScaTranslationStatus; updated_at: string };

const mapRow = (row: Row): ScaUiTranslation => ({ id: row.msg_id, hash: row.source_hash, text: row.text, status: row.status, updatedAt: row.updated_at });

/** All stored rows of one language; `available: false` while the table is not migrated yet. */
export async function listUiTranslations(client: SupabaseClient, lang: ScaAiLang): Promise<{ rows: ScaUiTranslation[]; available: boolean }> {
  const rows: ScaUiTranslation[] = [];
  // PostgREST caps a page at 1000 rows; the module has a little under 2000 texts.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client
      .from("sca_ui_translations")
      .select("msg_id, source_hash, text, status, updated_at")
      .eq("lang", lang)
      .order("msg_id")
      .range(from, from + 999);
    if (error && isMissingScaSchema(error)) return { rows: [], available: false };
    if (error) throw new Error("Không tải được bản dịch.");
    rows.push(...((data ?? []) as Row[]).map(mapRow));
    if (!data || data.length < 1000) break;
  }
  return { rows, available: true };
}

/** AI results: new keys, or keys whose source changed. Edited (reviewed/approved) rows are only replaced when stale. */
export async function saveAiTranslations(
  admin: SupabaseClient,
  lang: ScaAiLang,
  rows: { id: string; hash: string; text: string }[],
): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await admin.from("sca_ui_translations").upsert(
    rows.map((row) => ({ lang, msg_id: row.id, source_hash: row.hash, text: row.text, status: "ai_draft", updated_by: null, updated_at: new Date().toISOString() })),
    { onConflict: "lang,msg_id" },
  );
  if (error) throw new Error(isMissingScaSchema(error) ? MISSING_TABLE : "Không lưu được bản dịch.");
}

/** Admin edit / review: the text now matches the current source. */
export async function updateUiTranslation(
  admin: SupabaseClient,
  input: { lang: ScaAiLang; id: string; hash: string; text: string; status: ScaTranslationStatus; userId: string },
): Promise<void> {
  const { error } = await admin.from("sca_ui_translations").upsert(
    {
      lang: input.lang,
      msg_id: input.id,
      source_hash: input.hash,
      text: input.text,
      status: input.status,
      updated_by: input.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "lang,msg_id" },
  );
  if (error) throw new Error(isMissingScaSchema(error) ? MISSING_TABLE : "Không lưu được bản dịch.");
}

/** Drop a translation so it is translated again by AI. */
export async function deleteUiTranslation(admin: SupabaseClient, lang: ScaAiLang, id: string): Promise<void> {
  const { error } = await admin.from("sca_ui_translations").delete().eq("lang", lang).eq("msg_id", id);
  if (error) throw new Error(isMissingScaSchema(error) ? MISSING_TABLE : "Không xoá được bản dịch.");
}
