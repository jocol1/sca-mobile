import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { isEmptyNetworkNote, networkPersonKey, type ScaNetworkNote, type ScaNetworkNoteInput } from "../../_shared/sca/core/networkNotes.ts";
import { isMissingScaSchema } from "./schemaError.ts";

const COLUMNS = "person_key, person_name, highlight, resources, note, company, title, sector, phone, updated_at";
const MISSING_TABLE = "Chưa có bảng ghi chú mạng lưới. Chạy migration sca_network_notes rồi thử lại.";

type NoteRow = {
  person_key: string;
  person_name: string;
  highlight: string;
  resources: string;
  note: string;
  company: string;
  title: string;
  sector: string;
  phone: string;
  updated_at: string;
};

const mapRow = (row: NoteRow): ScaNetworkNote => ({
  personKey: row.person_key,
  personName: row.person_name,
  highlight: row.highlight ?? "",
  resources: row.resources ?? "",
  note: row.note ?? "",
  company: row.company ?? "",
  title: row.title ?? "",
  sector: row.sector ?? "",
  phone: row.phone ?? "",
  updatedAt: row.updated_at,
});

/** Every saved note of one dossier's network; `available: false` while the table is not migrated yet. */
export async function listNetworkNotes(
  client: SupabaseClient,
  ownerId: string,
  dossierId: string,
): Promise<{ notes: ScaNetworkNote[]; available: boolean }> {
  const { data, error } = await client.from("sca_network_notes").select(COLUMNS).eq("owner_id", ownerId).eq("dossier_id", dossierId);
  if (error && isMissingScaSchema(error)) return { notes: [], available: false };
  if (error) throw new Error("Không tải được ghi chú mạng lưới.");
  return { notes: ((data ?? []) as NoteRow[]).map(mapRow), available: true };
}

/** Saves one person's note; an all-empty note removes the row. */
export async function saveNetworkNote(
  client: SupabaseClient,
  ownerId: string,
  dossierId: string,
  input: ScaNetworkNoteInput,
): Promise<ScaNetworkNote | null> {
  const personKey = networkPersonKey(input.personName);
  if (isEmptyNetworkNote(input)) {
    const { error } = await client.from("sca_network_notes").delete().eq("owner_id", ownerId).eq("dossier_id", dossierId).eq("person_key", personKey);
    if (error) throw new Error(isMissingScaSchema(error) ? MISSING_TABLE : "Không xoá được ghi chú.");
    return null;
  }
  const { data, error } = await client
    .from("sca_network_notes")
    .upsert(
      {
        owner_id: ownerId,
        dossier_id: dossierId,
        person_key: personKey,
        person_name: input.personName,
        highlight: input.highlight,
        resources: input.resources,
        note: input.note,
        company: input.company,
        title: input.title,
        sector: input.sector,
        phone: input.phone,
      },
      { onConflict: "dossier_id,person_key" },
    )
    .select(COLUMNS)
    .single();
  if (error) throw new Error(isMissingScaSchema(error) ? MISSING_TABLE : "Không lưu được ghi chú.");
  return mapRow(data as NoteRow);
}
