import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Check, ChevronDown, type LucideIcon } from "lucide-react-native";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { initialsOf } from "@/lib/sca/core/person";
import type { ScaCardMove } from "@/hooks/sca/useScaAssistant";
import { font, radius, tw } from "@/lib/sca/theme";

/** Rows shown before "Xem thêm"; long answers stay short in the chat. */
const FIRST_ROWS = 5;

export type ScaPeopleRow = {
  key: string;
  name: string;
  detail: string;
  /** Why this person fits (opportunity answers). */
  reason?: string;
  onOpen: () => void;
  /** Optional quick action of the row ("Thêm vào Smart") and its state. */
  action?: { label: string; doneLabel: string; icon: LucideIcon; move?: ScaCardMove; onRun: () => void; onOpenDone?: () => void };
};

/** Web `ScaAssistantPeople` RowAction: an icon button, then a spinner, a check (with "open"), or the error under the row. */
function RowAction({ action }: { action: NonNullable<ScaPeopleRow["action"]> }) {
  const { t } = useTranslation();
  const { move, icon: Icon } = action;
  if (move && "to" in move) {
    return action.onOpenDone ? (
      <Pressable onPress={action.onOpenDone} accessibilityLabel={action.doneLabel} style={styles.doneBtn}>
        <Check size={14} color={tw.emerald700} />
        <Text style={styles.doneText}>{t("sca", "chatOpenSmart")}</Text>
      </Pressable>
    ) : (
      <View style={styles.iconBtn} accessibilityLabel={action.doneLabel}>
        <Check size={16} color={tw.emerald600} />
      </View>
    );
  }
  const busy = Boolean(move && "busy" in move);
  return (
    <Pressable disabled={busy} onPress={action.onRun} accessibilityLabel={action.label} hitSlop={6} style={[styles.iconBtn, busy && styles.dim]}>
      {busy ? <ActivityIndicator size="small" color={tw.slate400} /> : <Icon size={16} color={tw.slate500} />}
    </Pressable>
  );
}

/** One group of people ("Liên hệ SCA", "Nguồn liên hệ") as a single compact list. */
export function ScaPeopleGroup({ title, tone, rows }: { title: string; tone: "sca" | "source"; rows: ScaPeopleRow[] }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  const shown = all ? rows : rows.slice(0, FIRST_ROWS);
  const avatar = tone === "sca" ? { bg: tw.blue50, fg: tw.blue700 } : { bg: tw.emerald50, fg: tw.emerald700 };
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <Text style={styles.groupTitle}>{title.toUpperCase()}</Text>
        <Text style={styles.groupTitle}>{rows.length}</Text>
      </View>
      {shown.map((row, index) => {
        const move = row.action?.move;
        return (
          <View key={row.key} style={index > 0 ? styles.rowDivider : undefined}>
            <View style={[styles.row, row.reason ? styles.rowTop : null]}>
              <Pressable onPress={row.onOpen} style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}>
                <View style={[styles.avatar, { backgroundColor: avatar.bg }]}>
                  <Text style={[styles.avatarText, { color: avatar.fg }]}>{initialsOf(row.name)}</Text>
                </View>
                <View style={styles.rowText}>
                  <Text numberOfLines={1} style={styles.name}>
                    {row.name}
                  </Text>
                  {row.detail ? (
                    <Text numberOfLines={1} style={styles.detail}>
                      {row.detail}
                    </Text>
                  ) : null}
                  {row.reason ? (
                    <Text numberOfLines={3} style={styles.reason}>
                      {row.reason}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
              {row.action ? <RowAction action={row.action} /> : null}
            </View>
            {move && "error" in move ? <Text style={styles.error}>{move.error}</Text> : null}
          </View>
        );
      })}
      {rows.length > FIRST_ROWS ? (
        <Pressable onPress={() => setAll((value) => !value)} style={styles.more}>
          <Text style={styles.moreText}>
            {all ? t("sca", "chatShowLess") : t("sca", "chatShowMore").replace("{n}", String(rows.length - FIRST_ROWS))}
          </Text>
          <ChevronDown size={14} color={tw.blue700} style={all ? { transform: [{ rotate: "180deg" }] } : undefined} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { width: "100%", overflow: "hidden", borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  groupHead: { flexDirection: "row", justifyContent: "space-between", backgroundColor: tw.slate50, paddingHorizontal: 12, paddingVertical: 6 },
  groupTitle: { fontFamily: font.semibold, fontSize: 11, letterSpacing: 0.5, color: tw.slate500, fontVariant: ["tabular-nums"] },
  rowDivider: { borderTopWidth: 1, borderTopColor: tw.slate100 },
  row: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 6, paddingLeft: 8, paddingRight: 6 },
  rowTop: { alignItems: "flex-start" },
  rowMain: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: radius.lg, paddingHorizontal: 4, paddingVertical: 2 },
  pressed: { backgroundColor: tw.blue50 },
  avatar: { marginTop: 2, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: font.bold, fontSize: 11 },
  rowText: { flex: 1, minWidth: 0 },
  name: { fontFamily: font.semibold, fontSize: 14, color: tw.slate900 },
  detail: { fontFamily: font.body, fontSize: 12, color: tw.slate500 },
  reason: { marginTop: 4, fontFamily: font.body, fontSize: 12, lineHeight: 20, color: tw.slate700 },
  iconBtn: { width: 36, height: 36, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.5 },
  doneBtn: { height: 32, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.lg, paddingHorizontal: 8 },
  doneText: { fontFamily: font.semibold, fontSize: 11, color: tw.emerald700 },
  error: { paddingHorizontal: 12, paddingBottom: 6, fontFamily: font.body, fontSize: 11, color: tw.red700 },
  more: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, borderTopWidth: 1, borderTopColor: tw.slate100, paddingVertical: 8 },
  moreText: { fontFamily: font.semibold, fontSize: 12, color: tw.blue700 },
});
