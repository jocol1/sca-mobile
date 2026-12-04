import { useQueryClient } from "@tanstack/react-query";
import { FolderInput } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMdUp } from "@/hooks/sca/useMdUp";
import { useScaAnalysis } from "@/hooks/sca/useScaAnalysis";
import { SCA_DOSSIERS_KEY } from "@/hooks/sca/useScaDossierList";
import { useScaFavorite } from "@/hooks/sca/useScaFavorite";
import { useScaInlineSave } from "@/hooks/sca/useScaInlineSave";
import { demoteToSource } from "@/lib/sca/client/demoteToSource";
import { scaAlert, scaConfirm } from "@/lib/sca/confirm";
import { dossierHeadline } from "@/lib/sca/core/person";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaDossier } from "@/lib/sca/types";
import { AnalyzeChoiceSheet } from "./AnalyzeChoiceSheet";
import { FavoriteStar } from "./FavoriteStar";
import { ProfileTab } from "./ProfileTab";
import { ScaScreenHeader } from "./ScaScreenHeader";

/** The query cache is the source of truth, so a save needs no local copy. */
const keptInCache = () => {};

/**
 * One person. Only "Hồ sơ nhân vật" is ported; the section nav (`ScaDossierShell`, swipe tabs) comes with the
 * second tab (T6.7).
 */
export function SavedDossier({ dossier, onBack }: { dossier: ScaDossier; onBack: () => void }) {
  const { t } = useTranslation();
  const mdUp = useMdUp();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const ai = useScaAnalysis(dossier.id, keptInCache);
  const inline = useScaInlineSave(dossier, keptInCache);
  const favorite = useScaFavorite();
  const [demoting, setDemoting] = useState(false);
  /** A new key remounts the sheet fresh each opening. */
  const [analyzeSheet, setAnalyzeSheet] = useState({ open: false, key: 0 });
  const headline = dossierHeadline(dossier);
  const error = inline.error ?? favorite.error;

  async function demote() {
    if (!(await scaConfirm(t("sca", "demoteConfirm"), t("sca", "demoteShort"), t("sca", "selectCancel")))) return;
    setDemoting(true);
    try {
      await demoteToSource(dossier.id);
      // Refetching drops this person; the screen then goes back to the list by itself.
      await queryClient.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY });
    } catch (err) {
      scaAlert(err instanceof Error ? err.message : t("sca", "demoteToSource"));
      setDemoting(false);
    }
  }

  return (
    <View style={styles.screen}>
      <ScaScreenHeader onBack={onBack} title={t("sca", "tab_profile")} subtitle={headline}>
        <FavoriteStar on={dossier.isFavorite === true} onToggle={() => void favorite.toggle(dossier)} size={36} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={demoting ? t("sca", "demoting") : t("sca", "demoteToSource")}
          disabled={demoting}
          onPress={() => void demote()}
          hitSlop={4}
          style={({ pressed }) => [styles.demote, mdUp && styles.demoteWide, pressed && styles.pressed]}
        >
          {demoting ? <ActivityIndicator size="small" color={tw.slate700} /> : <FolderInput size={16} color={tw.slate700} />}
          {mdUp ? <Text style={styles.demoteText}>{demoting ? t("sca", "demoting") : t("sca", "demoteShort")}</Text> : null}
        </Pressable>
      </ScaScreenHeader>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, mdUp && styles.contentWide, { paddingBottom: insets.bottom + 24 }]}>
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <ProfileTab
            dossier={dossier}
            analysis={ai.analysis}
            saving={inline.saving}
            onSaveFields={inline.save}
            onAnalyze={() => setAnalyzeSheet((current) => ({ open: true, key: current.key + 1 }))}
          />
        </ScrollView>
      </KeyboardAvoidingView>
      <AnalyzeChoiceSheet
        key={analyzeSheet.key}
        open={analyzeSheet.open}
        onClose={() => setAnalyzeSheet((current) => ({ ...current, open: false }))}
        busy={ai.analyzing}
        error={ai.analyzeError}
        onAnalyze={(extra) => ai.analyze(extra, { onSuccess: () => setAnalyzeSheet((current) => ({ ...current, open: false })) })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  demote: { minHeight: 36, minWidth: 36, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  demoteWide: { minHeight: 44, paddingHorizontal: 12 },
  demoteText: { fontFamily: font.medium, fontSize: 14, color: tw.slate700 },
  pressed: { backgroundColor: tw.blue50 },
  content: { padding: 8, gap: 10 },
  contentWide: { width: "100%", maxWidth: 1152, alignSelf: "center", paddingHorizontal: 20, paddingTop: 16 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
});
