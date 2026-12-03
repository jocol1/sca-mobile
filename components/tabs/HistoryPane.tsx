import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react-native";
import { saveDossier } from "../../lib/api";
import { parseDated } from "../../lib/parse";
import { t } from "../../lib/strings";
import { fieldValues } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier, ScaSavedField } from "../../lib/types";
import { TabTitle } from "./FieldBlock";

export function HistoryPane({ dossier }: { dossier: ScaDossier }) {
  const client = useQueryClient();
  const [pane, setPane] = useState<"upcoming" | "history">("upcoming");
  const [draft, setDraft] = useState("");
  const key = pane === "upcoming" ? "upcoming" : "interaction";
  const rows = fieldValues(dossier, key);

  const save = useMutation({
    mutationFn: async (fields: ScaSavedField[]) =>
      saveDossier({
        id: dossier.id,
        sourceText: dossier.sourceText,
        fields,
        stage: dossier.stage ?? "smart",
      }),
    onSuccess: () => {
      setDraft("");
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
    },
    onError: (err) => Alert.alert(t.loadError, err instanceof Error ? err.message : t.loadError),
  });

  function replaceKey(values: string[]) {
    const others = dossier.fields.filter((f) => f.key !== key);
    const next: ScaSavedField[] = [
      ...others,
      ...values
        .filter((v) => v.trim())
        .map((value) => ({ key, value: value.trim(), kind: "fact" as const, excerpt: "history" })),
    ];
    save.mutate(next);
  }

  function addRow() {
    const text = draft.trim();
    if (!text) return;
    replaceKey([...rows, text]);
  }

  function removeAt(index: number) {
    replaceKey(rows.filter((_, i) => i !== index));
  }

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
        <View style={styles.addRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={pane === "upcoming" ? "Mốc sắp tới (ngày — nội dung)" : "Lịch sử tiếp xúc…"}
            placeholderTextColor={color.faint}
            style={styles.input}
          />
          <Pressable style={styles.addBtn} onPress={addRow} disabled={save.isPending}>
            {save.isPending ? <ActivityIndicator color={color.white} /> : <Plus size={18} color={color.white} />}
          </Pressable>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {rows.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>{t.emptyYet}</Text>
            <Text style={styles.emptyHint}>
              {pane === "upcoming" ? "Thêm mốc sắp tới ở ô phía trên." : "Thêm lần tiếp xúc đã xảy ra."}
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
              <Pressable onPress={() => removeAt(index)} hitSlop={8} style={styles.trash}>
                <Trash2 size={16} color={color.danger} />
              </Pressable>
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
  addRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingHorizontal: 12,
    fontSize: 14,
    color: color.text,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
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
  item: { flexDirection: "row", gap: 8, minHeight: 64 },
  rail: { width: 16, alignItems: "center" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.leaf, marginTop: 18 },
  line: { flex: 1, width: 2, backgroundColor: color.leafBorder, marginTop: 4 },
  card: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: color.white,
    borderWidth: 1,
    borderColor: color.slate200,
    padding: 14,
    gap: 4,
    marginBottom: 8,
  },
  when: { fontSize: 12, fontWeight: "800", color: color.leafText },
  text: { fontSize: 15, lineHeight: 22, color: color.text },
  trash: { paddingTop: 18, paddingHorizontal: 4 },
});
