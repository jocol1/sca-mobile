import { scaRequest } from "@/lib/sca/http";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ScaAiAnalysis, ScaDossier } from "@/lib/sca/types";
import { SCA_DOSSIERS_KEY } from "./useScaDossierList";
import { keepFavorite } from "./useScaFavorite";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

type AnalysisState = { analysis: ScaAiAnalysis | null; available: boolean };

export const scaAnalysisKey = (id: string) => ["sca", "analysis", id] as const;

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(scaErrorText(body?.error, "errorGeneric"));
  return body;
}

/**
 * The AI analysis of one saved person: load, run "AI phân tích", accept or dismiss proposals.
 * Accepting changes the dossier, so the people list cache is patched with the saved copy.
 */
export function useScaAnalysis(dossierId: string | null, onDossierSaved?: (dossier: ScaDossier) => void) {
  const queryClient = useQueryClient();
  const key = scaAnalysisKey(dossierId ?? "none");

  const query = useQuery({
    queryKey: key,
    enabled: Boolean(dossierId),
    staleTime: 60_000,
    queryFn: async () => readJson<AnalysisState>(await scaRequest(`/api/sca/dossiers/analyze?id=${encodeURIComponent(dossierId!)}`)),
  });

  const analyze = useMutation({
    /** extra: "Thêm thông tin". itemIds: library rows picked on the Tài liệu tab. */
    mutationFn: async (input: { extra?: string; itemIds?: string[]; preview?: boolean }) =>
      readJson<AnalysisState>(
        await scaRequest("/api/sca/dossiers/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: dossierId,
            extra: input.extra?.trim() || undefined,
            itemIds: input.itemIds,
            preview: input.preview || undefined,
          }),
        }),
      ),
    // A preview is not stored yet: the caller shows it and the user decides.
    onSuccess: (state, input) => {
      if (!input.preview) queryClient.setQueryData(key, state);
    },
  });

  /** Keep an analysis the user confirmed in the preview popup; `accept` = the proposals ticked there, written into the fields. */
  const keep = useMutation({
    mutationFn: async (input: { analysis: ScaAiAnalysis; accept?: string[] }) =>
      readJson<AnalysisState & { dossier?: ScaDossier }>(
        await scaRequest("/api/sca/dossiers/analyze", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: dossierId, analysis: input.analysis, accept: input.accept }),
        }),
      ),
    onSuccess: ({ dossier, ...state }) => {
      queryClient.setQueryData(key, state);
      if (!dossier) return;
      queryClient.setQueryData<ScaDossier[]>(SCA_DOSSIERS_KEY, (list) => list?.map((item) => (item.id === dossier.id ? keepFavorite(dossier, item) : item)));
      onDossierSaved?.(dossier);
    },
  });

  const decide = useMutation({
    mutationFn: async (decision: { accept?: { id: string; value?: string }[]; reject?: string[] }) =>
      readJson<{ dossier: ScaDossier; analysis: ScaAiAnalysis }>(
        await scaRequest("/api/sca/dossiers/proposals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: dossierId, accept: decision.accept ?? [], reject: decision.reject ?? [] }),
        }),
      ),
    onSuccess: ({ dossier, analysis }) => {
      queryClient.setQueryData(key, { analysis, available: true });
      queryClient.setQueryData<ScaDossier[]>(SCA_DOSSIERS_KEY, (list) =>
        list?.map((item) => (item.id === dossier.id ? keepFavorite(dossier, item) : item)),
      );
      onDossierSaved?.(dossier);
    },
  });

  return {
    analysis: query.data?.analysis ?? null,
    /** False until the ai_analysis migration is pushed. */
    available: query.data?.available ?? true,
    loading: query.isLoading,
    analyze: (extra = "", options?: { onSuccess?: (state: AnalysisState) => void; itemIds?: string[]; preview?: boolean }) => {
      void analyze.mutateAsync({ extra, itemIds: options?.itemIds, preview: options?.preview }).then(options?.onSuccess, () => undefined);
    },
    analyzing: analyze.isPending,
    /** Store a previewed analysis; resolves true when saved. */
    keepAnalysis: (analysis: ScaAiAnalysis, accept?: string[]) => keep.mutateAsync({ analysis, accept }).then(() => true, () => false),
    keeping: keep.isPending,
    keepError: keep.error instanceof Error ? keep.error.message : null,
    analyzeError: analyze.error instanceof Error ? analyze.error.message : null,
    accept: (id: string, value?: string) => decide.mutate({ accept: [{ id, value }] }),
    reject: (id: string | string[]) => decide.mutate({ reject: Array.isArray(id) ? id : [id] }),
    deciding: decide.isPending,
    decideError: decide.error instanceof Error ? decide.error.message : null,
  };
}
