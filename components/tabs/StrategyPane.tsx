import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Calendar, Check, ClipboardList, Plus, Sparkles, Target, Trash2 } from "lucide-react-native";
import { saveDossier, writeFields } from "../../lib/api";
import { fieldLabel, t } from "../../lib/strings";
import { fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";
import {
  SCA_RELATION_GOALS,
  newActionId,
  readStrategyPlan,
  suggestActionsFromFields,
  writeStrategyPlan,
  type ScaActionKind,
  type ScaActionStatus,
  type ScaRelationGoal,
  type ScaRelationStatus,
  type ScaStrategyPlan,
} from "../../lib/sca/core/strategyPlan";
import { TabTitle } from "./FieldBlock";

const GOALS = SCA_RELATION_GOALS.filter((g) => g !== "other");

const GOAL_LABEL: Record<ScaRelationGoal, string> = {
  acquaint: "Làm quen",
  maintain: "Duy trì",
  business: "Kinh doanh",
  partner: "Đối tác",
  learn: "Học hỏi",
  other: "Khác",
};

const STATUS_LABEL: Record<ScaRelationStatus, string> = {
  new: "Mới biết",
  met: "Đã gặp",
  cooperating: "Đang hợp tác",
  close: "Thân thiết",
};

const ACTION_STATUS_LABEL: Record<ScaActionStatus, string> = {
  todo: "Chưa làm",
  doing: "Đang làm",
  done: "Xong",
};

function cycleStatus(status: ScaActionStatus): ScaActionStatus {
  if (status === "todo") return "doing";
  if (status === "doing") return "done";
  return "todo";
}

export function StrategyPane({ dossier }: { dossier: ScaDossier }) {
  const client = useQueryClient();
  const strategyRaw = fieldValue(dossier, "strategy");
  const remote = useMemo(() => readStrategyPlan(strategyRaw), [strategyRaw]);
  const [local, setLocal] = useState<ScaStrategyPlan | null>(null);
  const [customLocal, setCustomLocal] = useState<string | null>(null);
  const [draftAction, setDraftAction] = useState("");
  const plan = local ?? remote;
  const customGoal = customLocal ?? plan.customGoal;
  const dirty = local != null || customLocal != null;

  const suggestions = useMemo(() => {
    return suggestActionsFromFields([
      { key: "opportunity", value: fieldValue(dossier, "opportunity") },
      { key: "trust_building", value: fieldValue(dossier, "trust_building") },
      { key: "counsel", value: fieldValue(dossier, "counsel") },
    ]).filter((title) => !plan.actions.some((a) => a.title.toLowerCase() === title.toLowerCase()));
  }, [dossier, plan.actions]);

  const save = useMutation({
    mutationFn: async (next: ScaStrategyPlan) => {
      const json = writeStrategyPlan({ ...next, customGoal: customGoal.trim() });
      const merged = writeFields(dossier.fields, [
        { key: "strategy", value: json, kind: "hypothesis", excerpt: "strategy_plan" },
      ]);
      return saveDossier({
        id: dossier.id,
        sourceText: dossier.sourceText,
        fields: merged,
        stage: dossier.stage ?? "smart",
      });
    },
    onSuccess: () => {
      setLocal(null);
      setCustomLocal(null);
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
      void client.invalidateQueries({ queryKey: ["sca-dossier", dossier.id] });
    },
    onError: (err) => Alert.alert(t.loadError, err instanceof Error ? err.message : t.loadError),
  });

  function patch(next: ScaStrategyPlan) {
    setLocal(next);
  }

  function toggleGoal(goal: ScaRelationGoal) {
    const goals = plan.goals.includes(goal) ? plan.goals.filter((g) => g !== goal) : [...plan.goals, goal];
    patch({ ...plan, goals });
  }

  function addAction(title: string, kind: ScaActionKind = "task") {
    const trimmed = title.trim();
    if (!trimmed) return;
    patch({
      ...plan,
      actions: [
        ...plan.actions,
        { id: newActionId(), title: trimmed.slice(0, 200), kind, date: "", status: "todo" },
      ],
    });
    setDraftAction("");
  }

  function setAction(id: string, update: Partial<(typeof plan.actions)[0]>) {
    patch({
      ...plan,
      actions: plan.actions.map((item) => (item.id === id ? { ...item, ...update } : item)),
    });
  }

  const legacy = {
    trust: fieldValue(dossier, "trust_building"),
    opportunity: fieldValue(dossier, "opportunity"),
    counsel: fieldValue(dossier, "counsel"),
  };

  return (
    <ScrollView contentContainerStyle={styles.body} style={styles.root} keyboardShouldPersistTaps="handled">
      <TabTitle>{t.tab_strategy}</TabTitle>
      <Text style={styles.lead}>Định hướng + kế hoạch hành động — giống CRM Strategy board.</Text>

      {/* 1. Direction */}
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Target size={18} color={color.blue} />
          <Text style={styles.cardTitle}>1. Định hướng quan hệ</Text>
        </View>

        <Text style={styles.rowLabel}>Mục tiêu</Text>
        <View style={styles.chipWrap}>
          {GOALS.map((goal) => {
            const on = plan.goals.includes(goal);
            return (
              <Pressable key={goal} onPress={() => toggleGoal(goal)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{GOAL_LABEL[goal]}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => toggleGoal("other")}
            style={[styles.chip, plan.goals.includes("other") && styles.chipOn]}
          >
            <Text style={[styles.chipText, plan.goals.includes("other") && styles.chipTextOn]}>Khác</Text>
          </Pressable>
        </View>

        <Text style={styles.rowLabel}>Ghi chú mục tiêu</Text>
        <TextInput
          value={customGoal}
          onChangeText={(v) => setCustomLocal(v)}
          placeholder="Mô tả mục tiêu cụ thể…"
          placeholderTextColor={color.faint}
          style={styles.input}
          multiline
        />

        <Text style={styles.rowLabel}>Hiện trạng</Text>
        <View style={styles.chipWrap}>
          {(Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[]).map((id) => {
            const on = plan.status === id;
            return (
              <Pressable
                key={id}
                onPress={() => patch({ ...plan, status: on ? "" : id })}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{STATUS_LABEL[id]}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 2. Actions */}
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <ClipboardList size={18} color={color.blue} />
          <Text style={styles.cardTitle}>2. Kế hoạch hành động</Text>
          {plan.actions.length ? <Text style={styles.count}>({plan.actions.length})</Text> : null}
        </View>

        <View style={styles.addRow}>
          <TextInput
            value={draftAction}
            onChangeText={setDraftAction}
            placeholder="Thêm bước…"
            placeholderTextColor={color.faint}
            style={[styles.input, { flex: 1, minHeight: 44 }]}
            onSubmitEditing={() => addAction(draftAction)}
          />
          <Pressable style={styles.addBtn} onPress={() => addAction(draftAction, "task")}>
            <Plus size={18} color={color.white} />
          </Pressable>
          <Pressable style={styles.addBtnGhost} onPress={() => addAction(draftAction || "Buổi gặp", "event")}>
            <Calendar size={18} color={color.blue} />
          </Pressable>
        </View>

        {plan.actions.length === 0 ? (
          <Text style={styles.empty}>Chưa có bước. Thêm task hoặc lấy gợi ý từ AI bên dưới.</Text>
        ) : (
          plan.actions.map((item) => (
            <View key={item.id} style={styles.action}>
              <Pressable
                style={[styles.check, item.status === "done" && styles.checkDone]}
                onPress={() => setAction(item.id, { status: cycleStatus(item.status) })}
              >
                {item.status === "done" ? <Check size={14} color={color.white} /> : null}
              </Pressable>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.actionTitle, item.status === "done" && styles.actionDone]}>{item.title}</Text>
                <View style={styles.metaRow}>
                  <Text style={styles.meta}>{item.kind === "event" ? "Sự kiện" : "Việc"}</Text>
                  <Pressable onPress={() => setAction(item.id, { status: cycleStatus(item.status) })}>
                    <Text style={[styles.statusBadge, statusBadgeStyle(item.status)]}>
                      {ACTION_STATUS_LABEL[item.status]}
                    </Text>
                  </Pressable>
                </View>
              </View>
              <Pressable
                onPress={() => patch({ ...plan, actions: plan.actions.filter((a) => a.id !== item.id) })}
                hitSlop={8}
              >
                <Trash2 size={16} color={color.danger} />
              </Pressable>
            </View>
          ))
        )}

        {suggestions.length ? (
          <View style={styles.suggestBox}>
            <View style={styles.cardHead}>
              <Sparkles size={14} color={color.violet} />
              <Text style={styles.suggestTitle}>Gợi ý từ hồ sơ</Text>
            </View>
            {suggestions.map((title) => (
              <Pressable key={title} style={styles.suggestRow} onPress={() => addAction(title)}>
                <Plus size={14} color={color.leafText} />
                <Text style={styles.suggestText}>{title}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      {/* Legacy fields still visible */}
      {(legacy.trust || legacy.opportunity || legacy.counsel) && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ghi chú cũ</Text>
          {(["trust_building", "opportunity", "counsel"] as const).map((key) => {
            const v = fieldValue(dossier, key);
            if (!v) return null;
            return (
              <View key={key} style={{ gap: 4 }}>
                <Text style={styles.rowLabel}>{fieldLabel(key)}</Text>
                <Text style={styles.legacy}>{v}</Text>
              </View>
            );
          })}
        </View>
      )}

      <Pressable
        style={[styles.saveBtn, (!dirty || save.isPending) && styles.saveOff]}
        disabled={!dirty || save.isPending}
        onPress={() => save.mutate({ ...plan, customGoal: customGoal.trim() })}
      >
        {save.isPending ? (
          <ActivityIndicator color={color.white} />
        ) : (
          <Text style={styles.saveText}>{dirty ? "Lưu chiến lược" : "Đã lưu"}</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

function statusBadgeStyle(status: ScaActionStatus) {
  if (status === "done") return { backgroundColor: "#d1fae5", color: "#065f46" };
  if (status === "doing") return { backgroundColor: "#e0f2fe", color: "#075985" };
  return { backgroundColor: color.slate100, color: color.slate700 };
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.pane },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 12 },
  lead: { fontSize: 14, lineHeight: 20, color: color.muted },
  card: {
    borderRadius: 20,
    backgroundColor: color.white,
    padding: 16,
    gap: 12,
    shadowColor: "#0f172a",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { fontSize: 17, fontWeight: "800", color: color.text, flexShrink: 1 },
  count: { fontSize: 15, color: color.faint },
  rowLabel: { fontSize: 13, fontWeight: "700", color: color.slate700 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.slate50,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipOn: { borderColor: color.blue, backgroundColor: color.blue50 },
  chipText: { fontSize: 13, fontWeight: "700", color: color.slate700 },
  chipTextOn: { color: color.blue700 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.slate50,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: color.text,
    minHeight: 44,
  },
  addRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: color.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtnGhost: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: { fontSize: 14, color: color.muted, lineHeight: 20 },
  action: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.slate100,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: color.slate200,
    marginTop: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  checkDone: { backgroundColor: color.emerald, borderColor: color.emerald },
  actionTitle: { fontSize: 15, fontWeight: "600", color: color.text, lineHeight: 21 },
  actionDone: { textDecorationLine: "line-through", color: color.muted },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  meta: { fontSize: 12, color: color.faint, fontWeight: "600" },
  statusBadge: { fontSize: 11, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: "hidden" },
  suggestBox: {
    marginTop: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#ddd6fe",
    backgroundColor: "#f5f3ff",
    padding: 12,
    gap: 8,
  },
  suggestTitle: { fontSize: 13, fontWeight: "800", color: color.violet },
  suggestRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  suggestText: { flex: 1, fontSize: 13, color: color.text, lineHeight: 18 },
  legacy: { fontSize: 14, color: color.muted, lineHeight: 20 },
  saveBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  saveOff: { backgroundColor: color.slate200 },
  saveText: { color: color.white, fontWeight: "800", fontSize: 15 },
});
