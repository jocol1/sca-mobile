import { Bookmark, BookmarkCheck, CalendarCheck, CalendarClock, ChevronDown, ChevronUp, History, User, Users } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { useScaAdvisor } from "@/hooks/sca/useScaAdvisor";
import { useScaCouncil } from "@/hooks/sca/useScaCouncil";
import type { ScaAdvisorPlan } from "@/lib/sca/core/advisorCounsel";
import { advisorById, type ScaAdvisor } from "@/lib/sca/core/advisors";
import { advisorText } from "@/lib/sca/core/advisorsEn";
import { useScaTr } from "@/lib/sca/i18n/useScaTr";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, parchment } from "@/lib/sca/theme";
import { AdvisorAfterPanel } from "../advisor/AdvisorAfterPanel";
import { AdvisorAvatar } from "../advisor/AdvisorAvatar";
import { AdvisorCouncilPanel } from "../advisor/AdvisorCouncilPanel";
import { AdvisorHistorySheet } from "../advisor/AdvisorHistorySheet";
import { AdvisorPicker } from "../advisor/AdvisorPicker";
import { AdvisorPlan } from "../advisor/AdvisorPlan";
import { AdvisorPrepPanel } from "../advisor/AdvisorPrepPanel";
import { AdvisorSteps } from "../advisor/AdvisorSteps";
import { CounselPanel } from "../advisor/CounselPanel";
import { AdvisorButton, AdvisorSeal, AdvisorUnfurl, advisorStyles, ink } from "../advisor/theme";
import { ScaSheet } from "../ScaSheet";
import type { PanelProps } from "./types";

const MODES = [
  { id: "single", label: "advisorModeSingle", short: "advisorModeSingleShort", Icon: User },
  { id: "council", label: "advisorModeCouncil", short: "advisorModeCouncilShort", Icon: Users },
  { id: "prep", label: "advisorModePrep", short: "advisorModePrepShort", Icon: CalendarClock },
  { id: "after", label: "advisorModeAfter", short: "advisorModeAfterShort", Icon: CalendarCheck },
] as const;

type AdvisorMode = (typeof MODES)[number]["id"];

/** 16rem roster + 36rem page. */
const SPLIT_MIN = 832;

/**
 * Tab "AI Quân Sư": the roster sits beside the page when the tab has room; a phone keeps one scroll — chosen advisor
 * on a strip, the list in a sheet.
 */
