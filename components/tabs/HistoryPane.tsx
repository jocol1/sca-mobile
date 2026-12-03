import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { parseDated } from "../../lib/parse";
import { t } from "../../lib/strings";
import { fieldValues } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";
import { TabTitle } from "./FieldBlock";

export function HistoryPane({ dossier }: { dossier: ScaDossier }) {
  const [pane, setPane] = useState<"upcoming" | "history">("upcoming");
  const upcoming = fieldValues(dossier, "upcoming");
  const history = fieldValues(dossier, "interaction");
  const rows = pane === "upcoming" ? upcoming : history;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <TabTitle>{t.tab_history}</TabTitle>
        <View style={styles.seg}>
          {(["upcoming", "history"] as const).map((id) => (
            <Pressable key={id} onPress={() => setPane(id)} style={[styles.chip, pane === id && styles.chipOn]}>
              <Text style={[styles.chipText, pane === id && styles.chipTextOn]}>
                {id === "upcoming" ? t.historyUpcoming : t.historyBoardTitle}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {rows.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>{t.emptyYet}</Text>
            <Text style={styles.emptyHint}>
              {pane === "upcoming" ? "Chưa có mốc sắp tới — bổ sung bằng AI hoặc Smart Input." : "Chưa có lịch sử tiếp xúc."}
            </Text>
          </View>
        ) : null}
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
  header: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
  seg: {
    alignSelf: "stretch",
    flexDirection: "row",
    padding: 4,
    borderRadius: 14,
    backgroundColor: color.slate100,
    gap: 4,
  },
  chip: { flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  chipOn: { backgroundColor: color.white },
  chipText: { fontSize: 14, fontWeight: "700", color: color.muted, textAlign: "center" },
  chipTextOn: { color: color.leafText },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 4 },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    padding: 20,
    gap: 8,
  },
  empty: { color: color.muted, fontStyle: "italic", fontSize: 16 },
  emptyHint: { color: color.faint, fontSize: 14, lineHeight: 20 },
  item: { flexDirection: "row", gap: 12, minHeight: 72 },
  rail: { width: 18, alignItems: "center" },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: color.leaf, marginTop: 18 },
  line: { flex: 1, width: 2, backgroundColor: color.leafBorder, marginTop: 4 },
  card: {
    flex: 1,
    marginBottom: 12,
    borderRadius: 16,
    backgroundColor: color.white,
    borderWidth: 1,
    borderColor: color.slate200,
    padding: 16,
    gap: 6,
  },
  when: { fontSize: 13, fontWeight: "800", color: color.leafText },
  text: { fontSize: 16, lineHeight: 24, color: color.slate700 },
});
