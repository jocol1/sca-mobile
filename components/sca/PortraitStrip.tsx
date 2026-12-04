import { Landmark, Target, UserRound, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { figureLabel, portraitSourceKey, readPortrait } from "@/lib/sca/core/portrait";
import { roleLabelIn, traitLabelIn } from "@/lib/sca/core/portraitEn";
import { useScaTr } from "@/lib/sca/i18n/useScaTr";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { PortraitPicker } from "./PortraitPicker";

/**
 * Role / figure / trait chips; tap to pick. `compact` is the header version: chips only, nothing until a role is set.
 */
export function PortraitStrip({ value, hintText, compact, onSave }: { value: string; hintText: string; compact?: boolean; onSave: (next: string) => void }) {
  const { t } = useTranslation();
  const scaTr = useScaTr();
  /** A new key per opening so the picker starts from what is saved. */
  const [picker, setPicker] = useState({ open: false, key: 0 });
  const portrait = readPortrait(value);
  const role = roleLabelIn(portrait, scaTr);
  const figure = figureLabel(portrait);
  const trait = traitLabelIn(portrait, scaTr);
  const sourceInk = portrait.source === "ai" && !portrait.pinned ? "#6d28d9" : portrait.source === "confirmed" || portrait.pinned ? tw.emerald700 : tw.slate500;

  if (compact && !role) return null;

  const chip = (Icon: LucideIcon, label: string, bg: string, ink: string) => (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Icon size={12} color={ink} />
      <Text numberOfLines={1} style={[styles.chipText, { color: ink }]}>
        {label}
      </Text>
    </View>
  );

  return (
    <View style={[styles.strip, compact && styles.stripCompact]}>
      {compact ? null : <Text style={styles.title}>{t("sca", "portraitTitle")}</Text>}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("sca", "portraitPick")}
        onPress={() => setPicker((current) => ({ open: true, key: current.key + 1 }))}
        hitSlop={8}
        style={styles.chips}
      >
        {role ? (
          <>
            {chip(Landmark, role, tw.blue100, tw.blue800)}
            {figure ? chip(UserRound, figure, "#ede9fe", "#5b21b6") : null}
            {trait ? chip(Target, trait, "#ccfbf1", "#115e59") : null}
            {compact ? null : <Text style={[styles.source, { color: sourceInk }]}>{t("sca", portraitSourceKey(portrait))}</Text>}
          </>
        ) : (
          <Text style={styles.empty}>{t("sca", "portraitEmpty")}</Text>
        )}
      </Pressable>
      {picker.open ? (
        <PortraitPicker key={picker.key} value={value} hintText={hintText} onClose={() => setPicker((current) => ({ ...current, open: false }))} onSave={onSave} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { gap: 4, alignItems: "flex-start" },
  stripCompact: { paddingBottom: 4 },
  title: { fontFamily: font.regular, fontSize: 11, color: tw.slate400 },
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, minHeight: 28 },
  chip: { maxWidth: 220, minHeight: 28, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.full, paddingHorizontal: 8 },
  chipText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 12 },
  source: { fontFamily: font.semibold, fontSize: 11 },
  empty: { fontFamily: font.regular, fontSize: 12, color: tw.slate400 },
});
