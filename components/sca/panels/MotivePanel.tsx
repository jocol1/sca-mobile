import { StyleSheet, View } from "react-native";
import { useScaFavorite } from "@/hooks/sca/useScaFavorite";
import { editCardFields, editFieldAt, inlineRows } from "@/lib/sca/core/inlineEdit";
import { applyMotiveSuggestion, formatMotiveFields, parseMotiveFields, readMotiveSuggestion } from "@/lib/sca/core/motiveNeeds";
import { dossierMeta, dossierSubtitle } from "@/lib/sca/core/person";
import { InlineFieldRow } from "../inline/InlineFieldRow";
import { MotiveHeaderCard } from "../MotiveHeaderCard";
import { MotiveNeedsPyramid } from "../MotiveNeedsPyramid";
import { AiProposalList } from "../tabs/AiProposalList";
import type { PanelProps } from "./types";

export function MotivePanel({ dossier, headline, ai, inline }: PanelProps) {
  const favorite = useScaFavorite();
  const meta = dossierMeta(dossier);
  const proposals = ai.analysis?.proposals ?? [];
  const suggestion = readMotiveSuggestion(proposals);
  const rows = inlineRows(dossier.fields, "motive").filter((row) => row.key !== "motive" && row.key !== "benefit");
  const motive = dossier.fields.find((field) => field.key === "motive")?.value ?? "";
  const benefit = dossier.fields.find((field) => field.key === "benefit")?.value ?? "";

  return (
    <View style={styles.panel}>
      <MotiveHeaderCard
        headline={headline}
        subtitle={dossierSubtitle(meta)}
        phone={meta.phone}
        sector={meta.sector}
        favorite={dossier.isFavorite === true}
        onToggleFavorite={() => void favorite.toggle(dossier)}
      />
      <MotiveNeedsPyramid
        motive={motive}
        benefit={benefit}
        saving={inline.saving || ai.deciding}
        aiTags={suggestion.tags}
        aiNote={suggestion.note}
        onApplyAi={
          suggestion.tags.length || suggestion.note
            ? () => {
                const next = applyMotiveSuggestion(parseMotiveFields(motive, benefit), suggestion);
                // One after the other: both write the dossier, and run together the reject overwrites the new fields.
                void inline.save(editCardFields(dossier.fields, formatMotiveFields(next.tags, next.note))).then((ok) => {
                  if (ok && suggestion.ids.length) ai.reject(suggestion.ids);
                });
              }
            : undefined
        }
        onChange={(next) => void inline.save(editCardFields(dossier.fields, next))}
      />
      {rows.map((row) => (
        <InlineFieldRow key={`${row.key}-${row.index ?? "new"}`} row={row} saving={inline.saving} onSave={(value) => inline.save(editFieldAt(dossier.fields, row, value))} />
      ))}
      <AiProposalList
        tab="motive"
        proposals={proposals.filter((proposal) => proposal.key !== "motive" && proposal.key !== "benefit")}
        busy={ai.deciding}
        onAccept={ai.accept}
        onReject={ai.reject}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12 },
});
