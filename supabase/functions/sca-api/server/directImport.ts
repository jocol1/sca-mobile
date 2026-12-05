import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { fromSca } from "./untyped.ts";
import { contactIndexAdd, contactIndexHas, loadContactIndex } from "./contactDedupe.ts";

/** Direct import writes the rows in this request. 500 rows per insert, 5000 rows per call. */
export const IMPORT_BATCH = 500;
export const IMPORT_MAX = 5000;

export type ImportContactRow = {
  full_name?: unknown;
  phone?: unknown;
  email?: unknown;
  company?: unknown;
  job_title?: unknown;
  notes?: unknown;
  city?: unknown;
};

function text(value: unknown, max = 200): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

export async function importContactsDirect(
  client: SupabaseClient,
  ownerId: string,
  input: { fileName?: unknown; kind?: unknown; contacts?: unknown },
): Promise<{ imported: number; failed: number; duplicates: number; batchId: string }> {
  if (!Array.isArray(input.contacts) || input.contacts.length === 0) throw new Error("Không có dòng nào để nhập.");
  if (input.contacts.length > IMPORT_MAX) throw new Error(`Mỗi lần nhập tối đa ${IMPORT_MAX} dòng.`);
  const kind = input.kind === "vcf" || input.kind === "xlsx" || input.kind === "csv" ? input.kind : "csv";
  const fileName = text(input.fileName, 180) ?? "import.csv";
  const created = await fromSca(client, "sca_import_batches")
    .insert({
      owner_id: ownerId,
      file_name: fileName,
      kind,
      total_rows: input.contacts.length,
      status: "importing",
      started_at: new Date().toISOString(),
    } as never)
    .select("id")
    .single() as { data: { id: string } | null; error: { message: string } | null };
  if (created.error || !created.data) throw new Error(created.error?.message ?? "Không tạo được đợt nhập.");
  const batchId = created.data.id;
  let imported = 0;
  let failed = 0;
  let duplicates = 0;
  // People already in Contact Source (or earlier in this file) are skipped and counted.
  const index = await loadContactIndex(client, ownerId);
  const rows = input.contacts as ImportContactRow[];
  for (let offset = 0; offset < rows.length; offset += IMPORT_BATCH) {
    const slice = rows.slice(offset, offset + IMPORT_BATCH);
    const payload = slice.flatMap((row, index) => {
      const fullName = text(row.full_name, 160);
      if (!fullName) return [];
      const probe = { full_name: fullName, phone: text(row.phone, 40), email: text(row.email, 120), company: text(row.company, 160) };
      if (contactIndexHas(index, probe)) {
        duplicates += 1;
        return [];
      }
      contactIndexAdd(index, probe);
      return [{
        owner_id: ownerId,
        created_by: ownerId,
        full_name: fullName,
        phone: text(row.phone, 40),
        email: text(row.email, 120),
        company: text(row.company, 160),
        job_title: text(row.job_title, 160),
        notes: text(row.notes, 2000),
        city: text(row.city, 80),
        source_kind: "import",
        import_batch_id: batchId,
        import_row_number: offset + index + 1,
      }];
    });
    failed += slice.filter((row) => !text(row.full_name, 160)).length;
    if (payload.length === 0) continue;
    const inserted = await fromSca(client, "sca_contacts").insert(payload as never);
    if (inserted.error) failed += payload.length;
    else imported += payload.length;
  }
  await fromSca(client, "sca_import_batches")
    .update({
      imported_rows: imported,
      failed_rows: failed,
      status: failed > 0 && imported === 0 && duplicates === 0 ? "failed" : "completed",
      completed_at: new Date().toISOString(),
    } as never)
    .eq("id", batchId)
    .eq("owner_id", ownerId);
  return { imported, failed, duplicates, batchId };
}
