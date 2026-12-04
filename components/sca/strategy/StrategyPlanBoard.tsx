import { Check, ChevronDown, ChevronUp, ClipboardList, Plus, Sparkles, Target } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { nextOccasionDate, parseLooseViDate } from "@/lib/sca/core/historyKind";
import {
  applyStrategySuggestion,
  newActionId,
  readStrategyPlan,
  SCA_RELATION_GOALS,
  strategySuggestionReady,
  suggestActionsFromAnalysis,
  writeStrategyPlan,
  type ScaActionKind,
  type ScaRelationGoal,
  type ScaStrategyAction,
  type ScaStrategyPlan,
} from "@/lib/sca/core/strategyPlan";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaStrategySuggestion } from "@/lib/sca/types";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";
import { ScaTextInput } from "../ScaTextInput";
import { ActionRow } from "./ActionRow";
import { DirectionRow, StrategyAiPanel, StrategyGoalNote, StrategyStanding } from "./StrategyDirection";

const GOALS = SCA_RELATION_GOALS.filter((goal) => goal !== "other");

/** Two cards: "1. Định hướng quan hệ" (goals, standing) and "2. Kế hoạch hành động" (steps). */
export function StrategyPlanBoard({
  value,
  saving,
  suggestionFields,
  aiPlan,
  onOpenTimeline,
  onChange,
}: {
  value: string;
  saving?: boolean;
  suggestionFields: { key: string; value: string }[];
  aiPlan?: ScaStrategySuggestion | null;
  /** "Xem lịch sử quan hệ": open Xu hướng quan hệ, where the standing comes from. */
  onOpenTimeline?: () => void;
  onChange: (next: string) => void;
}) {
  const { t } = useTranslation();
  const [onLayout, width] = useContainerWidth();
  // Below 720px goals fold into a select row; wide screens list every option.
  const compact = width < 720;
  const sideBySide = width >= 1000;
  const [editGoals, setEditGoals] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiNoticeAt, setAiNoticeAt] = useState(0);
  /** A new key remounts the form each opening. */
  const [adding, setAdding] = useState({ open: false, key: 0 });
  const plan = readStrategyPlan(value);
  const suggestions = suggestActionsFromAnalysis(plan, suggestionFields, aiPlan);
  const timeline = suggestionFields.find((field) => field.key === "psych_shift")?.value ?? "";
  const history = suggestionFields.filter((field) => field.key === "interaction").map((field) => field.value);
  const aiDirection =
    strategySuggestionReady(aiPlan) && aiPlan && aiPlan.goals.some((goal) => !plan.goals.includes(goal))
      ? aiPlan.goals.map((goal) => t("sca", `strategyGoal_${goal}`)).join(" · ")
      : "";
  const hasAi = suggestions.length > 0 || Boolean(aiDirection);
  const chosen = [...GOALS.filter((goal) => plan.goals.includes(goal)), ...(plan.goals.includes("other") ? (["other"] as const) : [])];

  useEffect(() => {
    if (!aiNoticeAt) return;
    const timer = setTimeout(() => setAiNoticeAt(0), 4000);
    return () => clearTimeout(timer);
  }, [aiNoticeAt]);

  function patch(next: ScaStrategyPlan) {
    onChange(writeStrategyPlan(next));
  }

  function toggleGoal(goal: ScaRelationGoal) {
    const goals = plan.goals.includes(goal) ? plan.goals.filter((item) => item !== goal) : [...plan.goals, goal];
    patch({ ...plan, goals });
  }

  function withAction(base: ScaStrategyPlan, title: string, kind: ScaActionKind = "task", date = ""): ScaStrategyPlan {
    const trimmed = title.trim();
    if (!trimmed) return base;
    const birth = suggestionFields.find((field) => field.key === "birth_date")?.value ?? "";
    return {
      ...base,
      actions: [...base.actions, { id: newActionId(), title: trimmed, kind, date: nextOccasionDate(trimmed, date.trim() || parseLooseViDate(trimmed), new Date(), birth), status: "todo" }],
    };
  }

  const setAction = (id: string, update: Partial<ScaStrategyAction>) => patch({ ...plan, actions: plan.actions.map((item) => (item.id === id ? { ...item, ...update } : item)) });

  const goalChips = (
    <View style={styles.options}>
      {[...GOALS, "other" as const].map((goal) => {
        const on = plan.goals.includes(goal);
        return (
          <Pressable
            key={goal}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled: saving }}
            aria-checked={on}
            disabled={saving}
            onPress={() => toggleGoal(goal)}
            style={[styles.option, compact && styles.optionFill, on && styles.optionOn]}
          >
            {/* "Khác" is a goal like the others; what it means is written in "Ghi chú mục tiêu". */}
            {goal === "other" ? <Plus size={14} color={on ? tw.blue800 : tw.slate600} /> : <View style={[styles.box, on && styles.boxOn]}>{on ? <Check size={10} color={tw.white} strokeWidth={3.5} /> : null}</View>}
            <Text style={[styles.optionText, on && styles.optionTextOn]}>{t("sca", `strategyGoal_${goal}`)}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View onLayout={onLayout} accessibilityState={{ busy: saving }} style={styles.board}>
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Target size={20} color={tw.blue700} />
          <Text accessibilityRole="header" style={styles.heading}>
            1. {t("sca", "strategyDirection")}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("sca", "strategyAiSuggest")}
            accessibilityState={{ expanded: aiOpen }}
            aria-expanded={aiOpen}
            hitSlop={6}
            onPress={() => {
              if (!hasAi) {
                setAiOpen(false);
                setAiNoticeAt(Date.now());
                return;
              }
              setAiNoticeAt(0);
              setAiOpen((open) => !open);
            }}
            style={[styles.aiButton, aiOpen && styles.aiButtonOn]}
          >
            <Sparkles size={16} color={tw.indigo700} />
          </Pressable>
        </View>
        {aiNoticeAt ? (
          <Text accessibilityRole="alert" style={styles.notice}>
            {t("sca", "strategyAiEmpty")}
          </Text>
        ) : null}
        <View style={[styles.direction, aiOpen && sideBySide && styles.directionSide]}>
          <View style={aiOpen && sideBySide ? styles.fill : null}>
            {compact ? (
              <View style={styles.pick}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: editGoals }} aria-expanded={editGoals} onPress={() => setEditGoals((open) => !open)} style={styles.pickRow}>
                  <Text style={styles.pickLabel}>{t("sca", "strategyGoal")}</Text>
                  <Text numberOfLines={1} style={[styles.pickValue, !chosen.length && styles.pickEmpty]}>
                    {editGoals ? "" : chosen.map((goal) => t("sca", `strategyGoal_${goal}`)).join(" · ") || t("sca", "strategyGoalPick")}
                  </Text>
                  {editGoals ? <ChevronUp size={16} color={tw.slate400} /> : <ChevronDown size={16} color={tw.slate400} />}
                </Pressable>
                {editGoals ? goalChips : null}
              </View>
            ) : (
              <DirectionRow label={t("sca", "strategyGoal")} compact={false}>
                {goalChips}
              </DirectionRow>
            )}
            <View style={styles.rule}>
              <StrategyGoalNote value={plan.customGoal} compact={compact} onSave={(customGoal) => patch({ ...plan, customGoal })} />
            </View>
            <View style={styles.rule}>
              <StrategyStanding timeline={timeline} history={history} legacy={plan.status} compact={compact} onOpenTimeline={onOpenTimeline} />
            </View>
          </View>
          {aiOpen ? (
            <View style={sideBySide ? styles.aiSide : null}>
              <StrategyAiPanel
                suggestions={suggestions}
                direction={aiDirection}
                saving={saving}
                onApplyDirection={aiPlan ? () => patch(applyStrategySuggestion(plan, aiPlan, suggestionFields)) : undefined}
                onAdd={(items) => patch(items.reduce((next, item) => withAction(next, item.title, item.kind, item.date), plan))}
              />
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.actionsHead}>
          <View style={styles.cardHead}>
            <ClipboardList size={20} color={tw.blue700} />
            <Text accessibilityRole="header" style={styles.heading}>
              2. {t("sca", "strategyActions")}
            </Text>
            {plan.actions.length > 0 ? <Text style={styles.count}>({plan.actions.length})</Text> : null}
          </View>
          {/* The web also books a calendar meeting here; that waits for the meeting screen (T6.16). */}
          <ScaButton Icon={Plus} label={t("sca", "strategyAddTask")} disabled={saving} onPress={() => setAdding((current) => ({ open: true, key: current.key + 1 }))} />
        </View>
        {plan.actions.length === 0 ? (
          <Text style={styles.empty}>{t("sca", "strategyActionsEmptyNoEvent")}</Text>
        ) : (
          <View style={styles.list}>
            {plan.actions.map((item) => (
              <View key={item.id} style={styles.rule}>
                <ActionRow item={item} slim={compact} saving={saving} onChange={(update) => setAction(item.id, update)} onRemove={() => patch({ ...plan, actions: plan.actions.filter((row) => row.id !== item.id) })} />
              </View>
            ))}
          </View>
        )}
        <Text style={styles.hint}>{t("sca", "strategyActionsHint")}</Text>
      </View>

      <ScaSheet open={adding.open} onClose={() => setAdding((current) => ({ ...current, open: false }))} title={t("sca", "strategyAddTask")}>
        <AddTaskForm
          key={adding.key}
          onCancel={() => setAdding((current) => ({ ...current, open: false }))}
          onAdd={(title, date) => {
            patch(withAction(plan, title, "task", date));
            setAdding((current) => ({ ...current, open: false }));
          }}
        />
      </ScaSheet>
    </View>
  );
}

