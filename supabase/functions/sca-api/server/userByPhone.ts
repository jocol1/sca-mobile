import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { chatPhoneOf } from "../../_shared/sca/core/person.ts";

export async function findUserIdByPhone(
  client: SupabaseClient,
  phone: string,
  exceptUserId: string,
): Promise<string | null> {
  const { data, error } = await client.rpc("sca_user_id_by_phone", { raw: phone });
  if (error) throw error;
  const id = typeof data === "string" ? data : null;
  if (!id || id === exceptUserId) return null;
  return id;
}

/** phone → user id. Uses the batch RPC when it exists, else one lookup per number. */
export async function findUserIdsByPhones(
  client: SupabaseClient,
  phones: string[],
  exceptUserId: string,
): Promise<Map<string, string>> {
  const unique = [...new Set(phones.map((phone) => chatPhoneOf(phone)).filter((phone): phone is string => Boolean(phone)))];
  const out = new Map<string, string>();
  if (unique.length === 0) return out;
  const batch = await client.rpc("sca_user_ids_by_phones", { raws: unique });
  if (!batch.error && Array.isArray(batch.data)) {
    for (const row of batch.data as { norm_phone?: unknown; user_id?: unknown }[]) {
      const phone = typeof row.norm_phone === "string" ? chatPhoneOf(row.norm_phone) : null;
      const id = typeof row.user_id === "string" ? row.user_id : "";
      if (phone && id && id !== exceptUserId && !out.has(phone)) out.set(phone, id);
    }
    return out;
  }
  for (const phone of unique) {
    const id = await findUserIdByPhone(client, phone, exceptUserId);
    if (id) out.set(phone, id);
  }
  return out;
}

/** Phones and emails of saved people → app account ids (account phone/email, profile or sign-in). */
export async function findUserIdsByContacts(
  client: SupabaseClient,
  phones: string[],
  emails: string[],
  exceptUserId: string,
): Promise<{ byPhone: Map<string, string>; byEmail: Map<string, string> }> {
  const byPhone = new Map<string, string>();
  const byEmail = new Map<string, string>();
  const phoneList = [...new Set(phones.map((phone) => chatPhoneOf(phone)).filter((phone): phone is string => Boolean(phone)))];
  const emailList = [...new Set(emails.map((email) => email.trim().toLowerCase()).filter((email) => email.includes("@")))];
  if (phoneList.length === 0 && emailList.length === 0) return { byPhone, byEmail };
  const { data, error } = await client.rpc("sca_user_ids_by_contacts", { phones: phoneList, emails: emailList });
  if (error) throw error;
  for (const row of (data ?? []) as { kind?: unknown; match_key?: unknown; user_id?: unknown }[]) {
    const id = typeof row.user_id === "string" ? row.user_id : "";
    const key = typeof row.match_key === "string" ? row.match_key : "";
    if (!id || !key || id === exceptUserId) continue;
    if (row.kind === "phone") {
      const phone = chatPhoneOf(key);
      if (phone && !byPhone.has(phone)) byPhone.set(phone, id);
    } else if (row.kind === "email" && !byEmail.has(key)) {
      byEmail.set(key, id);
    }
  }
  return { byPhone, byEmail };
}
