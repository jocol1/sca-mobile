import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";
import { TabTitle } from "./FieldBlock";

const SEAL: Record<string, string> = {
  counsel_situation: "THẾ",
  counsel_move: "NÊN",
  counsel_avoid: "TRÁNH",
  counsel_ask: "HỎI",
};

export function CounselPane({ dossier }: { dossier: ScaDossier }) {
  const empty = TAB_KEYS.counsel.every((key) => !fieldValue(dossier, key).trim());
  return (
    <ScrollView contentContainerStyle={styles.body} style={styles.root}>
      <TabTitle>{t.tab_counsel}</TabTitle>
      <Text style={styles.lead}>Bốn ấn: tình hình · nên làm · tránh · câu hỏi lần gặp.</Text>

      {empty ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            Chưa có gợi ý Quân sư. Dán ghi chú buổi gặp để AI đề xuất THẾ / NÊN / TRÁNH / HỎI.
          </Text>
          <Pressable style={styles.cta} onPress={() => router.push(`/smart-input?id=${dossier.id}`)}>
            <Text style={styles.ctaText}>{t.smartInputForPerson}</Text>
          </Pressable>
          <Pressable style={styles.ctaGhost} onPress={() => router.push(`/chat-ai?id=${dossier.id}`)}>
            <Text style={styles.ctaGhostText}>Chat AI</Text>
          </Pressable>
        </View>
      ) : null}

      {TAB_KEYS.counsel.map((key) => {
        const value = fieldValue(dossier, key);
        return (
          <View key={key} style={styles.card}>
            <View style={styles.row}>
              <View style={styles.seal}>
                <Text style={styles.sealText}>{SEAL[key] ?? "ẤN"}</Text>
              </View>
              <Text style={styles.label}>{fieldLabel(key)}</Text>
            </View>
            <Text style={[styles.value, !value && styles.empty]}>{value || t.emptyYet}</Text>
          </View>
        );
      })}

      {!empty ? (
        <Pressable style={styles.ctaGhost} onPress={() => router.push(`/chat-ai?id=${dossier.id}`)}>
          <Text style={styles.ctaGhostText}>Cập nhật bằng Chat AI</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.parchment },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 12 },
  lead: { fontSize: 14, lineHeight: 20, color: color.inkMuted, marginBottom: 4 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.8)",
    backgroundColor: color.parchmentCard,
    padding: 16,
    gap: 10,
    minHeight: 96,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  seal: {
    width: 40,
    height: 40,
    borderWidth: 2,
    borderColor: color.seal,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-8deg" }],
  },
  sealText: { fontSize: 10, fontWeight: "800", color: color.seal },
  label: { flex: 1, fontSize: 15, fontWeight: "800", color: color.ink },
  value: { fontSize: 16, lineHeight: 24, color: color.inkMuted },
  empty: { fontStyle: "italic", color: "#a89378" },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.bronze,
    backgroundColor: color.parchmentCard,
    padding: 16,
    gap: 12,
  },
  emptyText: { fontSize: 15, lineHeight: 22, color: color.inkMuted },
  cta: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  ctaText: { color: color.white, fontWeight: "800", fontSize: 14 },
  ctaGhost: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.bronze,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  ctaGhostText: { color: color.ink, fontWeight: "800", fontSize: 14 },
});
