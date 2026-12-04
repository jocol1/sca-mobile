import { scaRequest } from "@/lib/sca/http";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pickedFileBytes, type ScaPickedFile } from "@/lib/sca/client/pickedFile";
import { supabase } from "@/lib/supabase";
import { LIBRARY_BUCKET, findLibraryDuplicate, sortLibraryItems, type LibraryDraft, type LibraryKind, type ScaLibraryItem } from "@/lib/sca/core/library";
import { scaErrorText } from "@/lib/sca/i18n/scaText";
import type { ScaDossier } from "@/lib/sca/types";
import { SCA_DOSSIERS_KEY } from "./useScaDossierList";
import { keepFavorite } from "./useScaFavorite";

type LibraryState = { items: ScaLibraryItem[]; available: boolean };

export const scaLibraryKey = (id: string) => ["sca", "library", id] as const;

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(scaErrorText(body?.error, "errorGeneric"));
  return body;
}

export function useScaLibrary(dossierId: string | undefined) {
  const queryClient = useQueryClient();
  const key = scaLibraryKey(dossierId ?? "");

  const query = useQuery({
    queryKey: key,
    enabled: Boolean(dossierId),
    staleTime: 30_000,
    queryFn: async () => readJson<LibraryState>(await scaRequest(`/api/sca/library?id=${encodeURIComponent(dossierId!)}`)),
  });

  const create = useMutation({
    mutationFn: async (draft: LibraryDraft) =>
      readJson<{ item: ScaLibraryItem }>(
        await scaRequest("/api/sca/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: dossierId, ...draft }),
        }),
      ),
    onSuccess: ({ item }) =>
      queryClient.setQueryData<LibraryState>(key, (current) => ({
        available: true,
        items: sortLibraryItems([item, ...(current?.items ?? []).filter((row) => row.id !== item.id)]),
      })),
  });

  const patch = useMutation({
    mutationFn: async (input: { itemId: string } & Partial<Pick<ScaLibraryItem, "title" | "note" | "tags" | "pinned" | "useInAi" | "sourceName" | "url" | "capturedAt">>) =>
      readJson<{ item: ScaLibraryItem }>(
        await scaRequest("/api/sca/library", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }),
      ),
    onSuccess: ({ item }) =>
      queryClient.setQueryData<LibraryState>(key, (current) => ({
        available: true,
        items: sortLibraryItems((current?.items ?? []).map((row) => (row.id === item.id ? item : row))),
      })),
  });

  const link = useMutation({
    mutationFn: async (input: { itemId: string; targetId: string }) =>
      readJson<{ item: ScaLibraryItem }>(
        await scaRequest("/api/sca/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "link", itemId: input.itemId, targetId: input.targetId }),
        }),
      ),
  });

  const summarize = useMutation({
    mutationFn: async (itemId: string) =>
      readJson<{ item: ScaLibraryItem }>(
        await scaRequest("/api/sca/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "summarize", itemId }),
        }),
      ),
    onSuccess: ({ item }) =>
      queryClient.setQueryData<LibraryState>(key, (current) => ({
        available: true,
        items: sortLibraryItems((current?.items ?? []).map((row) => (row.id === item.id ? item : row))),
      })),
  });

  const avatar = useMutation({
    mutationFn: async (input: { itemId?: string; imageUrl?: string; url?: string; title?: string }) =>
      readJson<{ item: ScaLibraryItem; dossier: ScaDossier }>(
        await scaRequest("/api/sca/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "avatar", id: dossierId, ...input }),
        }),
      ),
    onSuccess: ({ item, dossier }) => {
      queryClient.setQueryData<LibraryState>(key, (current) => ({
        available: true,
        items: sortLibraryItems([item, ...(current?.items ?? []).filter((row) => row.id !== item.id)]),
      }));
      queryClient.setQueryData<ScaDossier[]>(SCA_DOSSIERS_KEY, (list) =>
        list?.map((row) => (row.id === dossier.id ? keepFavorite(dossier, row) : row)),
      );
    },
  });

  const remove = useMutation({
    mutationFn: async (itemId: string) =>
      readJson<{ ok: boolean }>(await scaRequest(`/api/sca/library?item=${encodeURIComponent(itemId)}`, { method: "DELETE" })),
    onSuccess: (_ok, itemId) =>
      queryClient.setQueryData<LibraryState>(key, (current) => ({
        available: true,
        items: (current?.items ?? []).filter((row) => row.id !== itemId),
      })),
  });

  async function upload(kind: Extract<LibraryKind, "file" | "image">, file: ScaPickedFile, extra: { title?: string; note?: string; tags?: ScaLibraryItem["tags"] }) {
    const title = extra.title?.trim() || file.name.replace(/\.[^.]+$/, "");
    const dup = findLibraryDuplicate(query.data?.items ?? [], { kind, title, fileName: file.name, sizeBytes: file.size, note: extra.note });
    if (dup) return { item: dup };
    const init = await readJson<{ path: string; token: string; signedUrl: string }>(
      await scaRequest("/api/sca/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "init", id: dossierId, kind, fileName: file.name, size: file.size, mime: file.type }),
      }),
    );
    const { error } = await supabase.storage
      .from(LIBRARY_BUCKET)
      .uploadToSignedUrl(init.path, init.token, await pickedFileBytes(file), { contentType: file.type });
    if (error) throw new Error(error.message);
    return create.mutateAsync({
      kind,
      title,
      storagePath: init.path,
      fileName: file.name,
      mime: file.type,
      sizeBytes: file.size,
      note: extra.note,
      tags: extra.tags,
    });
  }

  return {
    items: query.data?.items ?? [],
    available: query.data?.available ?? true,
    loading: query.isLoading,
    create: create.mutateAsync,
    upload,
    patch: patch.mutateAsync,
    remove: remove.mutateAsync,
    summarize: summarize.mutateAsync,
    summarizing: summarize.isPending,
    setAvatar: avatar.mutateAsync,
    link: link.mutateAsync,
    busy: create.isPending || patch.isPending || remove.isPending || summarize.isPending || avatar.isPending,
    error:
      (create.error instanceof Error && create.error.message) ||
      (patch.error instanceof Error && patch.error.message) ||
      (remove.error instanceof Error && remove.error.message) ||
      (summarize.error instanceof Error && summarize.error.message) ||
      (avatar.error instanceof Error && avatar.error.message) ||
      null,
  };
}
