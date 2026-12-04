import { Calendar, Check, FileText, MoreHorizontal, Trash2, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ScaActionStatus, ScaStrategyAction } from "@/lib/sca/core/strategyPlan";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaSheet } from "../ScaSheet";
import { ScaTextInput } from "../ScaTextInput";
import { ViDateField } from "./ViDateField";

const BADGE: Record<ScaActionStatus, { background: string; ink: string; key: string }> = {
  todo: { background: tw.slate200, ink: tw.slate700, key: "strategyActionTodo" },
  doing: { background: tw.sky100, ink: tw.sky800, key: "strategyActionDoing" },
  done: { background: tw.emerald100, ink: tw.emerald800, key: "strategyActionDone" },
};

function cycleStatus(status: ScaActionStatus): ScaActionStatus {
  if (status === "todo") return "doing";
  if (status === "doing") return "done";
  return "todo";
}

/** One step. A narrow board shows only the name and date; kind and status are one tap away in the menu. */
export function ActionRow({
  item,
  slim,
  saving,
  onChange,
  onRemove,
}: {
  item: ScaStrategyAction;
  slim: boolean;
  saving?: boolean;
  onChange: (update: Partial<ScaStrategyAction>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const done = item.status === "done";
  const [menu, setMenu] = useState(false);
  /** null while not editing the name. */
  const [title, setTitle] = useState<string | null>(null);
  const badge = BADGE[item.status];
  const KindIcon = item.kind === "event" ? Calendar : FileText;
  const kindLabel = t("sca", item.kind === "event" ? "strategyKindEvent" : "strategyKindTask");

  function commitTitle() {
    const next = (title ?? "").replace(/\n/g, " ").trim();
    setTitle(null);
    if (next && next !== item.title) onChange({ title: next });
  }

  const choice = (Icon: LucideIcon, label: string, run: () => void, color: string = tw.slate700) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        setMenu(false);
        run();
      }}
      style={styles.choice}
    >
      <Icon size={18} color={color} />
      <Text style={[styles.choiceText, { color }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={t("sca", "strategyActionDone")} accessibilityState={{ checked: done }} aria-checked={done} disabled={saving} onPress={() => onChange({ status: done ? "todo" : "done" })} style={styles.tickHit}>
        <View style={[styles.tick, done && styles.tickOn]}>{done ? <Check size={14} color={tw.white} strokeWidth={3} /> : null}</View>
      </Pressable>
      <View style={styles.main}>
        {title === null ? (
          <Pressable accessibilityRole="button" onPress={() => setTitle(item.title)} style={styles.titleHit}>
            <Text style={[styles.title, done && styles.titleDone]}>{item.title}</Text>
          </Pressable>
        ) : (
          <ScaTextInput autoFocus value={title} onChangeText={setTitle} onBlur={commitTitle} onSubmitEditing={commitTitle} submitBehavior="blurAndSubmit" minRows={1} maxLength={200} accessibilityLabel={kindLabel} />
        )}
        <View style={styles.meta}>
          <ViDateField value={item.date} disabled={saving} onChange={(date) => onChange({ date })} />
          {slim ? null : (
            <>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => onChange({ kind: item.kind === "task" ? "event" : "task" })} style={styles.kind}>
                <KindIcon size={16} color={tw.slate500} />
                <Text style={styles.kindText}>{kindLabel}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => onChange({ status: cycleStatus(item.status) })} style={[styles.badge, { backgroundColor: badge.background }]}>
                {done ? <Check size={14} color={badge.ink} /> : <View style={[styles.dot, { backgroundColor: badge.ink }]} />}
                <Text style={[styles.badgeText, { color: badge.ink }]}>{t("sca", badge.key)}</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "edit")} onPress={() => setMenu(true)} style={styles.more}>
        <MoreHorizontal size={18} color={tw.slate500} />
      </Pressable>
      <ScaSheet open={menu} onClose={() => setMenu(false)} title={item.title} closeOnOutside>
        {choice(item.kind === "task" ? Calendar : FileText, t("sca", item.kind === "task" ? "strategyKindEvent" : "strategyKindTask"), () => onChange({ kind: item.kind === "task" ? "event" : "task" }))}
        {/* Shows the standing now; a tap moves it on, as on the web. */}
        {choice(Check, t("sca", badge.key), () => onChange({ status: cycleStatus(item.status) }))}
        {choice(Trash2, t("sca", "delete"), onRemove, tw.rose600)}
      </ScaSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 6, paddingVertical: 10 },
  tickHit: { height: 40, width: 32, alignItems: "center", justifyContent: "center" },
  tick: { height: 20, width: 20, borderRadius: 4, borderWidth: 1, borderColor: tw.slate300, backgroundColor: tw.white, alignItems: "center", justifyContent: "center" },
  tickOn: { borderColor: tw.blue600, backgroundColor: tw.blue600 },
  main: { flex: 1, minWidth: 0, gap: 6 },
  titleHit: { minHeight: 40, justifyContent: "center" },
  title: { fontFamily: font.medium, fontSize: 15, lineHeight: 21, color: tw.slate800 },
  titleDone: { color: tw.slate400, textDecorationLine: "line-through" },
  meta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  kind: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36 },
  kindText: { fontFamily: font.medium, fontSize: 14, color: tw.slate700 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32, borderRadius: radius.full, paddingHorizontal: 10 },
  badgeText: { fontFamily: font.semibold, fontSize: 12 },
  dot: { height: 6, width: 6, borderRadius: radius.full },
  more: { height: 40, width: 36, alignItems: "center", justifyContent: "center", borderRadius: radius.lg },
  choice: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 },
  choiceText: { fontFamily: font.medium, fontSize: 15 },
});
