import { Database, MessageSquarePlus, Sparkles, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SCA_ANALYZE_EXTRA_MAX } from "@/lib/sca/core/analyze";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaButton } from "./ScaButton";
import { ScaSheet } from "./ScaSheet";
import { ScaTextInput } from "./ScaTextInput";

/**
 * One AI entry: analyse what is saved, or add a note then analyse. The web's third choice (Smart Input for this
 * person) comes with T6.3. Remount with a new `key` per opening.
 */
export function AnalyzeChoiceSheet({
  open,
  onClose,
  busy,
  error,
  onAnalyze,
}: {
  open: boolean;
  onClose: () => void;
  busy: boolean;
  error: string | null;
  /** extra is "" for "use current data". */
  onAnalyze: (extra: string) => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"choose" | "extra">("choose");
  const [extra, setExtra] = useState("");

  const option = (Icon: LucideIcon, title: string, hint: string, run: () => void) => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={run} style={({ pressed }) => [styles.option, pressed && styles.optionPressed, busy && styles.off]}>
      <View style={styles.optionIcon}>
        <Icon size={20} color="#4338ca" />
      </View>
      <View style={styles.optionText}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionHint}>{hint}</Text>
      </View>
    </Pressable>
  );

  return (
    <ScaSheet open={open} onClose={onClose} title={t("sca", "aiAnalyze")}>
      <View style={styles.body}>
        {mode === "choose" ? (
          <>
            <Text style={styles.question}>{t("sca", "aiChooseQuestion")}</Text>
            {option(Database, t("sca", "aiUseCurrent"), t("sca", "aiUseCurrentHint"), () => onAnalyze(""))}
            {option(MessageSquarePlus, t("sca", "aiAddMore"), t("sca", "aiAddMoreHint"), () => setMode("extra"))}
            {busy ? (
              <View style={styles.running}>
                <ActivityIndicator size="small" color={tw.slate700} />
                <Text style={styles.question}>{t("sca", "aiAnalyzing")}</Text>
              </View>
            ) : null}
          </>
        ) : (
          <>
            <Text style={styles.label}>{t("sca", "aiAddMoreLabel")}</Text>
            <ScaTextInput
              autoFocus
              accessibilityLabel={t("sca", "aiAddMoreLabel")}
              value={extra}
              onChangeText={(next) => setExtra(next.slice(0, SCA_ANALYZE_EXTRA_MAX))}
              minRows={6}
              placeholder={t("sca", "aiAddMorePh")}
            />
            <Text style={styles.count}>
              {extra.length}/{SCA_ANALYZE_EXTRA_MAX}
            </Text>
            <View style={styles.actions}>
              <ScaButton kind="ghost" label={t("sca", "cancel")} onPress={() => setMode("choose")} />
              <ScaButton
                Icon={Sparkles}
                label={busy ? t("sca", "aiAnalyzing") : t("sca", "aiAnalyzeWithExtra")}
                busy={busy}
                disabled={!extra.trim()}
                onPress={() => onAnalyze(extra)}
              />
            </View>
          </>
        )}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
      </View>
    </ScaSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  question: { fontFamily: font.regular, fontSize: 14, color: tw.slate600 },
  option: { flexDirection: "row", gap: 12, borderWidth: 1, borderColor: tw.slate200, borderRadius: radius.x2, backgroundColor: tw.white, paddingHorizontal: 16, paddingVertical: 12 },
  optionPressed: { backgroundColor: tw.sky50 },
  off: { opacity: 0.5 },
  optionIcon: { height: 40, width: 40, borderRadius: radius.full, backgroundColor: "#e0e7ff", alignItems: "center", justifyContent: "center" },
  optionText: { flex: 1, minWidth: 0 },
  optionTitle: { fontFamily: font.semibold, fontSize: 15, color: tw.slate900 },
  optionHint: { marginTop: 2, fontFamily: font.regular, fontSize: 13, lineHeight: 20, color: tw.slate500 },
  running: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { fontFamily: font.semibold, fontSize: 13, color: tw.slate800 },
  count: { alignSelf: "flex-end", fontFamily: font.regular, fontSize: 11, color: tw.slate400 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
});
