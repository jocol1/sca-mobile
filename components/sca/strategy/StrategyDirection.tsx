import { ArrowRight, Check, Flag, Handshake, HelpCircle, History, Plus, RotateCcw, TrendingDown, TrendingUp, User, type LucideIcon } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { milestoneDateParts, readRelationTimeline, sortRelationTimeline, trendItemsFromContacts, type RelationTrend } from "@/lib/sca/core/relationTimeline";
import type { ScaActionSuggestion } from "@/lib/sca/core/strategyPlan";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaTextInput } from "../ScaTextInput";

const TREND_ICON: Record<RelationTrend, LucideIcon> = { start: Flag, up: TrendingUp, steady: ArrowRight, down: TrendingDown, recover: RotateCcw, unknown: HelpCircle };
const NEUTRAL = { background: tw.slate100, ink: tw.slate700 };
const TREND_TONE: Record<RelationTrend, { background: string; ink: string }> = {
  start: NEUTRAL,
  up: { background: tw.emerald50, ink: tw.emerald800 },
  steady: NEUTRAL,
  down: { background: tw.rose50, ink: tw.rose700 },
  recover: { background: tw.emerald50, ink: tw.emerald800 },
  unknown: NEUTRAL,
};

/** A label column beside its content on a wide board; stacked on a narrow one. */
export function DirectionRow({ label, compact, children }: { label: string; compact: boolean; children: ReactNode }) {
  return (
    <View style={[styles.row, !compact && styles.rowWide]}>
      <Text style={[styles.label, !compact && styles.labelWide]}>{label}</Text>
      <View style={compact ? null : styles.fill}>{children}</View>
    </View>
  );
}

function Chip({ Icon, label, background = tw.slate100, ink = tw.slate800 }: { Icon?: LucideIcon; label: string; background?: string; ink?: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: background }]}>
      {Icon ? <Icon size={16} color={ink} /> : null}
      <Text style={[styles.chipText, { color: ink }]}>{label}</Text>
    </View>
  );
}

/**
 * "Hiện trạng": read from the newest milestone of "Xu hướng quan hệ", never typed twice.
 * `legacy` is the standing picked on this tab before the two were joined, shown only while there is no milestone.
 */
export function StrategyStanding({
  timeline,
  history = [],
  legacy,
  compact,
  onOpenTimeline,
}: {
  timeline: string;
  history?: string[];
  legacy: string;
  compact: boolean;
  onOpenTimeline?: () => void;
}) {
  const { t } = useTranslation();
  const latest = sortRelationTimeline(trendItemsFromContacts(history, readRelationTimeline(timeline).items).filter((item) => item.date))[0];
  const date = latest ? milestoneDateParts(latest.date) : null;
  const link = (label: string) => (
    <Pressable accessibilityRole="button" onPress={onOpenTimeline} hitSlop={8}>
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );

  return (
    <DirectionRow label={t("sca", "strategyStatus")} compact={compact}>
      {latest ? (
        <>
          <View style={styles.chips}>
            {latest.relation ? <Chip Icon={User} label={t("sca", `relS_${latest.relation}`)} /> : null}
            {latest.coop ? <Chip Icon={Handshake} label={t("sca", `relC_${latest.coop}`)} /> : null}
            {latest.trend ? <Chip Icon={TREND_ICON[latest.trend]} label={t("sca", "strategyTrendIs").replace("{trend}", t("sca", `relT_${latest.trend}`))} {...TREND_TONE[latest.trend]} /> : null}
          </View>
          <View style={styles.asOf}>
            <History size={14} color={tw.slate500} />
            <Text style={styles.muted}>{t("sca", "strategyStandingAt").replace("{date}", date?.label ?? "")}</Text>
            {onOpenTimeline ? (
              <>
                <Text style={styles.muted}>·</Text>
                {link(t("sca", "strategyOpenTimeline"))}
              </>
            ) : null}
          </View>
        </>
      ) : (
        <View style={styles.none}>
          {legacy ? <Chip label={t("sca", `strategyStatus_${legacy}`)} /> : null}
          <Text style={styles.muted}>{t("sca", "strategyStandingNone")}</Text>
          {onOpenTimeline ? link(t("sca", "strategyAddMilestone")) : null}
        </View>
      )}
    </DirectionRow>
  );
}

/** "Ghi chú mục tiêu": the free-text side of the goals, shown as text and edited on demand; saved on leaving the box. */
export function StrategyGoalNote({ value, compact, onSave }: { value: string; compact: boolean; onSave: (next: string) => void }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  // Switching section unmounts the box without a blur: save what was typed then too.
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    pending.current = editing && draft.trim() !== value.trim() ? () => onSave(draft.trim()) : null;
  });
  useEffect(() => () => pending.current?.(), []);

  function close() {
    setEditing(false);
    if (draft.trim() !== value.trim()) onSave(draft.trim());
  }
  function open(text: string) {
    setDraft(text);
    setEditing(true);
  }

  return (
    <DirectionRow label={t("sca", "strategyGoalNote")} compact={compact}>
      {editing ? (
        <ScaTextInput autoFocus value={draft} onChangeText={setDraft} onBlur={close} minRows={2} maxLength={200} placeholder={t("sca", "strategyGoalOtherPh")} accessibilityLabel={t("sca", "strategyGoalNote")} />
      ) : value.trim() ? (
        <Pressable accessibilityRole="button" onPress={() => open(value)} style={styles.note}>
          <Text style={styles.noteText}>{value}</Text>
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => open("")} style={styles.addNote}>
          <Plus size={16} color={tw.blue700} />
          <Text style={styles.link}>{t("sca", "strategyGoalNoteAdd")}</Text>
        </Pressable>
      )}
    </DirectionRow>
  );
}

