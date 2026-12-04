import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { LIBRARY_BUCKET, findLibraryDuplicate, isLibraryKind, type LibraryDraft, type LibraryTag, type ScaLibraryItem } from "../../_shared/sca/core/library.ts";
import { libraryForPrompt } from "../../_shared/sca/core/librarySummary.ts";
import { getScaDossier } from "./dossierRepo.ts";
import { isMissingScaSchema } from "./schemaError.ts";

const MISSING = "Chưa có bảng tài liệu. Chạy migration sca_library rồi thử lại.";
const COLUMNS =
  "id, kind, title, url, source_name, storage_path, file_name, mime, size_bytes, note, tags, captured_at, pinned, use_in_ai, ai_summary, created_at";

type Row = {
  id: string;
  kind: string;
  title: string;
  url: string;
  source_name: string;
  storage_path: string | null;
  file_name: string;
  mime: string;
  size_bytes: number;
  note: string;
  tags: string[] | null;
  captured_at: string;
  pinned: boolean;
  use_in_ai: boolean;
  ai_summary: string;
  created_at: string;
};

function mapRow(row: Row): ScaLibraryItem {
  return {
    id: row.id,
    kind: isLibraryKind(row.kind) ? row.kind : "note",
    title: row.title,
    url: row.url ?? "",
    sourceName: row.source_name ?? "",
    storagePath: row.storage_path,
    fileName: row.file_name ?? "",
    mime: row.mime ?? "",
    sizeBytes: row.size_bytes ?? 0,
    note: row.note ?? "",
    tags: (row.tags ?? []).filter((tag): tag is LibraryTag =>
      tag === "work" || tag === "personal" || tag === "press" || tag === "photo" || tag === "legal" || tag === "other",
    ),
    capturedAt: row.captured_at,
    pinned: row.pinned,
    useInAi: row.use_in_ai,
    aiSummary: row.ai_summary ?? "",
    createdAt: row.created_at,
  };
}

export async function listLibraryItems(
  client: SupabaseClient,
  ownerId: string,
  dossierId: string,
): Promise<{ items: ScaLibraryItem[]; available: boolean }> {
  const { data, error } = await client
    .from("sca_library_items")
    .select(COLUMNS)
    .eq("owner_id", ownerId)
    .eq("dossier_id", dossierId)
    .order("pinned", { ascending: false })
    .order("captured_at", { ascending: false });
  if (error && isMissingScaSchema(error)) return { items: [], available: false };
  if (error) throw new Error("Không tải được tài liệu.");
  return { items: ((data ?? []) as Row[]).map(mapRow), available: true };
}

export async function libraryPromptForDossier(
  client: SupabaseClient,
  ownerId: string,
  dossierId: string,
  itemIds?: readonly string[],
  deep = false,
): Promise<string> {
  const { items } = await listLibraryItems(client, ownerId, dossierId);
  return libraryForPrompt(items, itemIds, deep);
}

export async function insertLibraryItem(
  client: SupabaseClient,
  ownerId: string,
  dossierId: string,
  draft: LibraryDraft,
): Promise<ScaLibraryItem> {
  const listed = await listLibraryItems(client, ownerId, dossierId);
  if (!listed.available) throw new Error(MISSING);
  const existing = findLibraryDuplicate(listed.items, draft);
  if (existing) return existing;
  const { data, error } = await client
    .from("sca_library_items")
    .insert({
      owner_id: ownerId,
      dossier_id: dossierId,
      kind: draft.kind,
      title: draft.title,
      url: draft.url ?? "",
      source_name: draft.sourceName ?? "",
      storage_path: draft.storagePath ?? null,
      file_name: draft.fileName ?? "",
      mime: draft.mime ?? "",
      size_bytes: draft.sizeBytes ?? 0,
      note: draft.note ?? "",
      tags: draft.tags ?? [],
      captured_at: draft.capturedAt ?? undefined,
    })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(isMissingScaSchema(error) ? MISSING : "Không lưu được tài liệu.");
  return mapRow(data as Row);
}

