import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { editFieldAt } from "@/lib/sca/core/inlineEdit";
import { readHistoryRecord } from "@/lib/sca/core/historyKind";
import { writeHistoryEntry } from "@/lib/sca/core/review";
import { tw } from "@/lib/sca/theme";
import { HistoryPane } from "../history/HistoryPane";
import { RelationTimelineBoard } from "../history/RelationTimelineBoard";
import { AiProposalList } from "../tabs/AiProposalList";
import type { PanelProps } from "./types";

/** "Xu hướng quan hệ": trend chart on top; upcoming and history sit as two panes underneath. */
export function HistoryPanel({ dossier, ai, inline }: PanelProps) {
  const insets = useSafeAreaInsets();
  const items = dossier.fields.map((field, index) => ({ field, index })).filter(({ field }) => field.key === "interaction" && field.value.trim());
  const values = items.map(({ field }) => field.value);
  const valueOf = (key: "psych_shift" | "strategy") => dossier.fields.find((field) => field.key === key)?.value ?? "";
  const saveAt = (key: "interaction" | "psych_shift", index: number | null, value: string) => void inline.save(editFieldAt(dossier.fields, { key, index }, value));

  return (
    <ScrollView style={styles.fill} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
      <AiProposalList tab="personality" fieldKey="psych_shift" proposals={ai.analysis?.proposals ?? []} busy={ai.deciding} onAccept={ai.accept} onReject={ai.reject} />
      <RelationTimelineBoard
        dossierId={dossier.id}
        value={valueOf("psych_shift")}
        history={values}
        saving={inline.saving}
        onChange={(next) => {
          const index = dossier.fields.findIndex((field) => field.key === "psych_shift");
          saveAt("psych_shift", index >= 0 ? index : null, next);
        }}
      >
        {({ add }) => (
          <HistoryPane
            values={values}
            saving={inline.saving}
            dossierId={dossier.id}
            strategyValue={valueOf("strategy")}
            onAddMilestone={add}
            onReplace={(at, value) => {
              const real = items[at]?.index;
              if (real != null) saveAt("interaction", real, value);
            }}
            onAppend={(value) => saveAt("interaction", null, value)}
            onRemove={(at) => {
              const real = items[at]?.index;
              if (real != null) saveAt("interaction", real, "");
            }}
            onMoveToEvent={(at) => {
              // Not a contact of ours (an appointment, news): one save takes it out of the history and adds it to the
              // life events, keeping its date and text (the "Loại:" line of a contact is dropped).
              const row = items[at];
              if (!row) return;
              const record = readHistoryRecord(row.field.value);
              const note = [record.title, record.body].filter(Boolean).join("\n");
              const without = editFieldAt(dossier.fields, { key: "interaction", index: row.index }, "");
              void inline.save(editFieldAt(without, { key: "life_event", index: null }, writeHistoryEntry(record.when, note)));
            }}
          />
        )}
      </RelationTimelineBoard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: tw.slate50 },
  content: { gap: 12, padding: 12 },
});