/** The web opens the CRM task form here; this app keeps tasks in the plan itself: a name and an optional date. */
function AddTaskForm({ onAdd, onCancel }: { onAdd: (title: string, date: string) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const day = parseLooseViDate(date);
    if (date.trim() && !day) {
      setError(t("sca", "relNeedDate"));
      return;
    }
    onAdd(title, day);
  }

  return (
    <View style={styles.form}>
      <ScaTextInput autoFocus value={title} onChangeText={setTitle} minRows={2} maxLength={200} placeholder={t("sca", "strategyAddPh")} accessibilityLabel={t("sca", "strategyColStep")} />
      <ScaTextInput value={date} onChangeText={setDate} maxLength={10} placeholder={t("sca", "historyDatePh")} accessibilityLabel={t("sca", "strategyColDue")} />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <View style={styles.formActions}>
        <ScaButton kind="ghost" label={t("sca", "cancel")} onPress={onCancel} />
        <ScaButton Icon={Plus} label={t("sca", "strategyAdd")} disabled={!title.trim()} onPress={submit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  board: { gap: 12, width: "100%", maxWidth: 1152, alignSelf: "center" },
  fill: { flex: 1, minWidth: 0 },
  card: { borderRadius: radius.x3, backgroundColor: tw.white, padding: 14 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  heading: { flexShrink: 1, fontFamily: font.bold, fontSize: 17, color: tw.slate900 },
  count: { fontFamily: font.regular, fontSize: 15, color: tw.slate400 },
  aiButton: { height: 36, width: 36, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.indigo200, backgroundColor: tw.white, alignItems: "center", justifyContent: "center" },
  aiButtonOn: { backgroundColor: tw.indigo50 },
  notice: { marginTop: 8, alignSelf: "flex-start", borderRadius: radius.xl, backgroundColor: tw.slate900, paddingHorizontal: 14, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.white, overflow: "hidden" },
  direction: { marginTop: 6, gap: 12 },
  directionSide: { flexDirection: "row", alignItems: "flex-start" },
  aiSide: { width: 360 },
  rule: { borderTopWidth: 1, borderTopColor: tw.slate100 },
  pick: { paddingVertical: 2 },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  pickLabel: { width: 90, fontFamily: font.semibold, fontSize: 15, color: tw.slate700 },
  pickValue: { flex: 1, minWidth: 0, fontFamily: font.regular, fontSize: 14, color: tw.slate800 },
  pickEmpty: { color: tw.slate400 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingBottom: 6 },
  option: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, borderRadius: radius.full, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 12 },
  optionFill: { flexBasis: "47%", flexGrow: 1, borderRadius: radius.xl },
  optionOn: { borderColor: tw.blue200, backgroundColor: tw.blue50 },
  optionText: { flexShrink: 1, fontFamily: font.regular, fontSize: 14, color: tw.slate600 },
  optionTextOn: { fontFamily: font.semibold, color: tw.blue800 },
  box: { height: 14, width: 14, borderRadius: 3, borderWidth: 1, borderColor: tw.slate300, backgroundColor: tw.white, alignItems: "center", justifyContent: "center" },
  boxOn: { borderColor: tw.blue600, backgroundColor: tw.blue600 },
  actionsHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 },
  empty: { marginTop: 12, fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: tw.slate500 },
  list: { marginTop: 8 },
  hint: { marginTop: 12, fontFamily: font.regular, fontSize: 12, lineHeight: 18, color: tw.slate500 },
  form: { gap: 10 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
  formActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
