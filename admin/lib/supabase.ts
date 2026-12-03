import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabase = createClient(url, anon);

export function loginEmail(user: string): string {
  const raw = user.trim();
  return raw.includes("@") ? raw : `${raw.toLowerCase()}@smartcontact.app`;
}
