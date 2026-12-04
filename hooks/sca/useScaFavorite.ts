import { scaRequest } from "@/lib/sca/http";
import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ScaDossier } from "@/lib/sca/types";
import { SCA_DOSSIERS_KEY } from "./useScaDossierList";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

/** Star / unstar a person: the list updates at once, and goes back if saving fails. */
export function useScaFavorite() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const setStar = useCallback(
    (id: string, favorite: boolean) =>
      queryClient.setQueryData<ScaDossier[]>(SCA_DOSSIERS_KEY, (list) =>
        list?.map((item) => (item.id === id ? { ...item, isFavorite: favorite } : item)),
      ),
    [queryClient],
  );

  const toggle = useCallback(
    async (dossier: Pick<ScaDossier, "id" | "isFavorite">) => {
      const next = !dossier.isFavorite;
      setError(null);
      setStar(dossier.id, next);
      try {
        const response = await scaRequest("/api/sca/dossiers/favorite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: dossier.id, favorite: next }),
        });
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        if (!response.ok) throw new Error(scaErrorText(body?.error, "errorFavorite"));
      } catch (err) {
        setStar(dossier.id, !next);
        setError(scaErrorText(err, "errorFavorite"));
      }
    },
    [setStar],
  );

  return { toggle, error };
}

/** After another save returns a dossier without the star, keep the star the list already had. */
export function keepFavorite(saved: ScaDossier, previous: ScaDossier): ScaDossier {
  return {
    ...saved,
    isFavorite: saved.isFavorite === undefined ? previous.isFavorite : saved.isFavorite,
    pinnedAt: saved.pinnedAt === undefined ? previous.pinnedAt : saved.pinnedAt,
  };
}
