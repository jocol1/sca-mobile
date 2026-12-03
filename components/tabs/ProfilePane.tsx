import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Contact, Gem, StickyNote, ThumbsDown, ThumbsUp } from "lucide-react-native";
import { ContactActions } from "../ContactActions";
import { FACT_ICONS } from "../../lib/chrome";
import { useScaLayout } from "../../lib/layout";
import { dossierHeadline, initialsOf } from "../../lib/person";
import { fieldLabel, t } from "../../lib/strings";
import { fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";

const SHORT = ["alias", "full_name", "phone", "email", "birth_date", "company", "title", "introducer", "sector", "hometown", "position"] as const;
const WIDE = ["experience", "capability", "achievement"] as const;

export function ProfilePane({ dossier }: { dossier: ScaDossier }) {
  const { tablet } = useScaLayout();
  const [sourceOpen, setSourceOpen] = useState(false);
  const headline = dossierHeadline(dossier);
  const strength = fieldValue(dossier, "strength");
  const risk = fieldValue(dossier, "risk");
  const note = fieldValue(dossier, "personal_note");

  return (
    <ScrollView contentContainerStyle={[styles.body, tablet && styles.bodyWide]} style={{ backgroundColor: tablet ? color.pane : color.white }}>
      <View style={[styles.hero, tablet && styles.card]}>
        <View style={styles.avatar}>
          <Text style={styles.initials}>{initialsOf(headline)}</Text>
        </View>
        <Text style={styles.heroName}>{headline}</Text>
      </View>
      <ContactActions dossier={dossier} />

      <View style={tablet ? styles.card : styles.block}>
        <View style={styles.headRow}>
          <Contact size={16} color={color.faint} />
          <Text style={styles.blockTitle}>{t.profileInfo}</Text>
        </View>
        <View style={tablet ? styles.factGrid : undefined}>
          {[...SHORT, ...WIDE].map((key) => {
            const Icon = FACT_ICONS[key];
            const value = fieldValue(dossier, key);
            const wide = WIDE.includes(key as (typeof WIDE)[number]);
            return (
              <View key={key} style={[styles.fact, tablet && styles.factWide, wide && tablet ? styles.factSpan : null]}>
                {Icon ? <Icon size={16} color={color.faint} /> : null}
                <View style={{ flex: 1 }}>
                  <Text style={styles.factLabel}>{fieldLabel(key)}</Text>
                  <Text style={[styles.factValue, !value && styles.empty]}>{value || t.emptyYet}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      <View style={tablet ? styles.card : styles.block}>
        <View style={styles.headRow}>
          <Gem size={16} color={color.faint} />
          <Text style={styles.blockTitle}>{t.profileStrengths}</Text>
        </View>
        <View style={[styles.split, tablet && styles.splitWide]}>
          <FactCol tone="up" title={t.field_strength} text={strength} Icon={ThumbsUp} />
          <FactCol tone="down" title={t.profileLimits} text={risk} Icon={ThumbsDown} />
        </View>
      </View>

      <View style={tablet ? styles.card : styles.block}>
        <View style={styles.headRow}>
          <StickyNote size={16} color={color.faint} />
          <Text style={styles.blockTitle}>{t.field_personal_note}</Text>
        </View>
        <Text style={[styles.source, !note && styles.empty]}>{note || t.emptyYet}</Text>
      </View>

      {dossier.sourceText.trim() ? (
        <Pressable onPress={() => setSourceOpen((open) => !open)} style={tablet ? styles.card : styles.block}>
          <Text style={styles.blockTitle}>{t.sourceNoteTitle}</Text>
          {sourceOpen ? <Text style={styles.source}>{dossier.sourceText}</Text> : null}
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

function FactCol({
  tone,
  title,
  text,
  Icon,
}: {
  tone: "up" | "down";
  title: string;
  text: string;
  Icon: typeof ThumbsUp;
}) {
  const on = tone === "up";
  return (
    <View style={[styles.col, { backgroundColor: on ? color.emerald50 : color.rose50, flex: 1 }]}>
      <View style={styles.headRow}>
        <Icon size={14} color={on ? color.emerald : color.rose} />
        <Text style={[styles.colTitle, { color: on ? color.emerald : color.rose }]}>{title}</Text>
      </View>
      <Text style={styles.colBody}>{text || t.emptyYet}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingBottom: 48, backgroundColor: color.white },
  bodyWide: { padding: 16, gap: 14, backgroundColor: color.pane },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.8)",
    backgroundColor: color.white,
    padding: 18,
    shadowColor: "#0f172a",
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(226,232,240,0.8)",
  },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: color.leaf, alignItems: "center", justifyContent: "center" },
  initials: { color: color.white, fontSize: 18, fontWeight: "800" },
  heroName: { flex: 1, fontSize: 20, fontWeight: "800", color: color.text, lineHeight: 26 },
  block: { paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
  headRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  blockTitle: { fontSize: 15, fontWeight: "800", color: color.text },
  factGrid: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 },
  fact: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    minHeight: 56,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  factWide: { width: "48%", borderBottomWidth: 0, paddingVertical: 12 },
  factSpan: { width: "100%" },
  factLabel: { fontSize: 13, fontWeight: "600", color: color.muted, marginBottom: 4 },
  factValue: { fontSize: 16, fontWeight: "600", color: color.slate700, lineHeight: 22 },
  empty: { fontStyle: "italic", fontWeight: "400", color: color.faint, marginTop: 2 },
  split: { gap: 10 },
  splitWide: { flexDirection: "row" },
  col: { borderRadius: 14, padding: 14, gap: 8 },
  colTitle: { fontSize: 14, fontWeight: "800" },
  colBody: { fontSize: 15, lineHeight: 22, color: color.slate700 },
  source: { fontSize: 15, lineHeight: 24, color: color.slate700, marginTop: 4 },
});
