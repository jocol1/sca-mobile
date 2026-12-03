import { ScrollView, StyleSheet, Text } from "react-native";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";
import { FieldBlock, TabTitle } from "./FieldBlock";

export function StrategyPane({ dossier }: { dossier: ScaDossier }) {
  return (
    <ScrollView contentContainerStyle={styles.body} style={styles.root}>
      <TabTitle>{t.tab_strategy}</TabTitle>
      <Text style={styles.lead}>Cách tiếp cận, xây tin, cơ hội — đọc hết từng khối.</Text>
      {TAB_KEYS.strategy.map((key) => (
        <FieldBlock key={key} label={fieldLabel(key)} value={fieldValue(dossier, key)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.pane },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 12 },
  lead: { fontSize: 14, lineHeight: 20, color: color.muted, marginBottom: 4 },
});
