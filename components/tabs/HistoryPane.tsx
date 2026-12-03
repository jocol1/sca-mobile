import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { parseDated } from "../../lib/parse";
import { t } from "../../lib/strings";
import { fieldValues } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";

export function HistoryPane({ dossier }: { dossier: ScaDossier }) {
  const [pane, setPane] = useState<"upcoming" | "history">("upcoming");
  const upcoming = fieldValues(dossier, "upcoming");
  const history = fieldValues(dossier, "interaction");
  const rows = pane === "upcoming" ? upcoming : history;

  return (
    <View style={styles.root}>
      <View style={styles.seg}>
        {(["upcoming", "history"] as const).map((id) => (
          <Pressable key={id} onPress={() => setPane(id)} style={[styles.chip, pane === id && styles.chipOn]}>
            <Text style={[styles.chipText, pane === id && styles.chipTextOn]}>
              {id === "upcoming" ? t.historyUpcoming : t.historyBoardTitle}
            </Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {rows.length === 0 ? <Text style={styles.empty}>{t.emptyYet}</Text> : null}
        {rows.map((row, index) => {
          const item = parseDated(row);
          return (
            <View key={`${pane}-${index}`} style={styles.item}>
              <View style={styles.rail}>
                <View style={styles.dot} />
                {index < rows.length - 1 ? <View style={styles.line} /> : null}
              </View>
              <View style={styles.card}>
                {item.when ? <Text style={styles.when}>{item.when}</Text> : null}
                <Text style={styles.text}>{item.body}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.pane },
  seg: { alignSelf: "flex-start", flexDirection: "row", margin: 12, padding: 2, borderRadius: 999, backgroundColor: color.slate100 },
  chip: { height: 40, paddingHorizontal: 16, borderRadius: 999, justifyContent: "center" },
  chipOn: { backgroundColor: color.white, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 2, elevation: 1 },
  chipText: { fontSize: 14, fontWeight: "600", color: color.muted },
  chipTextOn: { color: "#1e40af" },
  body: { paddingHorizontal: 12, paddingBottom: 40 },
  empty: { color: color.muted, fontStyle: "italic", padding: 12 },
  item: { flexDirection: "row", gap: 10, minHeight: 64 },
  rail: { width: 16, alignItems: "center" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.blue700, marginTop: 14 },
  line: { flex: 1, width: 2, backgroundColor: color.slate200, marginTop: 4 },
  card: { flex: 1, marginBottom: 10, borderRadius: 14, backgroundColor: color.white, borderWidth: 1, borderColor: color.slate200, padding: 12 },
  when: { fontSize: 12, fontWeight: "700", color: color.blue700, marginBottom: 4 },
  text: { fontSize: 15, lineHeight: 22, color: color.slate700 },
});
