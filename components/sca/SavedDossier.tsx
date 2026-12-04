import { useQueryClient } from "@tanstack/react-query";
import { FolderInput, Sparkles } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useMdUp } from "@/hooks/sca/useMdUp";
import { useScaAnalysis } from "@/hooks/sca/useScaAnalysis";
import { SCA_DOSSIERS_KEY } from "@/hooks/sca/useScaDossierList";
import { useScaFavorite } from "@/hooks/sca/useScaFavorite";
import { useScaInlineSave } from "@/hooks/sca/useScaInlineSave";
import { useScaLibrary } from "@/hooks/sca/useScaLibrary";
import { demoteToSource } from "@/lib/sca/client/demoteToSource";
import { SCA_SOURCES_SCREEN } from "@/lib/sca/features";
import { scaAlert, scaConfirm } from "@/lib/sca/confirm";
import { SCA_RETIRED_KEYS, SCA_REVIEW_TABS, SCA_TAB_MODE } from "@/lib/sca/constants";
import { editFieldAt, inlineRows } from "@/lib/sca/core/inlineEdit";
import { tabForField } from "@/lib/sca/core/parseDraft";
import { tabAfterLibraryAnalyze } from "@/lib/sca/core/strategyPlan";
import { dossierHeadline, dossierMeta, dossierSubtitle } from "@/lib/sca/core/person";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaAiAnalysis, ScaDossier, ScaTabId } from "@/lib/sca/types";
import { AnalysisReviewSheet } from "./AnalysisReviewSheet";
import { AnalyzeChoiceSheet } from "./AnalyzeChoiceSheet";
import { FavoriteStar } from "./FavoriteStar";
import { InlineFieldRow } from "./inline/InlineFieldRow";
import { AdvisorPanel } from "./panels/AdvisorPanel";
import { HistoryPanel } from "./panels/HistoryPanel";
import { LibraryPanel } from "./panels/LibraryPanel";
import { MotivePanel } from "./panels/MotivePanel";
import { RelationsPanel } from "./panels/RelationsPanel";
import { StrategyPanel } from "./panels/StrategyPanel";
import { PortraitStrip } from "./PortraitStrip";
import { ProfileTab } from "./ProfileTab";
import { PsychInbox } from "./PsychInbox";
import { ScaDossierShell } from "./ScaDossierShell";
import { AiProposalList } from "./tabs/AiProposalList";

/** The query cache is the source of truth, so a save needs no local copy. */
const keptInCache = () => {};

/** Every section of the web dossier has its screen. */
const PORTED: ReadonlySet<ScaTabId> = new Set<ScaTabId>(["profile", "history", "personality", "motive", "relations", "strategy", "counsel", "library"]);
const PORTED_TABS = SCA_REVIEW_TABS.filter((id) => PORTED.has(id));

