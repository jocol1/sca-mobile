import { ScrollView, StyleSheet, Text, View } from "react-native";
import { parseCommProfile } from "../../lib/parse";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { color, discColor, vakadColor } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";
import { FieldBlock, TabTitle } from "./FieldBlock";

const DISC = ["D", "I", "C", "S"] as const;
const VAKAD = ["V", "A", "K", "AD"] as const;

export function PersonalityPane({ dossier }: { dossier: ScaDossier }) {
  const keys = TAB_KEYS.personality;
  return (
    <ScrollView contentContainerStyle={styles.body} style={styles.root}>
      <TabTitle>{t.tab_personality}</TabTitle>
      <Text style={styles.lead}>Đọc kiểu giao tiếp và phản ứng — không chỉ danh sách tick.</Text>
      {keys.map((key) => {
        const value = fieldValue(dossier, key);
        if (key === "communication") {
          return (
            <View key={key} style={styles.commWrap}>
              <Text style={styles.commLabel}>{fieldLabel(key)}</Text>
              {value.trim() ? <CommBlock value={value} /> : <Text style={styles.empty}>{t.emptyYet}</Text>}
            </View>
          );
        }
        return <FieldBlock key={key} label={fieldLabel(key)} value={value} />;
      })}
    </ScrollView>
  );
}

function CommBlock({ value }: { value: string }) {
  const profile = parseCommProfile(value);
  return (
    <View style={{ gap: 14 }}>
      <View style={styles.card}>
        <Text style={styles.model}>DISC</Text>
        <View style={styles.discGrid}>
          {DISC.map((code) => {
            const score = profile.disc[code] ?? 0;
            return (
              <View key={code} style={styles.discCell}>
                <View
                  style={[
                    styles.discFill,
                    { height: Math.max(8, Math.round((score / 100) * 64)), backgroundColor: discColor[code] },
                  ]}
                />
                <Text style={[styles.discCode, { color: discColor[code] }]}>
                  {code} · {score}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
      <View style={styles.card}>
        <Text style={styles.model}>VAKAD</Text>
        {VAKAD.map((code) => {
          const score = profile.vakad[code] ?? 0;
          return (
            <View key={code} style={styles.vakadRow}>
              <Text style={styles.vakadCode}>{code}</Text>
              <View style={styles.vakadTrack}>
                <View style={[styles.vakadFill, { flex: Math.max(score, 1) }]} />
                <View style={{ flex: Math.max(100 - score, 1) }} />
              </View>
              <Text style={styles.vakadScore}>{score}</Text>
            </View>
          );
        })}
      </View>
      {profile.note ? <Text style={styles.note}>{profile.note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.pane },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 12 },
  lead: { fontSize: 14, lineHeight: 20, color: color.muted, marginBottom: 4 },
  empty: { fontSize: 16, fontStyle: "italic", color: color.faint, paddingVertical: 8 },
  commWrap: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    padding: 16,
    gap: 12,
  },
  commLabel: { fontSize: 13, fontWeight: "700", color: color.muted },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.slate50,
    padding: 14,
    gap: 10,
  },
  model: { fontSize: 15, fontWeight: "800", color: color.text },
  discGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  discCell: {
    width: "47%",
    height: 72,
    borderRadius: 12,
    backgroundColor: color.white,
    overflow: "hidden",
    justifyContent: "flex-end",
    borderWidth: 1,
    borderColor: color.slate200,
  },
  discFill: { position: "absolute", left: 0, right: 0, bottom: 0, opacity: 0.35 },
  discCode: { fontSize: 14, fontWeight: "800", padding: 10 },
  vakadRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 28 },
  vakadCode: { width: 32, fontSize: 13, fontWeight: "800", color: vakadColor },
  vakadTrack: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    backgroundColor: color.slate100,
    overflow: "hidden",
    flexDirection: "row",
  },
  vakadFill: { height: 10, backgroundColor: vakadColor },
  vakadScore: { width: 32, fontSize: 13, fontWeight: "700", color: color.slate600, textAlign: "right" },
  note: { fontSize: 16, lineHeight: 24, color: color.slate700 },
});
