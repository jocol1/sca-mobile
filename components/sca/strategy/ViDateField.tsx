import { Calendar } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { parseLooseViDate } from "@/lib/sca/core/historyKind";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";

/**
 * The due date of one step: tap, type dd/mm (or dd/mm/yyyy), leave the box. Emptied clears the date;
 * text that is not a date is dropped.
 */
export function ViDateField({ value, onChange, disabled }: { value: string; onChange: (viDate: string) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);

  function done() {
    if (draft === null) return;
    const next = draft.trim() ? parseLooseViDate(draft) : "";
    setDraft(null);
    if ((next || !draft.trim()) && next !== value) onChange(next);
  }

  return (
    <View style={styles.pill}>
      <Calendar size={16} color={tw.slate400} />
      {draft === null ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t("sca", "historyDate")} ${value}`.trim()} disabled={disabled} onPress={() => setDraft(value)} hitSlop={8} style={styles.press}>
          <Text style={[styles.text, !value && styles.placeholder]}>{value || t("sca", "historyDatePh")}</Text>
        </Pressable>
      ) : (
        <TextInput autoFocus accessibilityLabel={t("sca", "historyDate")} value={draft} onChangeText={setDraft} onBlur={done} onSubmitEditing={done} placeholder={t("sca", "historyDatePh")} placeholderTextColor={tw.slate400} maxLength={10} style={styles.input} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, borderRadius: radius.full, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 12 },
  press: { justifyContent: "center", minWidth: 92 },
  text: { fontFamily: font.regular, fontSize: 14, color: tw.slate800, fontVariant: ["tabular-nums"] },
  placeholder: { color: tw.slate400 },
  input: { width: 100, height: 38, padding: 0, fontFamily: font.regular, fontSize: 15, color: tw.slate900 },
});
