import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "npm:zod@4.4.3";
import { hostOf, type ScaLibraryItem } from "../../_shared/sca/core/library.ts";
import { isPublicHttpUrl } from "../../_shared/sca/core/librarySummary.ts";
import { editFieldAt } from "../../_shared/sca/core/inlineEdit.ts";
import { isPortraitPhotoId, readPortrait, writePortrait } from "../../_shared/sca/core/portrait.ts";
import type { ScaDossier } from "../../_shared/sca/types.ts";
import { getScaDossier, parseDossierId, updateScaDossier } from "./dossierRepo.ts";
import { getLibraryItem, insertLibraryItem, signLibraryFile, signLibraryUpload } from "./libraryRepo.ts";

const PHOTO_MAX = 2 * 1024 * 1024;
const IMAGE_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export type AvatarInput = { dossierId: string; itemId?: string; imageUrl?: string; pageUrl?: string; title?: string };

export function parseAvatarInput(body: unknown): AvatarInput {
  if (!body || typeof body !== "object") throw new Error("Chưa chọn ảnh.");
  const row = body as { id?: unknown; itemId?: unknown; imageUrl?: unknown; url?: unknown; title?: unknown };
  const dossierId = parseDossierId(row.id);
  if (typeof row.itemId === "string" && isPortraitPhotoId(row.itemId)) return { dossierId, itemId: row.itemId };
  if (typeof row.imageUrl === "string" && isPublicHttpUrl(row.imageUrl)) {
    return {
      dossierId,
      imageUrl: row.imageUrl,
      pageUrl: typeof row.url === "string" && isPublicHttpUrl(row.url) ? row.url : row.imageUrl,
      title: typeof row.title === "string" ? row.title.trim().slice(0, 120) : "",
    };
  }
  throw new Error("Chưa chọn ảnh.");
}

async function savePhotoOnDossier(client: SupabaseClient, ownerId: string, dossier: ScaDossier, itemId: string): Promise<ScaDossier> {
  const index = dossier.fields.findIndex((field) => field.key === "portrait");
  const next = writePortrait({ ...readPortrait(index >= 0 ? dossier.fields[index]!.value : ""), photo: itemId });
  return updateScaDossier(client, ownerId, dossier.id, {
    sourceText: dossier.sourceText,
    fields: editFieldAt(dossier.fields, { key: "portrait", index: index >= 0 ? index : null }, next),
  });
}

async function itemOnDossier(client: SupabaseClient, ownerId: string, dossierId: string, itemId: string): Promise<ScaLibraryItem> {
  const item = await getLibraryItem(client, ownerId, itemId);
  if (!item || item.kind !== "image" || !item.storagePath) throw new Error("Chưa có ảnh.");
  const { data } = await client
    .from("sca_library_items")
    .select("id")
    .eq("id", itemId)
    .eq("owner_id", ownerId)
    .eq("dossier_id", dossierId)
    .maybeSingle();
  if (!data) throw new Error("Chưa có ảnh.");
  return item;
}

async function importImageUrl(
  client: SupabaseClient,
  ownerId: string,
  dossierId: string,
  imageUrl: string,
  pageUrl: string,
  title: string,
): Promise<ScaLibraryItem> {
  const response = await fetch(imageUrl, {
    redirect: "follow",
    headers: { Accept: "image/*", "User-Agent": "SmartContactLibrary/1" },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!response?.ok) throw new Error("Không tải được ảnh này.");
  const mime = (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  const ext = IMAGE_EXT[mime];
  if (!ext) throw new Error("File này không phải ảnh.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > PHOTO_MAX) throw new Error("Ảnh quá lớn hoặc trống.");
  const fileName = `avatar.${ext}`;
  const upload = await signLibraryUpload(client, ownerId, dossierId, fileName);
  const put = await fetch(upload.signedUrl, {
    method: "PUT",
    headers: { "Content-Type": mime, "x-upsert": "true" },
    body: bytes,
  }).catch(() => null);
  if (!put?.ok) throw new Error("Không lưu được ảnh.");
  return insertLibraryItem(client, ownerId, dossierId, {
    kind: "image",
    title: title || hostOf(pageUrl) || "Ảnh đại diện",
    url: pageUrl,
    sourceName: hostOf(pageUrl),
    storagePath: upload.path,
    fileName,
    mime,
    sizeBytes: bytes.length,
    tags: ["photo"],
  });
}

export async function setDossierAvatar(
  client: SupabaseClient,
  ownerId: string,
  input: AvatarInput,
): Promise<{ item: ScaLibraryItem; dossier: ScaDossier }> {
  const dossier = await getScaDossier(client, ownerId, input.dossierId);
  if (!dossier) throw new Error("Không thấy hồ sơ này.");
  const item = input.itemId
    ? await itemOnDossier(client, ownerId, dossier.id, input.itemId)
    : await importImageUrl(client, ownerId, dossier.id, input.imageUrl!, input.pageUrl ?? input.imageUrl!, input.title ?? "");
  return { item, dossier: await savePhotoOnDossier(client, ownerId, dossier, item.id) };
}

export async function signedDossierPhoto(client: SupabaseClient, ownerId: string, dossierId: string): Promise<string | null> {
  if (!z.string().uuid().safeParse(dossierId).success) return null;
  const dossier = await getScaDossier(client, ownerId, dossierId);
  const photo = dossier ? readPortrait(dossier.fields.find((field) => field.key === "portrait")?.value ?? "").photo : "";
  if (!photo) return null;
  try {
    return await signLibraryFile(client, ownerId, photo);
  } catch {
    return null;
  }
}
