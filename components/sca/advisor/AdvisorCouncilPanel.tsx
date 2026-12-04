import { RefreshCw, Sparkles } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import type { ScaAdvisorPlanBody, ScaCouncilAnalysis } from "@/lib/sca/core/advisorCounsel";
import { advisorById } from "@/lib/sca/core/advisors";
import { advisorText } from "@/lib/sca/core/advisorsEn";
import { useScaTr } from "@/lib/sca/i18n/useScaTr";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, parchment } from "@/lib/sca/theme";
import { AdvisorAvatar } from "./AdvisorAvatar";
import { AdvisorPlan } from "./AdvisorPlan";
import { AdvisorButton, AdvisorSeal, AdvisorUnfurl, advisorStyles, ink } from "./theme";

export function AdvisorCouncilPanel({
  ids,
  analyses,
  plan,
  onAnalyze,
  analyzing,
  onWrite,
  writing,
  onSave,
  saving,
  saved,
  compact,
}: {
  ids: string[];
  analyses: ScaCouncilAnalysis[] | null;
  plan: ScaAdvisorPlanBody | null;
  onAnalyze: () => void;
  analyzing: boolean;
  onWrite: () => void;
  writing: boolean;
  onSave?: () => void;
  saving?: boolean;
  saved?: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const scaTr = useScaTr();
  const first = advisorById(ids[0] ?? "");
  const ready = ids.length >= 2;

  return (
    <View style={styles.box}>
      <View style={advisorStyles.card}>
        {compact ? null : (
          <View style={styles.head}>
            <AdvisorSeal mark="Hội" />
            <View style={styles.grow}>
              <Text accessibilityRole="header" style={advisorStyles.title}>
                {t("sca", "advisorModeCouncil")}
              </Text>
              <Text style={advisorStyles.muted}>{t("sca", "advisorCouncilHint")}</Text>
            </View>
          </View>
        )}
        <AdvisorButton
          Icon={analyses ? RefreshCw : Sparkles}
          busy={analyzing}
          disabled={!ready}
          label={t("sca", analyzing ? "advisorAnalyzing" : analyses ? "advisorReanalyze" : "advisorCouncilAnalyze")}
          onPress={onAnalyze}
        />
        {!ready ? <Text style={styles.need}>{t("sca", "advisorCouncilNeedTwo")}</Text> : null}
        {compact && !analyses ? null : (
          <AdvisorUnfurl watch={analyses?.map((item) => item.advisorId).join() ?? ""} style={styles.list}>
            {ids.map((id) => {
              const advisor = advisorById(id);
              const analysis = analyses?.find((item) => item.advisorId === id);
              if (!advisor) return null;
              const text = advisorText(advisor, scaTr);
              return (
                <View key={id} style={styles.member}>
                  <View style={styles.memberHead}>
                    <AdvisorAvatar advisor={advisor} size="sm" round />
                    <View style={styles.grow}>
                      <Text style={styles.name}>{advisor.name}</Text>
                      <Text numberOfLines={1} style={styles.lens}>
                        {text.lens}
                      </Text>
                    </View>
                  </View>
                  {analysis
                    ? text.questions.map((question, index) => {
                        const step = analysis.steps[index];
                        if (!step?.insight) return null;
                        return (
                          <Text key={question} style={styles.insight}>
                            <Text style={styles.number}>{index + 1}.</Text> {step.insight}
                          </Text>
                        );
                      })
                    : null}
                </View>
              );
            })}
          </AdvisorUnfurl>
        )}
      </View>
      {first ? (
        <AdvisorPlan
          advisor={first}
          titleName={t("sca", "advisorModeCouncil")}
          plan={plan}
          onWrite={onWrite}
          writing={writing}
          canWrite={Boolean(analyses) && !analyzing}
          onSave={onSave}
          saving={saving}
          saved={saved}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 8 },
  grow: { flex: 1, minWidth: 0 },
  need: { marginTop: 8, borderRadius: 4, backgroundColor: ink.tint, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.body, fontSize: 13, color: parchment.sealDark },
  list: { gap: 8, marginTop: 12 },
  member: { borderRadius: 4, borderWidth: 1, borderColor: ink.line, backgroundColor: parchment.card, padding: 12, gap: 6 },
  memberHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { fontFamily: font.bodySemibold, fontSize: 14, color: parchment.ink },
  lens: { fontFamily: font.body, fontSize: 11, color: parchment.muted },
  insight: { fontFamily: font.body, fontSize: 13, lineHeight: 20, color: ink.body },
  number: { fontFamily: font.bodyMedium, color: parchment.seal },
});