/** One person: header, section nav and the section's content. */
export function SavedDossier({ dossier, onBack }: { dossier: ScaDossier; onBack: () => void }) {
  const { t } = useTranslation();
  const mdUp = useMdUp();
  const queryClient = useQueryClient();
  const ai = useScaAnalysis(dossier.id, keptInCache);
  const inline = useScaInlineSave(dossier, keptInCache);
  const library = useScaLibrary(dossier.id);
  const favorite = useScaFavorite();
  const [tab, setTab] = useState<ScaTabId>("profile");
  const [demoting, setDemoting] = useState(false);
  /** A new key remounts the sheet fresh each opening. */
  const [analyzeSheet, setAnalyzeSheet] = useState({ open: false, key: 0 });
  /** Result of analysing picked documents, shown before anything is kept. */
  const [review, setReview] = useState<{ analysis: ScaAiAnalysis; documents: number } | null>(null);
  /** Raised to open the library on its life-events pane. */
  const [eventsFocus, setEventsFocus] = useState(0);
  const headline = dossierHeadline(dossier);
  const meta = dossierMeta(dossier);
  const proposals = ai.analysis?.proposals ?? [];
  const aiError = !ai.available ? t("sca", "aiNoColumn") : (ai.analyzeError ?? ai.decideError);
  const error = inline.error ?? favorite.error ?? ai.decideError;
  const portrait = dossier.fields.find((field) => field.key === "portrait")?.value ?? "";
  const openAnalyze = () => setAnalyzeSheet((current) => ({ open: true, key: current.key + 1 }));

  // Counted over all eight sections, so "Mức hoàn thiện" matches the web even before every tab has a screen.
  const done = (id: ScaTabId) =>
    id === "library"
      ? library.items.length
      : SCA_TAB_MODE[id] === "auto"
        ? ai.analysis
          ? 1
          : 0
        : dossier.fields.filter((field) => field.value.trim() && tabForField(field.key) === id && !SCA_RETIRED_KEYS.has(field.key)).length;
  const percent = Math.round((SCA_REVIEW_TABS.filter((id) => done(id) > 0).length / SCA_REVIEW_TABS.length) * 100);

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

  async function applyReview(analysis: ScaAiAnalysis, accept: string[]) {
    // The ticked proposals go straight into the fields; then open the tab the first of them filled.
    const ok = await ai.keepAnalysis(analysis, accept);
    if (!ok) return false;
    setReview(null);
    const accepted = analysis.proposals.filter((proposal) => accept.includes(proposal.id));
    const events = accepted.some((proposal) => proposal.key === "life_event");
    if (events) setEventsFocus((n) => n + 1);
    const first = accepted[0];
    const next = events ? "library" : first ? tabForField(first.key) : tabAfterLibraryAnalyze({ ...analysis, proposals: [] });
    if (next && PORTED.has(next)) setTab(next);
    return true;
  }

  function panel() {
    const banner = error ? (
      <Text accessibilityRole="alert" style={styles.error}>
        {error}
      </Text>
    ) : null;

    if (tab === "personality") {
      const rows = inlineRows(dossier.fields, tab);
      // "Xu hướng quan hệ" (psych_shift) lives in the history tab, not here.
      const keys = [...new Set(rows.map((row) => row.key))].filter((key) => key !== "psych_shift");
      return (
        <>
          {banner}
          <PsychInbox
            items={keys.map((key) => ({
              key,
              filled: rows.some((row) => row.key === key && row.value.trim() !== ""),
              hasAi: proposals.some((proposal) => proposal.key === key),
            }))}
            renderDetail={(key) => (
              <View style={styles.detail}>
                <AiProposalList tab="personality" fieldKey={key} proposals={proposals} busy={ai.deciding} onAccept={ai.accept} onReject={ai.reject} />
                {rows
                  .filter((row) => row.key === key)
                  .map((row) => (
                    <InlineFieldRow key={`${row.key}-${row.index ?? "new"}`} row={row} saving={inline.saving} onSave={(value) => inline.save(editFieldAt(dossier.fields, row, value))} />
                  ))}
              </View>
            )}
          />
        </>
      );
    }

    const shared = { dossier, headline, ai, inline, onTab: setTab };
    // These sections fill the pane and scroll by themselves.
    if (tab === "history") {
      return (
        <>
          {banner}
          <HistoryPanel {...shared} />
        </>
      );
    }
    if (tab === "library") {
      return (
        <>
          {banner}
          <LibraryPanel
            key={eventsFocus}
            {...shared}
            eventsFocus={eventsFocus}
            onAnalyze={(itemIds) => ai.analyze("", { itemIds, preview: true, onSuccess: (state) => state.analysis && setReview({ analysis: state.analysis, documents: itemIds.length }) })}
          />
        </>
      );
    }
    if (tab === "counsel") {
      return (
        <>
          {banner}
          <AdvisorPanel key={dossier.id} {...shared} />
        </>
      );
    }
    if (tab === "relations") {
      return (
        <>
          {banner}
          <RelationsPanel key={dossier.id} {...shared} />
        </>
      );
    }
    if (tab === "strategy") {
      return (
        <>
          {banner}
          <StrategyPanel {...shared} />
        </>
      );
    }
    if (tab === "motive") {
      return (
        <>
          {banner}
          <MotivePanel {...shared} />
        </>
      );
    }

    return (
      <>
        {banner}
        <ProfileTab dossier={dossier} analysis={ai.analysis} saving={inline.saving} onSaveFields={inline.save} onAnalyze={openAnalyze} />
      </>
    );
  }

  const actions = (
    <>
      <FavoriteStar on={dossier.isFavorite === true} onToggle={() => void favorite.toggle(dossier)} size={36} />
      {SCA_SOURCES_SCREEN ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={demoting ? t("sca", "demoting") : t("sca", "demoteToSource")}
          disabled={demoting}
          onPress={() => void demote()}
          hitSlop={4}
          style={({ pressed }) => [styles.demote, mdUp && styles.buttonWide, pressed && styles.pressed]}
        >
          {demoting ? <ActivityIndicator size="small" color={tw.slate700} /> : <FolderInput size={16} color={tw.slate700} />}
          {mdUp ? <Text style={styles.demoteText}>{demoting ? t("sca", "demoting") : t("sca", "demoteShort")}</Text> : null}
        </Pressable>
      ) : null}
      {tab === "profile" ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ai.analyzing ? t("sca", "aiAnalyzing") : t("sca", "aiActions")}
          accessibilityState={{ disabled: ai.analyzing || !ai.available }}
          disabled={ai.analyzing || !ai.available}
          onPress={openAnalyze}
          hitSlop={4}
          style={[styles.ai, mdUp && styles.buttonWide, (ai.analyzing || !ai.available) && styles.off]}
        >
          {ai.analyzing ? <ActivityIndicator size="small" color={tw.white} /> : <Sparkles size={16} color={tw.white} />}
          {mdUp ? <Text style={styles.aiText}>{ai.analyzing ? t("sca", "aiAnalyzing") : t("sca", "aiActions")}</Text> : null}
        </Pressable>
      )}
    </>
  );

  return (
    <>
      <ScaDossierShell
        tabs={PORTED_TABS.map((id) => ({ id, done: done(id) }))}
        tab={tab}
        onTab={setTab}
        percent={percent}
        onBack={onBack}
        title={tab === "profile" ? t("sca", "tab_profile") : headline}
        subtitle={tab === "profile" ? headline : aiError || dossierSubtitle(meta) || meta.phone || t("sca", "onePerson")}
        actions={actions}
        banner={
          tab === "profile" ? undefined : (
            <PortraitStrip
              compact
              value={portrait}
              hintText={[meta.title, meta.sector].filter(Boolean).join(" ")}
              onSave={(next) => {
                const index = dossier.fields.findIndex((field) => field.key === "portrait");
                void inline.save(editFieldAt(dossier.fields, { key: "portrait", index: index >= 0 ? index : null }, next));
              }}
            />
          )
        }
      >
        {panel()}
      </ScaDossierShell>
      {review ? (
        <AnalysisReviewSheet
          key={review.analysis.generatedAt}
          analysis={review.analysis}
          documents={review.documents}
          onDiscard={() => setReview(null)}
          onApply={applyReview}
        />
      ) : null}
      <AnalyzeChoiceSheet
        key={analyzeSheet.key}
        open={analyzeSheet.open}
        onClose={() => setAnalyzeSheet((current) => ({ ...current, open: false }))}
        busy={ai.analyzing}
        error={ai.analyzeError}
        onAnalyze={(extra) => ai.analyze(extra, { onSuccess: () => setAnalyzeSheet((current) => ({ ...current, open: false })) })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  demote: { minHeight: 36, minWidth: 36, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  buttonWide: { minHeight: 44, paddingHorizontal: 12 },
  demoteText: { fontFamily: font.medium, fontSize: 14, color: tw.slate700 },
  ai: { minHeight: 36, minWidth: 36, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: radius.xl, backgroundColor: tw.slate700 },
  aiText: { fontFamily: font.semibold, fontSize: 14, color: tw.white },
  off: { opacity: 0.5 },
  pressed: { backgroundColor: tw.blue50 },
  detail: { gap: 12 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
});
