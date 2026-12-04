import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

export type UserNote = { id: string; title: string; content: string };

/** Personal notes live in `sca_notes` (web `notes`). `content` is mirrored onto `body`. */
export async function listUserNotes(client: SupabaseClient, userId: string, limit = 40): Promise<UserNote[]> {
  const { data, error } = await client
    .from("sca_notes")
    .select("id, title, content")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 80));
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const item = row as { id: string; title?: string | null; content?: string | null };
    return { id: item.id, title: item.title ?? "", content: item.content ?? "" };
  });
}
