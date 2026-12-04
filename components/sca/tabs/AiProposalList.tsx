import { Check, Pencil, Sparkles, X, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SCA_FIELD_TAB, SCA_VALUE_MAX } from "@/lib/sca/constants";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaAiProposal, ScaFieldKey, ScaTabId } from "@/lib/sca/types";
import { ScaTextInput } from "../ScaTextInput";

type AiProposalListProps = {
  tab: ScaTabId;
  proposals: ScaAiProposal[];
  busy?: boolean;
  onAccept: (id: string, value?: string) => void;
  onReject: (id: string | string[]) => void;
  /** When set, only that section (e.g. one Tâm lý inbox item) and no field heading. */
  fieldKey?: ScaFieldKey;
};

/** "AI đề xuất" for an AI + user tab: the user accepts, edits then accepts, or dismisses each one. */
export function AiProposalList({ tab, proposals, busy, onAccept, onReject, fieldKey }: AiProposalListProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const rows = proposals.filter((proposal) => SCA_FIELD_TAB[proposal.key] === tab && (!fieldKey || proposal.key === fieldKey));
  if (rows.length === 0) return null;

  const action = (Icon: LucideIcon | null, label: string, onPress: () => void, kind: "solid" | "outline" | "plain", disabled = busy) => {
    const ink = kind === "solid" ? tw.white : kind === "outline" ? tw.slate800 : tw.slate500;
    return (
      <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.action, styles[kind], disabled && styles.off]}>
        {Icon ? <Icon size={14} color={ink} /> : null}
        <Text style={[styles.actionText, { color: ink }]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View accessibilityLabel={t("sca", "aiProposals")} style={styles.box}>
      <View style={styles.heading}>
        <Sparkles size={16} color={tw.slate900} />
        <Text accessibilityRole="header" style={styles.headingText}>
          {t("sca", "aiProposals")}
        </Text>
        <Text style={styles.count}>{rows.length}</Text>
      </View>
      {rows.map((proposal) => (
        <View key={proposal.id} style={styles.card}>
          {fieldKey ? null : <Text style={styles.field}>{t("sca", `field_${proposal.key}`)}</Text>}
          {editing === proposal.id ? (
            <ScaTextInput accessibilityLabel={t("sca", `field_${proposal.key}`)} value={draft} onChangeText={setDraft} minRows={3} maxLength={SCA_VALUE_MAX} />
          ) : (
            <Text style={styles.value}>{proposal.value}</Text>
          )}
          {proposal.reason ? <Text style={styles.reason}>{proposal.reason}</Text> : null}
          <View style={styles.actions}>
            {editing === proposal.id ? (
              <>
                {action(
                  Check,
                  t("sca", "aiAccept"),
                  () => {
                    onAccept(proposal.id, draft.trim());
                    setEditing(null);
                  },
                  "solid",
                  busy || !draft.trim(),
                )}
                {action(null, t("sca", "close"), () => setEditing(null), "plain", false)}
              </>
            ) : (
              <>
                {action(Check, t("sca", "aiAccept"), () => onAccept(proposal.id), "solid")}
                {action(
                  Pencil,
                  t("sca", "aiEditAccept"),
                  () => {
                    setEditing(proposal.id);
                    setDraft(proposal.value);
                  },
                  "outline",
                )}
                {action(X, t("sca", "aiReject"), () => onReject(proposal.id), "plain")}
              </>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.x2, borderWidth: 1, borderColor: "#bae6fd", backgroundColor: tw.sky50, padding: 12, gap: 10 },
  heading: { flexDirection: "row", alignItems: "center", gap: 6 },
  headingText: { fontFamily: font.bold, fontSize: 13, color: tw.slate900 },
  count: { overflow: "hidden", borderRadius: radius.full, backgroundColor: "#e0f2fe", paddingHorizontal: 6, fontFamily: font.bold, fontSize: 11, color: tw.slate900 },
  card: { borderRadius: radius.xl, borderWidth: 1, borderColor: "#e0f2fe", backgroundColor: tw.white, paddingHorizontal: 14, paddingVertical: 12, gap: 6 },
  field: { fontFamily: font.bold, fontSize: 12, color: tw.slate500 },
  value: { fontFamily: font.regular, fontSize: 15, lineHeight: 24, color: tw.slate800 },
  reason: { fontFamily: font.regular, fontSize: 12, lineHeight: 20, color: tw.slate500 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  action: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.lg, paddingHorizontal: 12 },
  solid: { backgroundColor: tw.slate700 },
  outline: { borderWidth: 1, borderColor: "#bae6fd" },
  plain: {},
  actionText: { fontFamily: font.semibold, fontSize: 12 },
  off: { opacity: 0.5 },
});
