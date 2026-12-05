import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { fromSca } from "./untyped.ts";

/**
 * Who is already in Contact Source, so import and Google sync skip them and say how many.
 * Same person = same phone (last 9 digits, so 0901… and +84 901… match) or same email;
 * a row with neither matches on name + company.
 */
export type ContactIndex = { phones: Set<string>; emails: Set<string>; names: Set<string> };

type Row = { full_name?: string | null; phone?: string | null; email?: string | null; company?: string | null };

function phoneKey(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 8 ? digits.slice(-9) : "";
}

function emailKey(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

function nameKey(row: Row): string {
  const name = (row.full_name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return name ? `${name}|${(row.company ?? "").trim().toLowerCase()}` : "";
}

export function emptyContactIndex(): ContactIndex {
  return { phones: new Set(), emails: new Set(), names: new Set() };
}

export function contactIndexHas(index: ContactIndex, row: Row): boolean {
  const phone = phoneKey(row.phone);
  const email = emailKey(row.email);
  if (phone && index.phones.has(phone)) return true;
  if (email && index.emails.has(email)) return true;
  if (!phone && !email) {
    const name = nameKey(row);
    return Boolean(name) && index.names.has(name);
  }
  return false;
}

export function contactIndexAdd(index: ContactIndex, row: Row): void {
  const phone = phoneKey(row.phone);
  const email = emailKey(row.email);
  if (phone) index.phones.add(phone);
  if (email) index.emails.add(email);
  const name = nameKey(row);
  if (name) index.names.add(name);
}

/** Everyone the user has in Contact Source (archived included), read 1000 rows at a time. */
export async function loadContactIndex(client: SupabaseClient, ownerId: string): Promise<ContactIndex> {
  const index = emptyContactIndex();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await fromSca(client, "sca_contacts")
      .select("full_name, phone, email, company")
      .eq("owner_id", ownerId)
      .order("id", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Row[];
    rows.forEach((row) => contactIndexAdd(index, row));
    if (rows.length < 1000) break;
  }
  return index;
}
