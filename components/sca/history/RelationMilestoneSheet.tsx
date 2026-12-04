import { Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { isoToViDate, parseLooseViDate, viDateToIso } from "@/lib/sca/core/historyKind";
import { COOP_STATES, RELATION_NOTE_MAX, RELATION_STATES, RELATION_TRENDS, type RelationMilestone } from "@/lib/sca/core/relationTimeline";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";
import { ScaTextInput } from "../ScaTextInput";
import { Chip } from "./Chip";

type Status = Pick<RelationMilestone, "relation" | "coop" | "trend">;

type Props = {
  open: boolean;
  onClose: () => void;
  /** Status of the latest mốc — a new one starts from the same closeness / coop / trend. */
  fallback: Status;
  saving: boolean;
  onSave: (item: RelationMilestone) => void;
};

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Typed text → `YYYY-MM-DD` or `YYYY-MM`; "" when it is not a date up to today (the web's picker has `max`). */
function readDate(text: string, monthOnly: boolean): string {
  let iso = "";
  if (monthOnly) {
    const match = text.trim().match(/^(\d{1,2})[/.](\d{4})$/);
    if (match && Number(match[1]) >= 1 && Number(match[1]) <= 12) iso = `${match[2]}-${match[1]!.padStart(2, "0")}`;
  } else {
    iso = viDateToIso(parseLooseViDate(text));
  }
  return iso && iso <= todayIso().slice(0, iso.length) ? iso : "";
}

/** Popup for "Thêm mốc": when + what happened, then the status copied from the previous mốc. */
export function RelationMilestoneSheet({ open, onClose, fallback, saving, onSave }: Props) {
  const { t } = useTranslation();
  return (
    <ScaSheet open={open} onClose={onClose} title={t("sca", "relAddTitle")} size="wide">
      <MilestoneForm onClose={onClose} fallback={fallback} saving={saving} onSave={onSave} />
    </ScaSheet>
  );
}

/** Mounted with the sheet, so every opening starts from today and the latest status. */
function MilestoneForm({ onClose, fallback, saving, onSave }: Omit<Props, "open">) {
  const { t } = useTranslation();
  const [monthOnly, setMonthOnly] = useState(false);
  const [date, setDate] = useState(() => isoToViDate(todayIso()));
  const [relation, setRelation] = useState<RelationMilestone["relation"]>(fallback.relation || "new");
  const [coop, setCoop] = useState<RelationMilestone["coop"]>(fallback.coop || "none");
  const [trend, setTrend] = useState<RelationMilestone["trend"]>(fallback.trend || (fallback.relation ? "steady" : "start"));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  function toggleMonthOnly(next: boolean) {
    if (next === monthOnly) return;
    setMonthOnly(next);
    // "23/05/2021" ⇄ "05/2021"
    setDate(next ? date.replace(/^\d{1,2}[/.](?=\d{1,2}[/.]\d{4}$)/, "") : date.replace(/^(\d{1,2}[/.]\d{4})$/, "01/$1"));
  }

  function submit() {
    const iso = readDate(date, monthOnly);
    if (!iso) {
      setError(t("sca", "relNeedDate"));
      return;
    }
    onSave({ date: iso, relation, coop, trend, note: note.trim() });
  }

  function group<T extends string>(label: string, options: readonly T[], value: T | "", prefix: string, onChange: (value: T) => void) {
    return (
      <View accessibilityRole="radiogroup" accessibilityLabel={label}>
        <Text style={styles.heading}>{label}</Text>
        <View style={styles.options}>
          {options.map((option) => (
            <Chip key={option} role="radio" active={value === option} label={t("sca", `${prefix}${option}`)} tone={{ background: tw.white, ink: tw.slate600 }} onPress={() => onChange(option)} />
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <View>
        <View style={styles.dateRow}>
          <Text style={styles.heading}>
            {t("sca", "relDate")}
            <Text style={{ color: tw.rose600 }}> *</Text>
          </Text>
          <View accessibilityLabel={t("sca", "relMonthOnly")} style={styles.toggle}>
            {[false, true].map((month) => (
              <Pressable
                key={String(month)}
                accessibilityRole="button"
                accessibilityState={{ selected: monthOnly === month }}
                aria-pressed={monthOnly === month}
                onPress={() => toggleMonthOnly(month)}
                hitSlop={8}
                style={[styles.toggleItem, monthOnly === month && styles.toggleOn]}
              >
                <Text style={[styles.toggleText, monthOnly === month && styles.toggleTextOn]}>{t("sca", month ? "relMonthKind" : "relDay")}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <ScaTextInput accessibilityLabel={t("sca", "relDate")} value={date} onChangeText={setDate} placeholder={monthOnly ? "10/2026" : t("sca", "historyDatePh")} maxLength={10} />
      </View>
      <View>
        <Text style={styles.heading}>{t("sca", "relNote")}</Text>
        <ScaTextInput accessibilityLabel={t("sca", "relNote")} value={note} onChangeText={setNote} placeholder={t("sca", "relNotePh")} minRows={2} maxLength={RELATION_NOTE_MAX} />
      </View>
      <View style={styles.status}>
        {group(t("sca", "relRelation"), RELATION_STATES, relation, "relS_", setRelation)}
        {group(t("sca", "relCoop"), COOP_STATES, coop, "relC_", setCoop)}
        {group(t("sca", "relTrend"), RELATION_TRENDS, trend, "relT_", setTrend)}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <ScaButton kind="ghost" label={t("sca", "cancel")} onPress={onClose} />
        <ScaButton Icon={Plus} label={t("sca", "relAdd")} busy={saving} onPress={submit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  heading: { marginBottom: 6, fontFamily: font.semibold, fontSize: 13, color: tw.slate700 },
  dateRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  toggle: { flexDirection: "row", marginBottom: 6, borderRadius: radius.lg, backgroundColor: tw.slate100, padding: 2 },
  toggleItem: { minHeight: 28, justifyContent: "center", borderRadius: radius.sm, paddingHorizontal: 10 },
  toggleOn: { backgroundColor: tw.white },
  toggleText: { fontFamily: font.medium, fontSize: 12, color: tw.slate500 },
  toggleTextOn: { color: tw.slate900 },
  status: { gap: 14, borderRadius: radius.x2, backgroundColor: tw.slate50, padding: 12 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
