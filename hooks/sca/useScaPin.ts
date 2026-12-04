import { scaRequest } from "@/lib/sca/http";
import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { sortDossiers } from "@/lib/sca/core/person";
import type { ScaDossier } from "@/lib/sca/types";
import { SCA_DOSSIERS_KEY } from "./useScaDossierList";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

/** Pin / unpin a person: they jump to the top of the list at once, and go back if saving fails. */
export function useScaPin() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const setPin = useCallback(
    (id: string, pinnedAt: string | null) =>
      queryClient.setQueryData<ScaDossier[]>(SCA_DOSSIERS_KEY, (list) =>
        list ? sortDossiers(list.map((item) => (item.id === id ? { ...item, pinnedAt } : item))) : list,
      ),
    [queryClient],
  );

  const toggle = useCallback(
    async (dossier: Pick<ScaDossier, "id" | "pinnedAt">) => {
      const next = dossier.pinnedAt ? null : new Date().toISOString();
      setError(null);
      setPin(dossier.id, next);
      try {
        const response = await scaRequest("/api/sca/dossiers/pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: dossier.id, pinned: Boolean(next) }),
        });
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        if (!response.ok) throw new Error(scaErrorText(body?.error, "errorPin"));
      } catch (err) {
        setPin(dossier.id, dossier.pinnedAt ?? null);
        setError(scaErrorText(err, "errorPin"));
      }
    },
    [setPin],
  );

  return { toggle, error };
}
