import { ScrollView, StyleSheet, Text, View } from "react-native";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";

export function StrategyPane({ dossier }: { dossier: ScaDossier }) {
  return (
    <ScrollView contentContainerStyle={styles.body}>
      {TAB_KEYS.strategy.map((key) => {
        const value = fieldValue(dossier, key);
        return (
          <View key={key} style={styles.card}>
            <Text style={styles.label}>{fieldLabel(key)}</Text>
            <Text style={[styles.value, !value && styles.empty]}>{value || t.emptyYet}</Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: 12, paddingBottom: 40, gap: 10, backgroundColor: color.pane },
  card: {
    borderRadius: 16,
    backgroundColor: color.white,
    borderWidth: 1,
    borderColor: color.slate200,
    borderLeftWidth: 4,
    borderLeftColor: color.blue700,
    padding: 14,
    gap: 6,
  },
  label: { fontSize: 13, fontWeight: "700", color: color.text },
  value: { fontSize: 15, lineHeight: 22, color: color.slate700 },
  empty: { fontStyle: "italic", color: color.faint },
});