/**
 * "AI gợi ý kế hoạch": suggested steps to tick, then "Đưa vào kế hoạch" adds them to the plan.
 * A suggested direction (goals) can be applied in one tap.
 */
export function StrategyAiPanel({
  suggestions,
  direction,
  saving,
  onApplyDirection,
  onAdd,
}: {
  suggestions: ScaActionSuggestion[];
  /** Suggested goals as words, when the analysis has them. */
  direction: string;
  saving?: boolean;
  onApplyDirection?: () => void;
  onAdd: (items: ScaActionSuggestion[]) => void;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const chosen = suggestions.filter((item) => picked.has(item.title));
  if (!suggestions.length && !direction) return null;
  const off = saving || chosen.length === 0;

  return (
    <View style={styles.ai}>
      {direction && onApplyDirection ? (
        <View style={styles.direction}>
          <Text style={styles.directionText}>{direction}</Text>
          <Pressable accessibilityRole="button" disabled={saving} onPress={onApplyDirection} hitSlop={8} style={saving && styles.off}>
            <Text style={styles.apply}>{t("sca", "strategyAiApply")}</Text>
          </Pressable>
        </View>
      ) : null}
      {suggestions.length > 0 ? (
        <>
          <View style={styles.list}>
            {suggestions.map((item) => {
              const on = picked.has(item.title);
              return (
                <Pressable
                  key={item.title}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  aria-checked={on}
                  onPress={() =>
                    setPicked((current) => {
                      const next = new Set(current);
                      if (!next.delete(item.title)) next.add(item.title);
                      return next;
                    })
                  }
                  style={styles.suggestion}
                >
                  <View style={[styles.box, on && styles.boxOn]}>{on ? <Check size={12} color={tw.white} strokeWidth={3.5} /> : null}</View>
                  <Text style={styles.suggestionText}>{item.title}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: off }}
            disabled={off}
            onPress={() => {
              onAdd(chosen);
              setPicked(new Set());
            }}
            style={[styles.add, off && styles.off]}
          >
            <Plus size={16} color={tw.indigo800} />
            <Text style={styles.addText}>
              {t("sca", "strategyAiAddPicked")}
              {chosen.length > 0 ? ` (${chosen.length})` : ""}
            </Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  row: { paddingVertical: 10, gap: 6 },
  rowWide: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  label: { fontFamily: font.semibold, fontSize: 15, color: tw.slate700 },
  labelWide: { width: 120, paddingTop: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 34, borderRadius: radius.full, paddingHorizontal: 12 },
  chipText: { fontFamily: font.semibold, fontSize: 14 },
  asOf: { marginTop: 6, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  none: { gap: 6 },
  muted: { fontFamily: font.regular, fontSize: 13, lineHeight: 20, color: tw.slate500 },
  link: { fontFamily: font.semibold, fontSize: 14, color: tw.blue700 },
  note: { borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 12, paddingVertical: 10 },
  noteText: { fontFamily: font.body, fontSize: 14, lineHeight: 21, color: tw.slate800 },
  addNote: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36 },
  ai: { gap: 8, borderRadius: radius.x2, borderWidth: 1, borderColor: tw.indigo100, backgroundColor: tw.indigo50, padding: 12 },
  direction: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, borderRadius: radius.xl, backgroundColor: tw.white, paddingHorizontal: 12, paddingVertical: 8 },
  directionText: { flexShrink: 1, fontFamily: font.regular, fontSize: 14, color: tw.slate700 },
  apply: { fontFamily: font.semibold, fontSize: 14, color: tw.indigo700 },
  list: { borderRadius: radius.xl, backgroundColor: tw.white, padding: 4 },
  suggestion: { flexDirection: "row", alignItems: "flex-start", gap: 10, minHeight: 40, paddingHorizontal: 8, paddingVertical: 10 },
  box: { height: 16, width: 16, marginTop: 2, borderRadius: 3, borderWidth: 1, borderColor: tw.slate300, alignItems: "center", justifyContent: "center", backgroundColor: tw.white },
  boxOn: { borderColor: tw.blue600, backgroundColor: tw.blue600 },
  suggestionText: { flex: 1, fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: tw.slate800 },
  add: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.indigo200, backgroundColor: tw.white, paddingHorizontal: 16 },
  addText: { fontFamily: font.semibold, fontSize: 14, color: tw.indigo800 },
  off: { opacity: 0.5 },
});
