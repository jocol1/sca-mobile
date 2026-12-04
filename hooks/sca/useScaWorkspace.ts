import { scaRequest } from "@/lib/sca/http";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { setPendingScaDraft, takePendingScaDraft, takePendingScaDraftFor } from "@/lib/sca/assistantBridge";
import { SCA_FIELD_MAX, SCA_SOURCE_MAX, SCA_VALUE_MAX } from "@/lib/sca/constants";
import { hasRequiredIdentity } from "@/lib/sca/fieldInput";
import { blankEventField, blankHistoryField, blankManualFields, blankMentionedField, fieldsFromSaved, fieldsToSave, mergeExtracted } from "@/lib/sca/core/review";
import type { ScaDossier, ScaDraftField, ScaReviewField } from "@/lib/sca/types";
import { SCA_DOSSIERS_KEY, useScaDossierList } from "./useScaDossierList";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

type Phase =
  | { name: "list" }
  // Only for a NEW person; saved people are viewed and edited field by field (no whole-form edit).
  | { name: "review"; mode: "manual"; sourceText: string; fields: ScaReviewField[] }
  | { name: "saved"; dossier: ScaDossier };

function freshList(): Phase {
  return { name: "list" };
}

const MERGE_LIMITS = { maxFields: SCA_FIELD_MAX, maxValue: SCA_VALUE_MAX };

/** Keep the pasted note as the dossier's source so "Gốc" shows what AI read. */
function withNote(sourceText: string, note: string): string {
  return (sourceText.trim() ? `${sourceText.trim()}

${note}` : note).slice(0, SCA_SOURCE_MAX);
}

function freshManual(seed?: { note: string; fields: ScaDraftField[] }): Phase {
  if (!seed) return { name: "review", mode: "manual", sourceText: "", fields: blankManualFields() };
  return {
    name: "review",
    mode: "manual",
    sourceText: seed.note,
    fields: mergeExtracted(blankManualFields(), seed.fields, MERGE_LIMITS).fields,
  };
}

async function readError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return scaErrorText(body?.error, "errorGeneric");
}

