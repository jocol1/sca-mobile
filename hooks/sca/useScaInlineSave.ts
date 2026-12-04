import { scaRequest } from "@/lib/sca/http";
import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ScaDossier, ScaSavedField } from "@/lib/sca/types";
import { SCA_DOSSIERS_KEY } from "./useScaDossierList";
import { keepFavorite } from "./useScaFavorite";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

/**
 * Save the dossier with new fields straight from the view screen (pencil → edit → Lưu).
 * Resolves true when saved; the error stays readable for the row that tried.
 */
export function useScaInlineSave(dossier: ScaDossier, onUpdated: (dossier: ScaDossier) => void) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = useCallback(
    async (fields: ScaSavedField[]): Promise<boolean> => {
      setSaving(true);
      setError(null);
      try {
        const response = await scaRequest("/api/sca/dossiers", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: dossier.id, sourceText: dossier.sourceText, fields }),
        });
        const body = (await response.json().catch(() => null)) as { dossier?: ScaDossier; error?: string } | null;
        if (!response.ok || !body?.dossier) throw new Error(scaErrorText(body?.error, "errorSave"));
        const saved = body.dossier;
        queryClient.setQueryData<ScaDossier[]>(SCA_DOSSIERS_KEY, (list) =>
          list?.map((item) => (item.id === saved.id ? keepFavorite(saved, item) : item)),
        );
        onUpdated(saved);
        return true;
      } catch (err) {
        setError(scaErrorText(err, "errorSave"));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [dossier.id, dossier.sourceText, onUpdated, queryClient],
  );

  return { save, saving, error, clearError: () => setError(null) };
}