export function AdvisorPanel({ dossier, ai }: PanelProps) {
  const { t } = useTranslation();
  const scaTr = useScaTr();
  const insets = useSafeAreaInsets();
  const [onLayout, width] = useContainerWidth();
  const split = width >= SPLIT_MIN;
  const [mode, setMode] = useState<AdvisorMode>("single");
  const [pickOpen, setPickOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [generalOpen, setGeneralOpen] = useState(false);
  const state = useScaAdvisor(dossier.id);
  const council = useScaCouncil(dossier.id);
  const advisor = advisorById(state.advisorId);
  if (!advisor) return null;
  const busy = state.analyzing || state.writing || council.analyzing || council.writing;
  const canSave = mode === "council" ? Boolean(council.plan) && !council.saved : Boolean(state.plan) && !state.saved;
  const saving = mode === "council" ? council.saving : state.saving;
  const saved = mode === "council" ? council.saved : state.saved;
  const error = mode === "council" ? council.error : mode === "single" ? state.error : null;
  const stripAdvisors = mode === "council" ? council.ids.map((id) => advisorById(id)).filter((item): item is ScaAdvisor => Boolean(item)) : [advisor];
  const stripExtra = mode === "council" && stripAdvisors.length < 2 ? t("sca", "advisorCouncilNeedTwo") : advisorText(advisor, scaTr).lens;

  function openSaved(plan: ScaAdvisorPlan) {
    if (plan.mode === "council") {
      setMode("council");
      council.apply(plan);
    } else {
      setMode("single");
      state.open(plan);
    }
  }

  const picker = (
    <AdvisorPicker
      selected={mode === "council" ? council.ids : state.advisorId}
      onSelect={(id) => {
        if (mode === "council") council.toggle(id);
        else {
          state.choose(id);
          setPickOpen(false);
        }
      }}
      picks={state.picks}
      onSuggest={() => state.suggest()}
      suggesting={state.suggesting}
      disabled={busy}
      sidebar={split}
    />
  );
  const Chevron = generalOpen ? ChevronUp : ChevronDown;

  return (
    <View onLayout={onLayout} style={styles.page}>
      <View style={styles.header}>
        {split ? <AdvisorSeal mark="Mưu" /> : null}
        {split ? <Text style={[advisorStyles.muted, styles.grow]}>{t("sca", "advisorSubtitle")}</Text> : <View style={styles.grow} />}
        {mode === "single" || mode === "council" ? (
          <AdvisorButton
            kind={canSave && !saved ? "seal" : "bronze"}
            Icon={saved ? BookmarkCheck : Bookmark}
            iconColor={saved ? ink.done : undefined}
            busy={saving}
            disabled={!canSave}
            label={t("sca", saved ? "advisorSaved" : "advisorSave")}
            iconOnly={!split}
            onPress={() => (mode === "council" ? council.save() : state.save())}
          />
        ) : null}
        <AdvisorButton kind="bronze" Icon={History} iconOnly={!split} count={state.plans.length} label={t("sca", "advisorHistory")} onPress={() => setHistoryOpen(true)} />
      </View>

      <View accessibilityRole="tablist" accessibilityLabel={t("sca", "tab_counsel")} style={styles.modes}>
        {MODES.map((item) => {
          const on = mode === item.id;
          return (
            <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} onPress={() => setMode(item.id)} style={[styles.mode, split && styles.modeWide, on && styles.modeOn]}>
              <item.Icon size={16} color={on ? parchment.card : parchment.bronzeInk} />
              <Text numberOfLines={1} style={[styles.modeText, split && styles.modeTextWide, on && styles.modeTextOn]}>
                {t("sca", split ? item.label : item.short)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      <View style={styles.body}>
        {split ? (
          <ScrollView style={styles.roster} keyboardShouldPersistTaps="handled">
            {picker}
          </ScrollView>
        ) : null}
        <ScrollView style={styles.grow} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
          {!split ? (
            <View style={styles.strip}>
              <View style={styles.faces}>
                {stripAdvisors.slice(0, 3).map((item, index) => (
                  <View key={item.id} style={index > 0 && styles.overlap}>
                    <AdvisorAvatar advisor={item} size="md" round />
                  </View>
                ))}
              </View>
              <View style={styles.grow}>
                <Text numberOfLines={1} style={styles.stripName}>
                  {stripAdvisors.map((item) => item.name).join(" · ") || "—"}
                </Text>
                <Text numberOfLines={1} style={styles.stripExtra}>
                  {stripExtra}
                </Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => setPickOpen(true)} style={({ pressed }) => [styles.change, pressed && styles.changePressed]}>
                <Text style={styles.changeText}>{t("sca", "advisorChange")}</Text>
              </Pressable>
            </View>
          ) : null}
          <AdvisorUnfurl watch={`${mode}:${mode === "council" ? council.ids.join(",") : state.advisorId}`} style={styles.stack}>
            {mode === "single" ? (
              <>
                <AdvisorSteps
                  key={advisor.id}
                  advisor={advisor}
                  steps={state.steps}
                  notes={state.notes}
                  onNote={state.setNote}
                  onAnalyze={state.analyze}
                  analyzing={state.analyzing}
                  hideHero={!split}
                />
                <AdvisorPlan
                  advisor={advisor}
                  plan={state.plan}
                  onWrite={state.writePlan}
                  writing={state.writing}
                  canWrite={Boolean(state.steps) && !state.analyzing}
                  onSave={state.save}
                  saving={state.saving}
                  saved={state.saved}
                />
              </>
            ) : null}
            {mode === "council" ? (
              <AdvisorCouncilPanel
                ids={council.ids}
                analyses={council.analyses}
                plan={council.plan}
                onAnalyze={council.analyze}
                analyzing={council.analyzing}
                onWrite={council.writePlan}
                writing={council.writing}
                onSave={council.save}
                saving={council.saving}
                saved={council.saved}
                compact={!split}
              />
            ) : null}
            {mode === "prep" ? <AdvisorPrepPanel dossierId={dossier.id} advisorId={state.advisorId} hideHero={!split} /> : null}
            {mode === "after" ? <AdvisorAfterPanel dossierId={dossier.id} advisorId={state.advisorId} hideHero={!split} /> : null}
          </AdvisorUnfurl>
          <View style={styles.general}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: generalOpen }} aria-expanded={generalOpen} onPress={() => setGeneralOpen(!generalOpen)} style={styles.generalHead}>
              <Text style={[advisorStyles.heading, styles.grow]}>{t("sca", "advisorGeneral")}</Text>
              <Chevron size={16} color={parchment.muted} />
            </Pressable>
            {generalOpen ? (
              <View style={styles.generalBody}>
                <CounselPanel analysis={ai.analysis} />
              </View>
            ) : null}
          </View>
        </ScrollView>
      </View>

      {!split ? (
        <ScaSheet open={pickOpen} onClose={() => setPickOpen(false)} title={t("sca", "advisorPick")} description={mode === "council" ? t("sca", "advisorCouncilHint") : undefined} closeOnOutside tone="parchment">
          {picker}
        </ScaSheet>
      ) : null}

      <AdvisorHistorySheet open={historyOpen} onClose={() => setHistoryOpen(false)} plans={state.plans} available={state.historyAvailable} onOpen={openSaved} onDelete={state.remove} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: parchment.bg },
  grow: { flex: 1, minWidth: 0 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: ink.line, backgroundColor: parchment.panel, paddingHorizontal: 8, paddingVertical: 6 },
  modes: { flexDirection: "row", gap: 6, borderBottomWidth: 1, borderBottomColor: ink.line, backgroundColor: ink.soft, paddingHorizontal: 8, paddingVertical: 6 },
  mode: { flex: 1, minWidth: 0, height: 56, alignItems: "center", justifyContent: "center", gap: 2, borderRadius: 4, borderWidth: 1, borderColor: parchment.line, backgroundColor: parchment.panel, paddingHorizontal: 4 },
  modeWide: { height: 40, flexDirection: "row", gap: 6 },
  modeOn: { borderColor: parchment.seal, backgroundColor: parchment.seal },
  modeText: { fontFamily: font.bodySemibold, fontSize: 10, color: parchment.bronzeInk },
  modeTextWide: { fontSize: 14 },
  modeTextOn: { color: parchment.card },
  error: { backgroundColor: ink.tint, paddingHorizontal: 16, paddingVertical: 8, fontFamily: font.body, fontSize: 14, color: parchment.seal },
  body: { flex: 1, flexDirection: "row" },
  roster: { width: 256, flexGrow: 0, borderRightWidth: 1, borderRightColor: ink.line },
  content: { padding: 12, gap: 12 },
  stack: { gap: 12 },
  strip: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 4, borderWidth: 1, borderColor: ink.cardLine, backgroundColor: parchment.card, padding: 8 },
  faces: { flexDirection: "row" },
  overlap: { marginLeft: -8 },
  stripName: { fontFamily: font.bodySemibold, fontSize: 14, color: parchment.ink },
  stripExtra: { fontFamily: font.body, fontSize: 11, color: parchment.muted },
  change: { minHeight: 44, justifyContent: "center", borderRadius: 4, paddingHorizontal: 12 },
  changePressed: { backgroundColor: ink.tint },
  changeText: { fontFamily: font.bodySemibold, fontSize: 14, color: parchment.seal },
  general: { borderRadius: 4, borderWidth: 1, borderColor: ink.cardLine, backgroundColor: parchment.card },
  generalHead: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 },
  generalBody: { paddingHorizontal: 12, paddingBottom: 12 },
});
