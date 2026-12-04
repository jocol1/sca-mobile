import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { fromSca } from "./untyped.ts";

const LIST = "id, title, preview, sync_status, candidate_count, created_at, updated_at";

export async function listNotes(client: SupabaseClient, ownerId: string) {
  const { data, error } = await fromSca(client, "sca_notes")
    .select(LIST)
    .eq("owner_id", ownerId)
    .order("updated_at", { ascending: false })
    .limit(48);
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? data : [];
}

export async function createNote(client: SupabaseClient, ownerId: string, input: { title?: unknown; content?: unknown }) {
  const content = typeof input.content === "string" ? input.content.trim() : "";
  if (!content) throw new Error("Thiếu nội dung ghi chú.");
  const title = typeof input.title === "string" && input.title.trim() ? input.title.trim().slice(0, 200) : "Không tiêu đề";
  const { data, error } = await fromSca(client, "sca_notes")
    .insert({ owner_id: ownerId, title, content, body: content } as never)
    .select(`${LIST}, content`)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateNote(client: SupabaseClient, ownerId: string, id: string, input: { title?: unknown; content?: unknown }) {
  const payload: Record<string, unknown> = {};
  if (typeof input.title === "string") payload.title = input.title.trim().slice(0, 200);
  if (typeof input.content === "string") {
    payload.content = input.content;
    payload.body = input.content;
  }
  if (Object.keys(payload).length === 0) return;
  const { error } = await fromSca(client, "sca_notes").update(payload as never).eq("id", id).eq("owner_id", ownerId);
  if (error) throw new Error(error.message);
}

export async function deleteNote(client: SupabaseClient, ownerId: string, id: string) {
  const { error } = await fromSca(client, "sca_notes").delete().eq("id", id).eq("owner_id", ownerId);
  if (error) throw new Error(error.message);
}