export async function updateLibraryItem(
  client: SupabaseClient,
  ownerId: string,
  itemId: string,
  patch: Partial<Pick<ScaLibraryItem, "title" | "note" | "tags" | "pinned" | "useInAi" | "sourceName" | "aiSummary" | "url" | "capturedAt">>,
): Promise<ScaLibraryItem> {
  const row: Record<string, unknown> = {};
  if (patch.url != null) row.url = patch.url;
  if (patch.capturedAt != null) row.captured_at = patch.capturedAt;
  if (patch.title != null) row.title = patch.title;
  if (patch.note != null) row.note = patch.note;
  if (patch.tags != null) row.tags = patch.tags;
  if (patch.pinned != null) row.pinned = patch.pinned;
  if (patch.useInAi != null) row.use_in_ai = patch.useInAi;
  if (patch.sourceName != null) row.source_name = patch.sourceName;
  if (patch.aiSummary != null) row.ai_summary = patch.aiSummary;
  const { data, error } = await client
    .from("sca_library_items")
    .update(row)
    .eq("owner_id", ownerId)
    .eq("id", itemId)
    .select(COLUMNS)
    .single();
  if (error) throw new Error(isMissingScaSchema(error) ? MISSING : "Không cập nhật được tài liệu.");
  return mapRow(data as Row);
}

export async function getLibraryItem(
  client: SupabaseClient,
  ownerId: string,
  itemId: string,
): Promise<ScaLibraryItem | null> {
  const { data, error } = await client.from("sca_library_items").select(COLUMNS).eq("owner_id", ownerId).eq("id", itemId).maybeSingle();
  if (error) throw new Error(isMissingScaSchema(error) ? MISSING : "Không tải được tài liệu.");
  return data ? mapRow(data as Row) : null;
}

export async function deleteLibraryItem(
  client: SupabaseClient,
  ownerId: string,
  itemId: string,
): Promise<void> {
  const { data, error } = await client
    .from("sca_library_items")
    .delete()
    .eq("owner_id", ownerId)
    .eq("id", itemId)
    .select("storage_path")
    .maybeSingle();
  if (error) throw new Error(isMissingScaSchema(error) ? MISSING : "Không xoá được tài liệu.");
  const path = (data as { storage_path?: string | null } | null)?.storage_path;
  if (!path) return;
  const { count } = await client.from("sca_library_items").select("id", { count: "exact", head: true }).eq("storage_path", path);
  if (!count) await client.storage.from(LIBRARY_BUCKET).remove([path]);
}

export async function copyLibraryItem(
  client: SupabaseClient,
  ownerId: string,
  itemId: string,
  targetDossierId: string,
): Promise<ScaLibraryItem> {
  const item = await getLibraryItem(client, ownerId, itemId);
  if (!item) throw new Error("Không tìm thấy tài liệu này.");
  if (!(await getScaDossier(client, ownerId, targetDossierId))) throw new Error("Không tìm thấy hồ sơ này.");
  const listed = await listLibraryItems(client, ownerId, targetDossierId);
  const already = findLibraryDuplicate(listed.items, item);
  if (already) return already;
  const copied = await insertLibraryItem(client, ownerId, targetDossierId, {
    kind: item.kind,
    title: item.title,
    url: item.url,
    sourceName: item.sourceName,
    storagePath: item.storagePath,
    fileName: item.fileName,
    mime: item.mime,
    sizeBytes: item.sizeBytes,
    note: item.note,
    tags: item.tags,
  });
  if (!item.aiSummary && !item.useInAi) return copied;
  return updateLibraryItem(client, ownerId, copied.id, { aiSummary: item.aiSummary, useInAi: item.useInAi });
}

export async function signLibraryFile(
  client: SupabaseClient,
  ownerId: string,
  itemId: string,
  download = false,
): Promise<string> {
  const { data, error } = await client
    .from("sca_library_items")
    .select("storage_path, file_name")
    .eq("owner_id", ownerId)
    .eq("id", itemId)
    .maybeSingle();
  if (error) throw new Error("Không mở được file.");
  const path = (data as { storage_path?: string | null; file_name?: string } | null)?.storage_path;
  if (!path) throw new Error("Tài liệu này không có file.");
  const fileName = (data as { file_name?: string } | null)?.file_name;
  const signed = await client.storage.from(LIBRARY_BUCKET).createSignedUrl(path, 3600, download && fileName ? { download: fileName } : undefined);
  if (signed.error || !signed.data?.signedUrl) throw new Error("Không tạo được đường dẫn file.");
  return signed.data.signedUrl;
}

export async function signLibraryUpload(
  client: SupabaseClient,
  ownerId: string,
  dossierId: string,
  fileName: string,
): Promise<{ path: string; token: string; signedUrl: string }> {
  const ext = fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g, "") : "bin";
  const path = `${ownerId}/library/${dossierId}/${crypto.randomUUID()}.${ext || "bin"}`;
  const { data, error } = await client.storage.from(LIBRARY_BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "Không tạo được chỗ tải file.");
  return { path: data.path ?? path, token: data.token, signedUrl: data.signedUrl };
}
