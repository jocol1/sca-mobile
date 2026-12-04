import { CheckCircle2, ChevronDown, ChevronUp, Database, Lightbulb, PencilLine, RefreshCw, Sparkles } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ScaAdvisorStep } from "@/lib/sca/core/advisorCounsel";
import type { ScaAdvisor } from "@/lib/sca/core/advisors";
import { advisorText } from "@/lib/sca/core/advisorsEn";
import { useScaTr } from "@/lib/sca/i18n/useScaTr";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, parchment, tw } from "@/lib/sca/theme";
import { ScaTextInput } from "../ScaTextInput";
import { AdvisorAvatar } from "./AdvisorAvatar";
import { AdvisorButton, AdvisorSeal, AdvisorUnfurl, advisorStyles, ink } from "./theme";

type AdvisorStepsProps = {
  advisor: ScaAdvisor;
  steps: ScaAdvisorStep[] | null;
  notes: string[];
  onNote: (index: number, value: string) => void;
  onAnalyze: () => void;
  analyzing: boolean;
  hideHero?: boolean;
};

/** Advisor card + "5 bước phân tích": per question what AI found, its read and confidence, and the user's notes. */
export function AdvisorSteps({ advisor, steps, notes, onNote, onAnalyze, analyzing, hideHero }: AdvisorStepsProps) {
  const { t } = useTranslation();
  const scaTr = useScaTr();
  const [open, setOpen] = useState(0);
  const done = steps ? steps.filter((step) => step.insight || step.found.length > 0).length : 0;
  const analysedKey = steps?.map((step) => step.insight || step.found.join()).join("|") ?? "";
  const text = advisorText(advisor, scaTr);

  return (
    <View style={styles.box}>
      {hideHero ? null : (
        <View style={[advisorStyles.card, styles.hero]}>
          <AdvisorAvatar advisor={advisor} size="lg" round />
          <View style={styles.heroText}>
            <View style={styles.heroTop}>
              <Text style={styles.heroName}>{advisor.name}</Text>
              <AdvisorSeal mark="Mưu" />
              <Text style={styles.lens}>{text.lens}</Text>
            </View>
            <Text style={styles.headline}>{text.headline}</Text>
            <Text style={styles.flow}>{text.flow}</Text>
          </View>
        </View>
      )}

      <View style={advisorStyles.card}>
        <Text accessibilityRole="header" style={advisorStyles.title}>
          {t("sca", "advisorStepsTitle").replace("{name}", advisor.name)}
        </Text>
        <View style={styles.progressRow}>
          <View style={styles.progress}>
            <Text style={styles.progressText}>{t("sca", "advisorDone").replace("{n}", String(done))}</Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${(done / 5) * 100}%` }]} />
            </View>
          </View>
          <AdvisorButton Icon={steps ? RefreshCw : Sparkles} busy={analyzing} label={t("sca", analyzing ? "advisorAnalyzing" : steps ? "advisorReanalyze" : "advisorAnalyze")} onPress={onAnalyze} />
        </View>
        {!steps && !analyzing ? <Text style={styles.need}>{t("sca", "advisorNeedAnalyze").replace("{name}", advisor.name)}</Text> : null}

        <AdvisorUnfurl watch={analysedKey} style={styles.steps}>
          {text.questions.map((question, index) => {
            const step = steps?.[index];
            const analysed = Boolean(step && (step.insight || step.found.length > 0));
            const expanded = open === index;
            const Chevron = expanded ? ChevronUp : ChevronDown;
            return (
              <View key={question} style={[styles.step, expanded && styles.stepOn]}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded} onPress={() => setOpen(expanded ? -1 : index)} style={styles.stepHead}>
                  {analysed ? <CheckCircle2 size={20} color={ink.done} accessibilityLabel={t("sca", "advisorStepDone")} /> : null}
                  <View style={styles.number}>
                    <Text style={styles.numberText}>{index + 1}</Text>
                  </View>
                  <Text style={styles.question}>{question}</Text>
                  <Chevron size={16} color={tw.slate400} />
                </Pressable>
                {expanded ? (
                  <View style={styles.body}>
                    <View>
                      <View style={styles.subHead}>
                        <Lightbulb size={16} color={parchment.bronze} />
                        <Text style={advisorStyles.heading}>{t("sca", "advisorInsight")}</Text>
                      </View>
                      <Text style={styles.bodyText}>{step?.insight || "—"}</Text>
                      {step && analysed ? (
                        <Text style={styles.confidence}>
                          {t("sca", "advisorConfidence")}: {step.confidence}%
                        </Text>
                      ) : null}
                    </View>
                    <View>
                      <View style={styles.subHead}>
                        <Database size={16} color={parchment.seal} />
                        <Text style={advisorStyles.heading}>{t("sca", "advisorFound")}</Text>
                      </View>
                      {step?.found.length ? (
                        step.found.map((item) => (
                          <View key={item} style={styles.bulletRow}>
                            <Text style={styles.bodyText}>•</Text>
                            <Text style={[styles.bodyText, styles.grow]}>{item}</Text>
                          </View>
                        ))
                      ) : (
                        <Text style={styles.none}>{steps ? t("sca", "advisorNothingFound") : "—"}</Text>
                      )}
                      {step?.sources.length ? (
                        <Text style={styles.sources}>
                          {t("sca", "advisorSources")}: {step.sources.join(" · ")}
                        </Text>
                      ) : null}
                    </View>
                    <View>
                      <View style={styles.subHead}>
                        <PencilLine size={16} color={parchment.seal} />
                        <Text style={advisorStyles.heading}>{t("sca", "advisorNote")}</Text>
                      </View>
                      <ScaTextInput
                        accessibilityLabel={`${t("sca", "advisorNote")} ${index + 1}`}
                        value={notes[index] ?? ""}
                        onChangeText={(value) => onNote(index, value)}
                        minRows={2}
                        maxLength={1000}
                        placeholder={t("sca", "advisorNoteHint")}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </AdvisorUnfurl>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  hero: { flexDirection: "row", alignItems: "center", gap: 12 },
  heroText: { flex: 1, minWidth: 0, gap: 2 },
  heroTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  heroName: { fontFamily: font.bodyBold, fontSize: 20, color: parchment.ink },
  lens: { overflow: "hidden", borderRadius: 4, borderWidth: 1, borderColor: parchment.gold, backgroundColor: parchment.panel, paddingHorizontal: 10, paddingVertical: 2, fontFamily: font.bodySemibold, fontSize: 11, color: parchment.sealDark },
  headline: { fontFamily: font.body, fontStyle: "italic", fontSize: 14, color: parchment.muted },
  flow: { fontFamily: font.body, fontSize: 11, color: parchment.bronze },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  progress: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 },
  progressText: { flexShrink: 1, fontFamily: font.body, fontSize: 11, color: parchment.muted },
  track: { height: 6, width: 80, borderRadius: 999, backgroundColor: ink.soft, overflow: "hidden" },
  fill: { height: 6, borderRadius: 999, backgroundColor: parchment.seal },
  need: { marginTop: 8, borderRadius: 4, backgroundColor: parchment.panel, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.body, fontSize: 13, lineHeight: 20, color: parchment.muted },
  steps: { gap: 8, marginTop: 12 },
  step: { borderRadius: 4, borderWidth: 1, borderColor: ink.line, backgroundColor: parchment.card },
  stepOn: { borderColor: "rgba(158,42,43,0.5)", backgroundColor: "#FAF1E8" },
  stepHead: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  number: { height: 24, width: 24, borderRadius: 4, borderWidth: 1, borderColor: parchment.gold, backgroundColor: parchment.seal, alignItems: "center", justifyContent: "center" },
  numberText: { fontFamily: font.bodyBold, fontSize: 12, color: parchment.card },
  question: { flex: 1, fontFamily: font.bodySemibold, fontSize: 14, lineHeight: 20, color: parchment.ink },
  body: { gap: 12, paddingHorizontal: 12, paddingBottom: 12 },
  subHead: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  bodyText: { fontFamily: font.body, fontSize: 13, lineHeight: 20, color: tw.slate700 },
  grow: { flex: 1 },
  bulletRow: { flexDirection: "row", gap: 8 },
  none: { fontFamily: font.body, fontSize: 13, color: tw.slate500 },
  confidence: { alignSelf: "flex-start", marginTop: 8, overflow: "hidden", borderRadius: 8, backgroundColor: tw.amber50, paddingHorizontal: 8, paddingVertical: 4, fontFamily: font.bodyMedium, fontSize: 11, color: tw.amber700 },
  sources: { marginTop: 8, overflow: "hidden", borderRadius: 8, backgroundColor: tw.slate50, paddingHorizontal: 8, paddingVertical: 4, fontFamily: font.body, fontSize: 11, color: tw.slate500 },
});
