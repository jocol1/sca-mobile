import { Sparkles } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";

/** Marks a value the AI reasoned out of the note (kind "hypothesis"). Screen readers also get the words it read. */
export function AiGuessChip({ excerpt }: { excerpt?: string }) {
  const { t } = useTranslation();
  const quote = excerpt?.trim();
  const hint = quote ? `${t("sca", "aiGuessHint")}\n${t("sca", "excerpt")}: “${quote}”` : t("sca", "aiGuessHint");
  return (
    <View accessible accessibilityLabel={t("sca", "aiGuess")} accessibilityHint={hint} style={styles.chip}>
      <Sparkles size={12} color={tw.amber700} />
      <Text style={styles.text}>{t("sca", "aiGuess")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.full, borderWidth: 1, borderColor: "#fde68a", backgroundColor: tw.amber50, paddingHorizontal: 8, paddingVertical: 1 },
  text: { fontFamily: font.semibold, fontSize: 11, color: tw.amber700 },
});