export function useScaWorkspace() {
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<Phase>(freshList);
  const [saveError, setSaveError] = useState<string | null>(null);

  const list = useScaDossierList();

  const save = useMutation({
    mutationFn: async (input: { sourceText: string; fields: ReturnType<typeof fieldsToSave>; id?: string }) => {
      const response = await scaRequest("/api/sca/dossiers", {
        method: input.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error(await readError(response));
      const body = (await response.json()) as { dossier: ScaDossier };
      return body.dossier;
    },
    onSuccess: async (dossier) => {
      setSaveError(null);
      setPhase({ name: "saved", dossier });
      await queryClient.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY });
    },
    onError: (err: Error) => setSaveError(err.message),
  });

  const canSave = phase.name === "review" && hasRequiredIdentity(phase.fields);

  /** Merge an AI draft into a saved person and save it; returns how many fields were added. */
  function mergeIntoDossier(dossier: ScaDossier, note: string, drafts: ScaDraftField[], confirmed = false): number {
    const merged = mergeExtracted(fieldsFromSaved(dossier.fields), drafts, { ...MERGE_LIMITS, overwriteLocked: confirmed });
    if (merged.added === 0) return 0;
    setSaveError(null);
    save.mutate({ sourceText: withNote(dossier.sourceText, note), fields: fieldsToSave(merged.fields), id: dossier.id });
    return merged.added;
  }

  return useMemo(
    () => ({
      phase,
      saveError,
      canSave,
      list,
      saving: save.isPending,
      /**
       * Put an AI draft where the user is: new form from the list, the open person's form otherwise.
       * Returns "openNew" when the caller must navigate to ?new=1 (startManual then picks the seed up).
       */
      applyDraft: (note: string, fields: ScaDraftField[], opts?: { confirmed?: boolean }): { added: number; openNew: boolean } => {
        if (phase.name === "list") {
          setPendingScaDraft({ note, fields, confirmed: opts?.confirmed });
          return { added: fields.filter((field) => field.value.trim()).length, openNew: true };
        }
        // A saved person is never put back into a whole-form edit: the draft is merged and saved,
        // and every field is then edited in place on the view screen.
        if (phase.name === "saved") return { added: mergeIntoDossier(phase.dossier, note, fields, opts?.confirmed), openNew: false };
        const merged = mergeExtracted(phase.fields, fields, { ...MERGE_LIMITS, overwriteLocked: opts?.confirmed });
        setSaveError(null);
        setPhase({ ...phase, sourceText: withNote(phase.sourceText, note), fields: merged.fields });
        return { added: merged.added, openNew: false };
      },
      addHistory: (value?: string) => {
        setPhase((current) => {
          if (current.name !== "review" || current.fields.length >= SCA_FIELD_MAX) return current;
          const row = blankHistoryField(`manual-interaction-${Date.now()}`);
          return { ...current, fields: [...current.fields, value ? { ...row, value } : row] };
        });
      },
      removeHistory: (id: string) => {
        setPhase((current) => {
          if (current.name !== "review") return current;
          const history = current.fields.filter((field) => field.key === "interaction");
          if (history.length <= 1) {
            return {
              ...current,
              fields: current.fields.map((field) => (field.id === id ? { ...field, value: "" } : field)),
            };
          }
          return { ...current, fields: current.fields.filter((field) => field.id !== id) };
        });
      },
      addEvent: (value: string) => {
        setPhase((current) => {
          if (current.name !== "review" || current.fields.length >= SCA_FIELD_MAX) return current;
          return { ...current, fields: [...current.fields, blankEventField(`manual-life_event-${Date.now()}`, value)] };
        });
      },
      removeEvent: (id: string) => {
        setPhase((current) => {
          if (current.name !== "review") return current;
          return { ...current, fields: current.fields.filter((field) => field.id !== id) };
        });
      },
      addMentioned: () => {
        setPhase((current) => {
          if (current.name !== "review" || current.fields.length >= SCA_FIELD_MAX) return current;
          return { ...current, fields: [...current.fields, blankMentionedField(`manual-mentioned-${Date.now()}`)] };
        });
      },
      removeMentioned: (id: string) => {
        setPhase((current) => {
          if (current.name !== "review") return current;
          const mentioned = current.fields.filter((field) => field.key === "mentioned");
          if (mentioned.length <= 1) {
            return {
              ...current,
              fields: current.fields.map((field) => (field.id === id ? { ...field, value: "" } : field)),
            };
          }
          return { ...current, fields: current.fields.filter((field) => field.id !== id) };
        });
      },
      updateField: (id: string, patch: Partial<Pick<ScaReviewField, "value" | "kept">>) => {
        setPhase((current) => {
          if (current.name !== "review") return current;
          return {
            ...current,
            // Typing over an AI guess confirms it, like editing a saved field.
            fields: current.fields.map((field) =>
              field.id !== id
                ? field
                : patch.value !== undefined && patch.value !== field.value && field.kind === "hypothesis"
                  ? { ...field, ...patch, kind: "fact" as const }
                  : { ...field, ...patch },
            ),
          };
        });
      },
      startManual: () => {
        const seed = takePendingScaDraft() ?? undefined;
        setSaveError(null);
        setPhase(freshManual(seed));
      },
      clearForm: () => {
        setPhase((current) => {
          if (current.name !== "review") return current;
          return { ...current, fields: blankManualFields() };
        });
      },
      saveDossier: (sourceText?: string) => {
        if (phase.name !== "review" || !canSave) return;
        const text = (phase.sourceText.trim() || sourceText || "").trim();
        if (!text) return;
        setSaveError(null);
        save.mutate({ sourceText: text, fields: fieldsToSave(phase.fields) });
      },
      backToList: () => {
        setSaveError(null);
        setPhase(freshList());
      },
      reset: () => {
        setSaveError(null);
        setPhase(freshList());
      },
      /** Open a person; a Smart Input draft waiting for them is merged in and saved (edited in place after). */
      openDossier: (dossier: ScaDossier) => {
        setSaveError(null);
        setPhase({ name: "saved", dossier });
        const seed = takePendingScaDraftFor(dossier.id);
        if (seed) mergeIntoDossier(dossier, seed.note, seed.fields, seed.confirmed);
      },
    }),
    [phase, saveError, canSave, list, save],
  );
}
