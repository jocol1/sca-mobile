import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ArrowLeft, Check, User } from "lucide-react-native";
import { PSYCH_ICONS } from "../../lib/chrome";
import { parseCommProfile } from "../../lib/parse";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { color, discColor, vakadColor } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";

const DISC = ["D", "I", "C", "S"] as const;
const VAKAD = ["V", "A", "K", "AD"] as const;

export function PersonalityPane({ dossier }: { dossier: ScaDossier }) {
  const keys = TAB_KEYS.personality;
  const [open, setOpen] = useState<string | null>(null);

  if (open) {
    const value = fieldValue(dossier, open);
    return (
      <ScrollView contentContainerStyle={styles.detail}>
        <Pressable onPress={() => setOpen(null)} style={styles.back}>
          <ArrowLeft size={16} color={color.slate600} />
          <Text style={styles.backText}>{t.tab_personality}</Text>
          <Text style={styles.backCount}>
            {keys.indexOf(open) + 1}/{keys.length}
          </Text>
        </Pressable>
        <Text style={styles.detailTitle}>{fieldLabel(open)}</Text>
        {open === "communication" ? <CommBlock value={value} /> : <Text style={styles.body}>{value || t.emptyYet}</Text>}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.list}>
      {keys.map((key, index) => {
        const Icon = PSYCH_ICONS[key] ?? User;
        const filled = Boolean(fieldValue(dossier, key));
        return (
          <Pressable key={key} onPress={() => setOpen(key)} style={styles.row}>
            <View style={styles.num}>
              <Text style={styles.numText}>{index + 1}</Text>
            </View>
            <Icon size={20} color={color.slate600} />
            <Text style={styles.rowTitle}>{fieldLabel(key)}</Text>
            {filled ? <Check size={16} color={color.emerald} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function CommBlock({ value }: { value: string }) {
  const profile = parseCommProfile(value);
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.card}>
        <Text style={styles.model}>DISC</Text>
        <View style={styles.discGrid}>
          {DISC.map((code) => {
            const score = profile.disc[code] ?? 0;
            return (
              <View key={code} style={styles.discCell}>
                <View style={[styles.discFill, { height: Math.max(6, Math.round((score / 100) * 52)), backgroundColor: discColor[code] }]} />
                <Text style={[styles.discCode, { color: discColor[code] }]}>
                  {code} {score}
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
      {profile.note ? <Text style={styles.body}>{profile.note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 8, gap: 6, paddingBottom: 40 },
  row: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: color.slate100, alignItems: "center", justifyContent: "center" },
  numText: { fontSize: 12, fontWeight: "700", color: color.slate600 },
  rowTitle: { flex: 1, fontSize: 15, fontWeight: "600", color: color.text },
  detail: { padding: 12, paddingBottom: 40, gap: 10 },
  back: { flexDirection: "row", alignItems: "center", gap: 6, height: 40 },
  backText: { fontSize: 14, fontWeight: "600", color: color.slate600 },
  backCount: { fontSize: 13, color: color.faint },
  detailTitle: { fontSize: 16, fontWeight: "700", color: color.text },
  body: { fontSize: 15, lineHeight: 22, color: color.slate700 },
  card: { borderRadius: 16, borderWidth: 1, borderColor: "#E6E8F0", backgroundColor: color.white, padding: 12, gap: 8 },
  model: { fontSize: 16, fontWeight: "700", color: color.text },
  discGrid: { height: 112, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  discCell: {
    width: "48%",
    height: 52,
    borderRadius: 10,
    backgroundColor: color.slate50,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  discFill: { position: "absolute", left: 0, right: 0, bottom: 0, opacity: 0.35 },
  discCode: { fontSize: 13, fontWeight: "800", padding: 8 },
  vakadRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  vakadCode: { width: 28, fontSize: 12, fontWeight: "700", color: vakadColor },
  vakadTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: color.slate100, overflow: "hidden", flexDirection: "row" },
  vakadFill: { height: 8, backgroundColor: vakadColor },
  vakadScore: { width: 28, fontSize: 12, fontWeight: "600", color: color.slate600, textAlign: "right" },
});
