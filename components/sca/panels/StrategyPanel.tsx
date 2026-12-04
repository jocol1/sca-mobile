import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { editFieldAt } from "@/lib/sca/core/inlineEdit";
import { tw } from "@/lib/sca/theme";
import { StrategyPlanBoard } from "../strategy/StrategyPlanBoard";
import type { PanelProps } from "./types";

/** "Chiến lược quan hệ": the living plan kept in the `strategy` field. */
export function StrategyPanel({ dossier, ai, inline, onTab }: PanelProps) {
  const insets = useSafeAreaInsets();
  const index = dossier.fields.findIndex((field) => field.key === "strategy");

  return (
    <ScrollView style={styles.fill} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
      <StrategyPlanBoard
        value={dossier.fields[index]?.value ?? ""}
        saving={inline.saving}
        suggestionFields={dossier.fields}
        aiPlan={ai.analysis?.strategyPlan ?? null}
        onOpenTimeline={() => onTab("history")}
        onChange={(next) => void inline.save(editFieldAt(dossier.fields, { key: "strategy", index: index >= 0 ? index : null }, next))}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: tw.pane },
  content: { padding: 12 },
});
