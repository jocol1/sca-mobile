import { Check, Plus, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useMdUp } from "@/hooks/sca/useMdUp";
import { SCA_DATED_KEYS, SCA_VALUE_MAX } from "@/lib/sca/constants";
import type { ScaInlineRow } from "@/lib/sca/core/inlineEdit";
import { scaTodayDate } from "@/lib/sca/core/prompt";
import { readHistoryEntry, writeHistoryEntry } from "@/lib/sca/core/review";
import { SCA_FIELD_INPUT } from "@/lib/sca/fieldInput";
import { SCA_FIELD_SUGGESTIONS } from "@/lib/sca/fieldSuggestions";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { AiGuessChip } from "../AiGuessChip";
import { CommunicationProfileEditor, CommunicationProfileView } from "../CommunicationProfile";
import { FieldQuestion, FieldSuggestionChips, SavedPickChips } from "../FieldSuggestions";
import { ScaButton } from "../ScaButton";
import { ScaTextInput } from "../ScaTextInput";

type InlineFieldRowProps = {
  row: ScaInlineRow;
  saving: boolean;
  /** Resolves true when saved, so the row can close. */
  onSave: (value: string) => Promise<boolean>;
};

/**
 * One field on the view screen: tap the name or the value to edit in place; Lưu saves the dossier.
 * Dated keys (current priorities) are entries with a date; the last, blank row adds a new one.
 */
export function InlineFieldRow({ row, saving, onSave }: InlineFieldRowProps) {
  const { t } = useTranslation();
  const mdUp = useMdUp();
  // Phong cách giao tiếp is DISC + VAKAD scores, shown as cards.
  const comm = row.key === "communication";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(row.value);
  const spec = SCA_FIELD_INPUT[row.key];
  const dated = SCA_DATED_KEYS.has(row.key);
  const adding = dated && row.index === null;
  const label = adding ? t("sca", row.key === "priority" ? "addPriority" : "addHistory") : t("sca", `field_${row.key}`);
  const entry = readHistoryEntry(draft);
  const saved = readHistoryEntry(row.value);
  const shown = dated ? [saved.when, saved.note.trim()].filter(Boolean).join(" · ") : row.value;

  function open() {
    // A new priority is "as of today" unless the user changes the date.
    setDraft(row.index === null && row.key === "priority" ? writeHistoryEntry(scaTodayDate(), "") : row.value);
    setEditing(true);
  }

  async function submit() {
    // A new dated row with only its date is nothing to save.
    if (adding && !entry.note.trim()) {
      setEditing(false);
      return;
    }
    if (await onSave(draft)) setEditing(false);
  }

  if (editing) {
    return (
      <View style={styles.editCard}>
        <View style={styles.band}>
          <Text accessibilityRole="header" style={styles.bandText}>
            {label}
          </Text>
        </View>
        <View style={styles.editBody}>
          <FieldQuestion fieldKey={row.key} />
          {comm ? (
            <CommunicationProfileEditor value={draft} onChange={setDraft} />
          ) : dated ? (
            <>
              <ScaTextInput
                accessibilityLabel={t("sca", "historyDate")}
                value={entry.when}
                onChangeText={(when) => setDraft(writeHistoryEntry(when, entry.note))}
                placeholder={t("sca", "historyDatePh")}
                maxLength={40}
              />
              <ScaTextInput
                autoFocus
                accessibilityLabel={t("sca", "historyNote")}
                value={entry.note}
                onChangeText={(note) => setDraft(writeHistoryEntry(entry.when, note))}
                placeholder={t("sca", "historyNotePh")}
                minRows={3}
                maxLength={SCA_VALUE_MAX}
              />
              <FieldSuggestionChips fieldKey={row.key} value={entry.note} onChange={(note) => setDraft(writeHistoryEntry(entry.when, note))} />
            </>
          ) : (
            <>
              <ScaTextInput autoFocus accessibilityLabel={label} value={draft} onChangeText={setDraft} minRows={spec.variant === "area" ? (spec.rows ?? 4) : 1} maxLength={SCA_VALUE_MAX} />
              <FieldSuggestionChips fieldKey={row.key} value={draft} onChange={setDraft} />
            </>
          )}
          <View style={styles.actions}>
            <ScaButton kind="ghost" Icon={X} label={t("sca", "inlineCancel")} onPress={() => setEditing(false)} />
            <ScaButton Icon={Check} label={t("sca", "inlineSave")} busy={saving} onPress={() => void submit()} />
          </View>
        </View>
      </View>
    );
  }

  const heading = (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={open} hitSlop={6} style={[styles.heading, adding && styles.headingAdd]}>
      <Text style={mdUp ? styles.bandText : styles.phoneLabel}>{label}</Text>
      {shown && row.kind === "hypothesis" ? <AiGuessChip excerpt={row.excerpt} /> : null}
      {adding ? <Plus size={16} color={tw.slate500} style={styles.plus} /> : null}
    </Pressable>
  );

  return (
    // On a wide screen a filled field carries a blue bar, so it stands out from an empty one.
    <View style={mdUp ? [styles.card, { borderLeftColor: shown ? tw.blue700 : tw.slate300 }] : styles.flat}>
      <View style={mdUp ? styles.band : styles.phoneBand}>{heading}</View>
      <View style={mdUp ? styles.body : styles.phoneBody}>
        {comm ? (
          // No button role here: the cards hold their own "i" buttons.
          <Pressable onPress={open}>
            {shown ? null : <FieldQuestion fieldKey={row.key} />}
            <CommunicationProfileView value={row.value} />
          </Pressable>
        ) : !dated && SCA_FIELD_SUGGESTIONS[row.key] ? (
          <>
            {shown ? null : (
              <Pressable accessibilityRole="button" onPress={open}>
                <FieldQuestion fieldKey={row.key} />
              </Pressable>
            )}
            <SavedPickChips fieldKey={row.key} value={row.value} onPick={(next) => void onSave(next)} disabled={saving} />
          </>
        ) : (
          <Pressable accessibilityRole="button" onPress={open}>
            {!shown && row.key === "priority" ? <FieldQuestion fieldKey={row.key} /> : <Text style={shown ? styles.value : styles.empty}>{shown || t("sca", "emptyYet")}</Text>}
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: "hidden", borderRadius: radius.x2, borderWidth: 1, borderLeftWidth: 4, borderColor: tw.slate200, backgroundColor: tw.white },
  flat: { borderBottomWidth: 1, borderBottomColor: tw.slate100, backgroundColor: tw.white },
  band: { borderBottomWidth: 1, borderBottomColor: tw.slate200, backgroundColor: tw.slate100, paddingHorizontal: 16, paddingVertical: 8 },
  phoneBand: { paddingHorizontal: 12, paddingVertical: 6 },
  bandText: { fontFamily: font.bold, fontSize: 16, color: tw.slate900 },
  phoneLabel: { fontFamily: font.medium, fontSize: 13, color: tw.slate500 },
  heading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  headingAdd: { minHeight: 32 },
  plus: { marginLeft: "auto" },
  body: { paddingHorizontal: 16, paddingVertical: 12 },
  phoneBody: { paddingHorizontal: 12, paddingBottom: 8 },
  value: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: tw.slate800 },
  empty: { fontFamily: font.regular, fontStyle: "italic", fontSize: 14, color: tw.slate400 },
  editCard: { overflow: "hidden", borderRadius: radius.x2, borderWidth: 1, borderColor: tw.blue200, backgroundColor: tw.blue50 },
  editBody: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 6 },
});
