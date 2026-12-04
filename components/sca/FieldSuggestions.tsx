import { Check, Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SCA_VALUE_MAX } from "@/lib/sca/constants";
import { hasPick, SCA_FIELD_SUGGESTIONS, togglePick } from "@/lib/sca/fieldSuggestions";
import { fieldSuggestionsIn } from "@/lib/sca/fieldSuggestionsEn";
import { useScaTr } from "@/lib/sca/i18n/useScaTr";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaFieldKey } from "@/lib/sca/types";

/** The guiding question of a field, for fields that have suggestions. */
export function FieldQuestion({ fieldKey }: { fieldKey: ScaFieldKey }) {
  const { t } = useTranslation();
  if (!SCA_FIELD_SUGGESTIONS[fieldKey] && fieldKey !== "communication") return null;
  return <Text style={styles.question}>{t("sca", `fieldAsk_${fieldKey}`)}</Text>;
}

/** Tap-to-pick answers under a field; picking adds "; Option" to the text, picking again removes it. */
export function FieldSuggestionChips({ fieldKey, value, onChange }: { fieldKey: ScaFieldKey; value: string; onChange: (next: string) => void }) {
  const { t } = useTranslation();
  // Answers in the SCA language; the picked text goes into the field as shown.
  const options = fieldSuggestionsIn(fieldKey, useScaTr());
  if (!options?.length) return null;
  return (
    <View style={styles.block}>
      <Text style={styles.suggest}>{t("sca", "fieldSuggest")}</Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const on = hasPick(value, option);
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(togglePick(value, option, SCA_VALUE_MAX))}
              style={[styles.chip, on && styles.chipOn]}
            >
              {on ? <Check size={12} color={tw.blue800} /> : null}
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{option}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Longer than a tap-chip — leftover AI paragraphs stay as text, not one giant pill. */
const SAVED_CHIP_MAX = 72;

/** Saved picks as chips so "A; B; C" is readable without opening the field. */
export function SavedPickChips({ fieldKey, value, onPick, disabled }: { fieldKey: ScaFieldKey; value: string; onPick?: (next: string) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const options = fieldSuggestionsIn(fieldKey, useScaTr()) ?? [];
  const rest = options.filter((option) => !hasPick(value, option));
  const picks = value
    .split(/\s*;\s*|\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const known = new Set((SCA_FIELD_SUGGESTIONS[fieldKey] ?? []).map((option) => option.toLowerCase()));
  const chips = picks.filter((pick) => known.has(pick.toLowerCase()) || pick.length <= SAVED_CHIP_MAX);
  const notes = picks.filter((pick) => !known.has(pick.toLowerCase()) && pick.length > SAVED_CHIP_MAX);
  const canAdd = Boolean(onPick && rest.length);
  if (!chips.length && !canAdd) {
    return value.trim() ? <Text style={styles.note}>{value}</Text> : null;
  }
  return (
    <View style={styles.saved}>
      <View style={styles.chips}>
        {chips.map((pick) => (
          <View key={pick} style={[styles.chip, styles.chipOn]}>
            <Text style={[styles.chipText, styles.chipTextOn]}>{pick}</Text>
          </View>
        ))}
        {canAdd ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("sca", "fieldAddChip")}
            accessibilityState={{ expanded: open, disabled }}
            disabled={disabled}
            onPress={() => setOpen((current) => !current)}
            hitSlop={6}
            style={[styles.add, open && styles.chipOn, disabled && styles.off]}
          >
            <Plus size={14} color={open ? tw.blue700 : tw.slate500} style={open ? styles.turned : undefined} />
          </Pressable>
        ) : null}
      </View>
      {open && canAdd ? (
        <View style={styles.chips}>
          {rest.map((option) => (
            <Pressable key={option} accessibilityRole="button" disabled={disabled} onPress={() => onPick?.(togglePick(value, option, SCA_VALUE_MAX))} style={[styles.chip, disabled && styles.off]}>
              <Text style={styles.chipText}>{option}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {notes.map((note) => (
        <Text key={note.slice(0, 40)} style={styles.note}>
          {note}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  question: { fontFamily: font.regular, fontSize: 13, lineHeight: 20, color: tw.slate600 },
  block: { marginTop: 8, gap: 6 },
  suggest: { fontFamily: font.semibold, fontSize: 11, color: tw.slate400 },
  saved: { gap: 8, marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { maxWidth: "100%", minHeight: 32, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.full, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 10, paddingVertical: 4 },
  chipOn: { borderColor: tw.blue200, backgroundColor: tw.blue50 },
  chipText: { flexShrink: 1, fontFamily: font.medium, fontSize: 12, color: tw.slate700 },
  chipTextOn: { fontFamily: font.semibold, color: tw.blue800 },
  add: { height: 32, width: 32, alignItems: "center", justifyContent: "center", borderRadius: radius.full, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  turned: { transform: [{ rotate: "45deg" }] },
  off: { opacity: 0.5 },
  note: { fontFamily: font.regular, fontSize: 15, lineHeight: 24, color: tw.slate700 },
});
