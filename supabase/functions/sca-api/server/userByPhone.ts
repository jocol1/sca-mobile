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
