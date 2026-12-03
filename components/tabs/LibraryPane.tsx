import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { DOC_ICON, EVENT_ICON } from "../../lib/chrome";
import { parseDated } from "../../lib/parse";
import { t } from "../../lib/strings";
import { fieldValues } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";
import { TabTitle } from "./FieldBlock";

export function LibraryPane({ dossier }: { dossier: ScaDossier }) {
  const [pane, setPane] = useState<"docs" | "events">("docs");
  const docs = fieldValues(dossier, "library_doc");
  const events = fieldValues(dossier, "life_event");
  const rows = pane === "docs" ? docs : events;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <TabTitle>{t.tab_library}</TabTitle>
        <View style={styles.seg}>
          {(["docs", "events"] as const).map((id) => (
            <Pressable key={id} onPress={() => setPane(id)} style={[styles.chip, pane === id && styles.chipOn]}>
              <Text style={[styles.chipText, pane === id && styles.chipTextOn]}>
                {id === "docs" ? t.libraryDocs : t.libraryEvents}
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
              {pane === "docs" ? "Chưa gắn tài liệu / link." : "Chưa có mốc sự kiện đời sống."}
            </Text>
          </View>
        ) : null}
        {pane === "docs"
          ? docs.map((doc, index) => {
              const Icon = DOC_ICON;
              return (
                <View key={index} style={styles.card}>
                  <View style={styles.icon}>
                    <Icon size={18} color={color.leafText} />
                  </View>
                  <Text style={styles.doc}>{doc}</Text>
                </View>
              );
            })
          : events.map((event, index) => {
              const item = parseDated(event);
              const Icon = EVENT_ICON;
              return (
                <View key={index} style={styles.card}>
                  <View style={[styles.icon, { backgroundColor: "#fffbeb" }]}>
                    <Icon size={18} color={color.amber} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    {item.when ? <Text style={styles.when}>{item.when}</Text> : null}
                    <Text style={styles.doc}>{item.body}</Text>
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
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 12 },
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
  card: {
    flexDirection: "row",
    gap: 14,
    alignItems: "flex-start",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    minHeight: 72,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: color.leafSofter,
    alignItems: "center",
    justifyContent: "center",
  },
  doc: { flex: 1, fontSize: 16, fontWeight: "600", color: color.text, lineHeight: 24 },
  when: { fontSize: 13, fontWeight: "800", color: color.amber },
});
