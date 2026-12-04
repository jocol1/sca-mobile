import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaAiAnalysis } from "@/lib/sca/types";
import { CheckMark } from "./CheckBox";
import { ScaButton } from "./ScaButton";
import { ScaSheet } from "./ScaSheet";

/**
 * What "AI phân tích" found from the picked documents, shown before anything is kept. Each proposed field has a tick:
 * "Áp dụng" writes the ticked ones straight into the dossier; "Bỏ" keeps nothing. The caller keys it by result, so a
 * new result starts with every one of its own proposals ticked.
 */
export function AnalysisReviewSheet({
  analysis,
  documents,
  onApply,
  onDiscard,
}: {
  analysis: ScaAiAnalysis;
  documents: number;
  /** accept: ids of the proposals ticked; they go straight into the fields, the rest are dropped. */
  onApply: (analysis: ScaAiAnalysis, accept: string[]) => Promise<boolean>;
  onDiscard: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [off, setOff] = useState<Set<string>>(new Set());

  const proposals = analysis.proposals;
  const ticked = proposals.filter((proposal) => !off.has(proposal.id));
  const allOn = ticked.length === proposals.length;
  const mixed = ticked.length > 0 && !allOn;
  const none = () => setOff(new Set(proposals.map((proposal) => proposal.id)));
  const toggle = (id: string) =>
    setOff((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function apply() {
    setBusy(true);
    setFailed(false);
    const ok = await onApply(analysis, ticked.map((proposal) => proposal.id));
    setBusy(false);
    if (!ok) setFailed(true);
  }

  const plan = analysis.strategyPlan;
  const summary = analysis.counsel.summary.trim();

  return (
    <ScaSheet open onClose={onDiscard} title={t("sca", "analysisReviewTitle")} description={t("sca", "analysisReviewHint").replace("{n}", String(documents))} size="wide">
      <View style={styles.body}>
        {summary ? <Text style={styles.summary}>{summary}</Text> : null}

        {proposals.length > 0 ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.heading}>
              {t("sca", "analysisReviewFields").replace("{n}", `${ticked.length}/${proposals.length}`)}
            </Text>
            <View style={styles.all}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: mixed ? "mixed" : allOn }}
                aria-checked={mixed ? "mixed" : allOn}
                onPress={() => (allOn ? none() : setOff(new Set()))}
                style={styles.allCheck}
              >
                <CheckMark checked={allOn} mixed={mixed} />
                <Text style={styles.allText}>{t("sca", "selectAll")}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={ticked.length === 0} onPress={none} style={[styles.none, ticked.length === 0 && styles.disabled]}>
                <Text style={styles.noneText}>{t("sca", "analysisReviewNone")}</Text>
              </Pressable>
            </View>
            {proposals.map((proposal) => {
              const on = !off.has(proposal.id);
              return (
                <Pressable
                  key={proposal.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  aria-checked={on}
                  onPress={() => toggle(proposal.id)}
                  style={[styles.card, on ? styles.cardOn : styles.cardOff]}
                >
                  <CheckMark checked={on} />
                  <View style={styles.cardText}>
                    <Text style={styles.field}>{t("sca", `field_${proposal.key}`)}</Text>
                    <Text numberOfLines={4} style={styles.value}>
                      {proposal.value}
                    </Text>
                    {proposal.reason ? <Text style={styles.reason}>{proposal.reason}</Text> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {plan && plan.actions.length > 0 ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.heading}>
              {t("sca", "analysisReviewPlan").replace("{n}", String(plan.actions.length))}
            </Text>
            {plan.actions.map((action, index) => (
              <View key={index} style={styles.planRow}>
                <Text style={styles.planDate}>{action.date || "–"}</Text>
                <Text style={styles.planTitle}>{action.title}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {proposals.length === 0 && !(plan && plan.actions.length > 0) && !summary ? <Text style={styles.reason}>{t("sca", "analysisReviewEmpty")}</Text> : null}

        {failed ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {t("sca", "analysisReviewFail")}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <ScaButton kind="ghost" label={t("sca", "analysisReviewDiscard")} disabled={busy} onPress={onDiscard} />
          <ScaButton
            label={proposals.length > 0 ? t("sca", "analysisReviewApplyN").replace("{n}", String(ticked.length)) : t("sca", "analysisReviewApply")}
            busy={busy}
            onPress={() => void apply()}
          />
        </View>
      </View>
    </ScaSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16 },
  summary: { borderRadius: radius.x2, backgroundColor: tw.slate50, paddingHorizontal: 12, paddingVertical: 10, fontFamily: font.regular, fontSize: 14, lineHeight: 24, color: tw.slate800 },
  section: { gap: 8 },
  heading: { fontFamily: font.bold, fontSize: 13, color: tw.slate500, textTransform: "uppercase" },
  all: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, borderRadius: radius.xl, backgroundColor: tw.slate50, paddingHorizontal: 12, paddingVertical: 8 },
  allCheck: { flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 36 },
  allText: { fontFamily: font.semibold, fontSize: 14, color: tw.slate800 },
  none: { minHeight: 36, justifyContent: "center", paddingHorizontal: 12 },
  noneText: { fontFamily: font.semibold, fontSize: 14, color: tw.slate600 },
  disabled: { opacity: 0.4 },
  card: { flexDirection: "row", gap: 12, borderRadius: radius.xl, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  cardOn: { borderColor: tw.blue200, backgroundColor: tw.blue50 },
  cardOff: { borderColor: tw.slate200, backgroundColor: tw.white, opacity: 0.7 },
  cardText: { flex: 1, minWidth: 0, gap: 2 },
  field: { fontFamily: font.semibold, fontSize: 13, color: tw.slate900 },
  value: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: tw.slate700 },
  reason: { fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  planRow: { flexDirection: "row", gap: 8 },
  planDate: { fontFamily: font.regular, fontSize: 14, color: tw.slate400 },
  planTitle: { flex: 1, fontFamily: font.regular, fontSize: 14, color: tw.slate700 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
