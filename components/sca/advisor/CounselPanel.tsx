import { Bot } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaAiAnalysis } from "@/lib/sca/types";
import { advisorTime } from "./AdvisorHistorySheet";

function Block({ title, items, dot = tw.slate400 }: { title: string; items: string[]; dot?: string }) {
  if (items.length === 0) return null;
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>
        {title}
      </Text>
      {items.map((item, index) => (
        <View key={index} style={styles.row}>
          <View style={[styles.dot, { backgroundColor: dot }]} />
          <Text style={styles.text}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

/** The older general analysis — summary, courses of action, what to avoid, questions for next time. */
export function CounselPanel({ analysis }: { analysis: ScaAiAnalysis | null }) {
  const { t } = useTranslation();
  if (!analysis) {
    return (
      <View style={styles.empty}>
        <Bot size={24} color={tw.slate400} />
        <Text style={styles.emptyText}>{t("sca", "aiEmpty")}</Text>
      </View>
    );
  }
  const counsel = analysis.counsel;
  return (
    <View style={styles.box}>
      <View style={styles.when}>
        <Bot size={14} color={tw.slate500} />
        <Text style={styles.whenText}>
          {t("sca", "aiGeneratedAt")} {advisorTime(analysis.generatedAt)}
        </Text>
      </View>
      {counsel.summary ? (
        <View style={[styles.card, styles.summary]}>
          <Text accessibilityRole="header" style={styles.heading}>
            {t("sca", "aiSummary")}
          </Text>
          <Text style={styles.text}>{counsel.summary}</Text>
        </View>
      ) : null}
      {counsel.options.length > 0 ? (
        <View style={styles.box}>
          <Text accessibilityRole="header" style={styles.heading}>
            {t("sca", "aiOptions")}
          </Text>
          {counsel.options.map((option, index) => (
            <View key={index} style={styles.card}>
              <Text style={styles.option}>
                {index + 1}. {option.title}
              </Text>
              {option.when ? (
                <Text style={styles.whenText}>
                  {t("sca", "aiWhen")}: {option.when}
                </Text>
              ) : null}
              {option.steps.map((step, stepIndex) => (
                <Text key={stepIndex} style={styles.step}>
                  {stepIndex + 1}. {step}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ) : null}
      <Block title={t("sca", "aiAvoid")} items={counsel.avoid} dot="#f43f5e" />
      <Block title={t("sca", "aiNextQuestions")} items={counsel.nextQuestions} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  empty: { alignItems: "center", gap: 8, borderRadius: radius.x2, borderWidth: 1, borderStyle: "dashed", borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 16, paddingVertical: 40 },
  emptyText: { textAlign: "center", fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  when: { flexDirection: "row", alignItems: "center", gap: 6 },
  whenText: { fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  card: { borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 16, paddingVertical: 14, gap: 6 },
  summary: { borderColor: tw.blue100, backgroundColor: tw.blue50 },
  heading: { fontFamily: font.bold, fontSize: 13, color: tw.slate900 },
  option: { fontFamily: font.semibold, fontSize: 15, color: tw.slate900 },
  row: { flexDirection: "row", gap: 8 },
  dot: { marginTop: 9, height: 6, width: 6, borderRadius: 3 },
  text: { flexShrink: 1, fontFamily: font.regular, fontSize: 15, lineHeight: 24, color: tw.slate800 },
  step: { fontFamily: font.regular, fontSize: 15, lineHeight: 24, color: tw.slate700 },
});
