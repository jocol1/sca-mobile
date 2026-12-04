import { Calendar, Flag, Mail, MessageCircle, MoreHorizontal, Phone, Plus, Search, Users, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { weekdayText } from "@/lib/sca/core/commGuideEn";
import { historySortKey, parseLooseViDate, readHistoryRecord, SCA_HISTORY_KINDS, weekdayOf, writeHistoryRecord, type ScaHistoryEntry, type ScaHistoryKind } from "@/lib/sca/core/historyKind";
import { useScaTr } from "@/lib/sca/i18n/useScaTr";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";
import { ScaTextInput } from "../ScaTextInput";
import { Chip } from "./Chip";

const KIND_ICON: Record<ScaHistoryKind, LucideIcon> = {
  meet: Users,
  call: Phone,
  message: MessageCircle,
  email: Mail,
  other: MoreHorizontal,
};

const KIND_TONE: Record<ScaHistoryKind, { background: string; ink: string; dot: string; border: string }> = {
  meet: { background: tw.emerald50, ink: tw.emerald800, dot: tw.emerald100, border: tw.emerald200 },
  call: { background: tw.sky50, ink: tw.sky800, dot: tw.sky100, border: tw.sky200 },
  message: { background: tw.amber50, ink: tw.amber900, dot: tw.amber100, border: tw.amber200 },
  email: { background: tw.violet50, ink: tw.violet800, dot: tw.violet100, border: tw.violet200 },
  other: { background: tw.slate100, ink: tw.slate600, dot: tw.slate100, border: tw.slate200 },
};

function todayVi(): string {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
}

/** Interaction timeline: the times we met, called or messaged this person. */
export function HistoryBoard({
  values,
  saving,
  onReplace,
  onAppend,
  onRemove,
  onAddMilestone,
  onMoveToEvent,
}: {
  values: string[];
  saving?: boolean;
  onReplace: (index: number, value: string) => void;
  onAppend: (value: string) => void;
  onRemove: (index: number) => void;
  onAddMilestone?: () => void;
  /** Move a line that is not a contact of ours into the person's life events. */
  onMoveToEvent?: (index: number) => void;
}) {
  const { t } = useTranslation();
  const tr = useScaTr();
  const [onLayout, width] = useContainerWidth();
  const wide = width >= 720;
  const roomy = width >= 460;
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<ScaHistoryKind | "">("");
  /** `index` null = a new line. A new key remounts the form each opening. */
  const [form, setForm] = useState<{ open: boolean; index: number | null; key: number }>({ open: false, index: null, key: 0 });
  const hay = query.trim().toLowerCase();
  const rows = values
    .map((value, index) => ({ index, ...readHistoryRecord(value) }))
    .sort((left, right) => historySortKey(right.when) - historySortKey(left.when));
  const filtered = rows.filter((row) => (!kind || row.kind === kind) && (!hay || `${row.title} ${row.body}`.toLowerCase().includes(hay)));

  const openForm = (index: number | null) => setForm((current) => ({ open: true, index, key: current.key + 1 }));
  const close = () => setForm((current) => ({ ...current, open: false }));

  function commit(entry: ScaHistoryEntry) {
    const stored = writeHistoryRecord(entry);
    if (form.index === null) onAppend(stored);
    else onReplace(form.index, stored);
    close();
  }

  const draft: ScaHistoryEntry = form.index === null ? { when: todayVi(), kind: "meet", title: "", body: "" } : readHistoryRecord(values[form.index] ?? "");

  const chips = (
    <>
      <Chip active={!kind} onPress={() => setKind("")} label={t("sca", "historyKindAll")} />
      {SCA_HISTORY_KINDS.map((id) => (
        <Chip key={id} active={kind === id} tone={KIND_TONE[id]} onPress={() => setKind(id)} label={t("sca", `historyKind_${id}`)} Icon={KIND_ICON[id]} />
      ))}
    </>
  );

  const action = (label: string, onPress: () => void, color: string, disabled?: boolean) => (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.rowAction, disabled && styles.off]}>
      <Text style={[styles.rowActionText, { color }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View onLayout={onLayout} style={styles.board}>
      <View style={styles.header}>
        <View style={styles.headRow}>
          <View style={styles.titleBlock}>
            <View style={styles.titleRow}>
              <Calendar size={20} color={tw.sky600} />
              <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
                {t("sca", "historyBoardTitle")}
              </Text>
              {rows.length > 0 ? <Text style={styles.count}>{rows.length}</Text> : null}
            </View>
            {roomy ? <Text style={styles.hint}>{t("sca", "historyBoardHint")}</Text> : null}
          </View>
          <View style={styles.headActions}>
            {onAddMilestone ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "relAdd")} disabled={saving} onPress={onAddMilestone} style={[styles.ghost, saving && styles.off]}>
                <Flag size={16} color={tw.slate700} />
                {roomy ? <Text style={styles.ghostText}>{t("sca", "relAdd")}</Text> : null}
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "historyLog")} disabled={saving} onPress={() => openForm(null)} style={[styles.primary, saving && styles.off]}>
              <Plus size={16} color={tw.white} />
              {roomy ? <Text style={styles.primaryText}>{t("sca", "historyLog")}</Text> : null}
            </Pressable>
          </View>
        </View>

        <View style={[styles.tools, wide && styles.toolsWide]}>
          <View style={[styles.search, wide && styles.searchWide]}>
            <Search size={16} color={tw.slate400} />
            <TextInput accessibilityLabel={t("sca", "historySearch")} value={query} onChangeText={setQuery} placeholder={t("sca", "historySearch")} placeholderTextColor={tw.slate400} style={styles.searchInput} />
          </View>
          {wide ? (
            <View style={styles.chips}>{chips}</View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
              {chips}
            </ScrollView>
          )}
        </View>
      </View>

      <View style={styles.list}>
        {filtered.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{t("sca", "historyEmpty")}</Text>
            <ScaButton Icon={Plus} label={t("sca", "historyLog")} disabled={saving} onPress={() => openForm(null)} />
          </View>
        ) : (
          filtered.map((row, at) => {
            const Icon = KIND_ICON[row.kind];
            const tone = KIND_TONE[row.kind];
            const day = weekdayText(weekdayOf(row.when), tr);
            return (
              <View key={row.index} style={[styles.row, wide && styles.rowWide, !wide && at > 0 && styles.rowRule]}>
                <View style={wide ? styles.dateWide : styles.date}>
                  <Text style={styles.when}>{row.when || "—"}</Text>
                  {day ? <Text style={styles.weekday}>{day}</Text> : null}
                </View>
                {wide ? (
                  <View style={[styles.dot, { backgroundColor: tone.dot, borderColor: tone.border }]}>
                    <Icon size={16} color={tone.ink} />
                  </View>
                ) : null}
                <View style={[styles.entry, wide && styles.entryWide]}>
                  <View style={styles.entryHead}>
                    <View style={styles.entryText}>
                      <Text style={styles.entryTitle}>{row.title || t("sca", `historyKind_${row.kind}`)}</Text>
                      {row.body ? <Text style={styles.entryBody}>{row.body}</Text> : null}
                    </View>
                    <View style={[styles.tag, { backgroundColor: tone.dot }]}>
                      {wide ? null : <Icon size={12} color={tone.ink} />}
                      <Text style={[styles.tagText, { color: tone.ink }]}>{t("sca", `historyKind_${row.kind}`)}</Text>
                    </View>
                  </View>
                  <View style={styles.rowActions}>
                    {action(t("sca", "edit"), () => openForm(row.index), tw.slate500)}
                    {action(t("sca", "removeHistory"), () => onRemove(row.index), tw.slate500, saving)}
                    {onMoveToEvent ? action(t("sca", "historyToEvent"), () => onMoveToEvent(row.index), tw.blue700, saving) : null}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </View>

      <ScaSheet open={form.open} onClose={close} title={form.index === null ? t("sca", "historyLog") : t("sca", "edit")} size="wide">
        <HistoryForm key={form.key} initial={draft} onCancel={close} onSave={commit} />
      </ScaSheet>
    </View>
  );
}

function HistoryForm({ initial, onSave, onCancel }: { initial: ScaHistoryEntry; onSave: (entry: ScaHistoryEntry) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<ScaHistoryKind>(initial.kind);
  const [when, setWhen] = useState(initial.when || todayVi());
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (!title.trim()) return;
    // "20/10" means this year; the stored form is always dd/mm/yyyy.
    const date = parseLooseViDate(when);
    if (when.trim() && !date) {
      setError(t("sca", "relNeedDate"));
      return;
    }
    onSave({ kind, when: date || initial.when, title: title.trim(), body: body.trim() });
  }

  return (
    <View style={styles.form}>
      <View accessibilityRole="radiogroup" style={styles.chips}>
        {SCA_HISTORY_KINDS.map((id) => (
          <Chip key={id} role="radio" active={kind === id} tone={KIND_TONE[id]} onPress={() => setKind(id)} label={t("sca", `historyKind_${id}`)} Icon={KIND_ICON[id]} />
        ))}
      </View>
      <View>
        <Text style={styles.label}>{t("sca", "historyDate")}</Text>
        <ScaTextInput accessibilityLabel={t("sca", "historyDate")} value={when} onChangeText={setWhen} placeholder={t("sca", "historyDatePh")} maxLength={10} />
      </View>
      <View>
        <Text style={styles.label}>{t("sca", "historyTitle")}</Text>
        <ScaTextInput accessibilityLabel={t("sca", "historyTitle")} value={title} onChangeText={setTitle} minRows={1} />
      </View>
      <View>
        <Text style={styles.label}>{t("sca", "historyNote")}</Text>
        <ScaTextInput accessibilityLabel={t("sca", "historyNote")} value={body} onChangeText={setBody} minRows={3} />
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <View style={styles.formActions}>
        <ScaButton kind="ghost" label={t("sca", "cancel")} onPress={onCancel} />
        <ScaButton label={t("sca", "historySave")} disabled={!title.trim()} onPress={submit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  board: { borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  header: { borderBottomWidth: 1, borderBottomColor: tw.slate100, padding: 14, gap: 12 },
  headRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  titleBlock: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  title: { flexShrink: 1, fontFamily: font.semibold, fontSize: 16, color: tw.slate900 },
  count: { overflow: "hidden", borderRadius: radius.full, backgroundColor: tw.sky100, paddingHorizontal: 8, paddingVertical: 2, fontFamily: font.semibold, fontSize: 12, color: tw.sky800 },
  hint: { fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  headActions: { flexDirection: "row", gap: 8 },
  ghost: { minHeight: 44, minWidth: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, paddingHorizontal: 12 },
  ghostText: { fontFamily: font.semibold, fontSize: 14, color: tw.slate700 },
  primary: { minHeight: 44, minWidth: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: radius.xl, backgroundColor: tw.blue700, paddingHorizontal: 12 },
  primaryText: { fontFamily: font.semibold, fontSize: 14, color: tw.white },
  off: { opacity: 0.5 },
  tools: { gap: 8 },
  toolsWide: { flexDirection: "row", alignItems: "center" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, paddingHorizontal: 12 },
  searchWide: { flex: 1, maxWidth: 360, backgroundColor: tw.white },
  searchInput: { flex: 1, minWidth: 0, height: 42, fontFamily: font.regular, fontSize: 15, color: tw.slate900 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chipScroll: { gap: 6 },
  list: { padding: 14 },
  empty: { minHeight: 180, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 16 },
  emptyText: { maxWidth: 360, textAlign: "center", fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: tw.slate500 },
  row: { gap: 8, paddingVertical: 12 },
  rowWide: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 7 },
  rowRule: { borderTopWidth: 1, borderTopColor: tw.slate100 },
  date: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  dateWide: { width: 112, paddingTop: 4 },
  when: { fontFamily: font.semibold, fontSize: 14, color: tw.slate800 },
  weekday: { fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  dot: { height: 36, width: 36, borderRadius: radius.full, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  entry: { borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate100, backgroundColor: tw.white, paddingHorizontal: 14, paddingVertical: 10 },
  entryWide: { flex: 1, minWidth: 0 },
  entryHead: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  entryText: { flex: 1, minWidth: 0, gap: 4 },
  entryTitle: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: tw.slate900 },
  entryBody: { fontFamily: font.body, fontSize: 14, lineHeight: 22, color: tw.slate600 },
  tag: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 2 },
  tagText: { fontFamily: font.semibold, fontSize: 11 },
  rowActions: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, marginTop: 8 },
  rowAction: { minHeight: 36, justifyContent: "center" },
  rowActionText: { fontFamily: font.medium, fontSize: 14 },
  form: { gap: 12 },
  label: { marginBottom: 4, fontFamily: font.medium, fontSize: 14, color: tw.slate600 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
  formActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
