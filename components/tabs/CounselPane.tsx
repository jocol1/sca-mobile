import { ScrollView, StyleSheet, Text, View } from "react-native";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";

const SEAL: Record<string, string> = {
  counsel_situation: "THẾ",
  counsel_move: "NÊN",
  counsel_avoid: "TRÁNH",
  counsel_ask: "HỎI",
};

export function CounselPane({ dossier }: { dossier: ScaDossier }) {
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <Text style={styles.title}>{t.tab_counsel}</Text>
      {TAB_KEYS.counsel.map((key) => (
        <View key={key} style={styles.card}>
          <View style={styles.row}>
            <View style={styles.seal}>
              <Text style={styles.sealText}>{SEAL[key] ?? "ẤN"}</Text>
            </View>
            <Text style={styles.label}>{fieldLabel(key)}</Text>
          </View>
          <Text style={styles.value}>{fieldValue(dossier, key)}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 40, gap: 12, backgroundColor: color.parchment },
  title: { fontSize: 18, fontWeight: "700", color: color.ink, marginBottom: 4 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.8)",
    backgroundColor: color.parchmentCard,
    padding: 14,
    gap: 8,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  seal: {
    width: 32,
    height: 32,
    borderWidth: 2,
    borderColor: color.seal,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-8deg" }],
  },
  sealText: { fontSize: 9, fontWeight: "800", color: color.seal },
  label: { fontSize: 14, fontWeight: "700", color: color.ink },
  value: { fontSize: 15, lineHeight: 22, color: color.inkMuted },
});
