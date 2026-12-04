import { scaRequest } from "@/lib/sca/http";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { networkPersonKey, type ScaNetworkNote, type ScaNetworkNoteInput } from "@/lib/sca/core/networkNotes";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

type NotesState = { notes: ScaNetworkNote[]; available: boolean };

export const scaNetworkNotesKey = (id: string) => ["sca", "networkNotes", id] as const;

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(scaErrorText(body?.error, "errorGeneric"));
  return body;
}

/** Notes about the people on one dossier's network ("Nguồn lực & Ảnh hưởng"), by person name. */
export function useScaNetworkNotes(dossierId: string) {
  const queryClient = useQueryClient();
  const key = scaNetworkNotesKey(dossierId);

  const query = useQuery({
    queryKey: key,
    enabled: Boolean(dossierId),
    staleTime: 60_000,
    queryFn: async () => readJson<NotesState>(await scaRequest(`/api/sca/network-notes?id=${encodeURIComponent(dossierId)}`)),
  });

  const save = useMutation({
    mutationFn: async (input: ScaNetworkNoteInput) =>
      readJson<{ note: ScaNetworkNote | null }>(
        await scaRequest("/api/sca/network-notes", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: dossierId, ...input }),
        }),
      ),
    onSuccess: ({ note }, input) =>
      queryClient.setQueryData<NotesState>(key, (current) => {
        const personKey = networkPersonKey(input.personName);
        const others = (current?.notes ?? []).filter((item) => item.personKey !== personKey);
        return { available: true, notes: note ? [...others, note] : others };
      }),
  });

  const notes = query.data?.notes ?? [];
  const byKey = new Map(notes.map((note) => [note.personKey, note]));

  return {
    noteFor: (name: string) => {
      const key = networkPersonKey(name);
      return (
        byKey.get(key) ??
        notes.find((item) => networkPersonKey(item.personName) === key || networkPersonKey(item.personKey) === key)
      );
    },
    /** False until the sca_network_notes migration is pushed. */
    available: query.data?.available ?? true,
    loading: query.isLoading,
    save: (input: ScaNetworkNoteInput) => save.mutateAsync(input),
    saving: save.isPending,
    error: save.error instanceof Error ? save.error.message : null,
  };
}
