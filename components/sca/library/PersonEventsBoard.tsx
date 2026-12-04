import { Flag, Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { historySortKey, parseLooseViDate } from "@/lib/sca/core/historyKind";
import { readHistoryEntry, writeHistoryEntry } from "@/lib/sca/core/review";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";
import { ScaTextInput } from "../ScaTextInput";
import { Labeled } from "./Labeled";

function todayVi(): string {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
}

/** Dated events in this person's life (job, news, conferences) — not our contacts with them. */
export function PersonEventsBoard({
  values,
  saving,
  onReplace,
  onAppend,
  onRemove,
}: {
  values: string[];
  saving?: boolean;
  onReplace: (index: number, value: string) => void;
  onAppend: (value: string) => void;
  onRemove: (index: number) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  /** `index` null = a new event. A new key remounts the form each opening. */
  const [form, setForm] = useState<{ open: boolean; index: number | null; key: number }>({ open: false, index: null, key: 0 });
  const rows = values
    .map((value, index) => ({ index, value, ...readHistoryEntry(value) }))
    .sort((left, right) => historySortKey(right.when) - historySortKey(left.when));
  const draft = form.index === null ? { when: todayVi(), note: "" } : readHistoryEntry(values[form.index] ?? "");
  const openForm = (index: number | null) => setForm((current) => ({ open: true, index, key: current.key + 1 }));
  const close = () => setForm((current) => ({ ...current, open: false }));

  function commit(when: string, note: string) {
    const stored = writeHistoryEntry(when, note);
    if (form.index === null) onAppend(stored);
    else onReplace(form.index, stored);
    close();
  }

  return (
    <View style={styles.fill}>
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <Flag size={20} color={tw.amber600} />
          <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
            {t("sca", "libraryEvents")}
          </Text>
          {rows.length > 0 ? <Text style={styles.count}>{rows.length}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "libraryEventsAdd")} disabled={saving} onPress={() => openForm(null)} style={[styles.add, saving && styles.off]}>
          <Plus size={18} color={tw.white} />
        </Pressable>
      </View>
      <ScrollView style={styles.fill} contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 16 }]}>
        {rows.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{t("sca", "libraryEventsEmpty")}</Text>
            <ScaButton Icon={Plus} label={t("sca", "libraryEventsAdd")} disabled={saving} onPress={() => openForm(null)} />
          </View>
        ) : (
          rows.map((row) => (
            <View key={row.index} style={styles.row}>
              <Text style={styles.when}>{row.when || "—"}</Text>
              <Text style={styles.note}>{row.note || t("sca", "libraryEvents")}</Text>
              <View style={styles.actions}>
                <Pressable accessibilityRole="button" disabled={saving} onPress={() => openForm(row.index)} style={styles.action}>
                  <Text style={styles.edit}>{t("sca", "edit")}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={saving} onPress={() => onRemove(row.index)} style={styles.action}>
                  <Text style={styles.remove}>{t("sca", "delete")}</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>
      <ScaSheet open={form.open} onClose={close} title={t("sca", form.index === null ? "libraryEventsAdd" : "edit")} size="wide">
        <EventForm key={form.key} initial={draft} onCancel={close} onSave={commit} />
      </ScaSheet>
    </View>
  );
}

function EventForm({ initial, onSave, onCancel }: { initial: { when: string; note: string }; onSave: (when: string, note: string) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const [when, setWhen] = useState(initial.when || todayVi());
  const [note, setNote] = useState(initial.note);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const day = when.trim() ? parseLooseViDate(when) : "";
    if (when.trim() && !day) {
      setError(t("sca", "relNeedDate"));
      return;
    }
    onSave(day || initial.when, note.trim());
  }

  return (
    <View style={styles.form}>
      <Labeled label={t("sca", "relDate")}>
        <ScaTextInput accessibilityLabel={t("sca", "relDate")} value={when} onChangeText={setWhen} placeholder={t("sca", "historyDatePh")} maxLength={10} />
      </Labeled>
      <Labeled label={t("sca", "libraryEventsWhat")}>
        <ScaTextInput accessibilityLabel={t("sca", "libraryEventsWhat")} value={note} onChangeText={setNote} minRows={3} maxLength={400} />
      </Labeled>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <View style={styles.formActions}>
        <ScaButton kind="ghost" label={t("sca", "cancel")} onPress={onCancel} />
        <ScaButton label={t("sca", "historySave")} disabled={!note.trim()} onPress={submit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: tw.white },
  head: { flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: tw.slate100, paddingHorizontal: 16, paddingVertical: 10 },
  titleRow: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flexShrink: 1, fontFamily: font.semibold, fontSize: 16, color: tw.slate900 },
  count: { overflow: "hidden", borderRadius: radius.full, backgroundColor: tw.amber100, paddingHorizontal: 8, paddingVertical: 2, fontFamily: font.semibold, fontSize: 12, color: tw.amber900 },
  add: { height: 44, width: 44, borderRadius: radius.xl, backgroundColor: tw.blue700, alignItems: "center", justifyContent: "center" },
  off: { opacity: 0.5 },
  list: { paddingHorizontal: 16, paddingTop: 8, width: "100%", maxWidth: 768, alignSelf: "center" },
  empty: { minHeight: 192, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 16 },
  emptyText: { textAlign: "center", fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  row: { borderBottomWidth: 1, borderBottomColor: tw.slate100, paddingVertical: 12 },
  when: { fontFamily: font.semibold, fontSize: 14, color: tw.slate800 },
  note: { marginTop: 2, fontFamily: font.regular, fontSize: 15, lineHeight: 24, color: tw.slate900 },
  actions: { flexDirection: "row", gap: 16, marginTop: 4 },
  action: { minHeight: 36, justifyContent: "center" },
  edit: { fontFamily: font.medium, fontSize: 14, color: tw.slate500 },
  remove: { fontFamily: font.medium, fontSize: 14, color: tw.slate400 },
  form: { gap: 12 },
  formActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  error: { fontFamily: font.regular, fontSize: 14, color: tw.red700 },
});
