import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { DOC_ICON, EVENT_ICON } from "../../lib/chrome";
import { parseDated } from "../../lib/parse";
import { t } from "../../lib/strings";
import { fieldValues } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";

export function LibraryPane({ dossier }: { dossier: ScaDossier }) {
  const [pane, setPane] = useState<"docs" | "events">("docs");
  const docs = fieldValues(dossier, "library_doc");
  const events = fieldValues(dossier, "life_event");

  return (
    <View style={styles.root}>
      <View style={styles.seg}>
        {(["docs", "events"] as const).map((id) => (
          <Pressable key={id} onPress={() => setPane(id)} style={[styles.chip, pane === id && styles.chipOn]}>
            <Text style={[styles.chipText, pane === id && styles.chipTextOn]}>
              {id === "docs" ? t.libraryDocs : t.libraryEvents}
            </Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {pane === "docs"
          ? docs.map((doc, index) => {
              const Icon = DOC_ICON;
              return (
                <View key={index} style={styles.card}>
                  <View style={styles.icon}>
                    <Icon size={16} color={color.blue700} />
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
                    <Icon size={16} color={color.amber} />
                  </View>
                  <View style={{ flex: 1 }}>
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
  root: { flex: 1, backgroundColor: color.white },
  seg: { alignSelf: "flex-start", flexDirection: "row", margin: 12, padding: 2, borderRadius: 999, backgroundColor: color.slate100 },
  chip: { height: 40, paddingHorizontal: 16, borderRadius: 999, justifyContent: "center" },
  chipOn: { backgroundColor: color.white, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 2, elevation: 1 },
  chipText: { fontSize: 14, fontWeight: "600", color: color.muted },
  chipTextOn: { color: "#1e40af" },
  body: { paddingHorizontal: 12, paddingBottom: 40, gap: 8 },
  card: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
  },
  icon: { width: 36, height: 36, borderRadius: 10, backgroundColor: color.blue50, alignItems: "center", justifyContent: "center" },
  doc: { flex: 1, fontSize: 15, fontWeight: "600", color: color.text },
  when: { fontSize: 12, fontWeight: "700", color: color.amber, marginBottom: 2 },
});
