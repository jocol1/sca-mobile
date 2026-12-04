import { useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SCA_DOSSIERS_KEY } from "@/hooks/sca/useScaDossierList";
import { keepFavorite } from "@/hooks/sca/useScaFavorite";
import { SCA_ADVISOR_HAPPENED_MAX, type ScaAdvisorAfter } from "@/lib/sca/core/advisorCounsel";
import { advisorById, type ScaAdvisorId } from "@/lib/sca/core/advisors";
import { scaRequest } from "@/lib/sca/http";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, parchment, tw } from "@/lib/sca/theme";
import type { ScaDossier } from "@/lib/sca/types";
import { ScaTextInput } from "../ScaTextInput";
import { AdvisorAvatar } from "./AdvisorAvatar";
import { AdvisorButton, AdvisorSeal, AdvisorUnfurl, advisorStyles } from "./theme";

export function AdvisorAfterPanel({ dossierId, advisorId, hideHero }: { dossierId: string; advisorId: ScaAdvisorId; hideHero?: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const advisor = advisorById(advisorId);
  const [happened, setHappened] = useState("");
  const [after, setAfter] = useState<ScaAdvisorAfter | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const post = (body: Record<string, unknown>) =>
    scaRequest("/api/sca/advisor/after", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: dossierId, advisorId, ...body }),
    });

  async function run() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await post({ happened });
      const body = (await res.json().catch(() => null)) as { after?: ScaAdvisorAfter; error?: string } | null;
      if (!res.ok || !body?.after) throw new Error(body?.error || t("sca", "advisorAfterFail"));
      setAfter(body.after);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("sca", "advisorAfterFail"));
    } finally {
      setBusy(false);
    }
  }

  async function saveHistory() {
    if (!after) return;
    setSaving(true);
    setError(null);
    try {
      const res = await post({ saveHistory: true, historyLine: after.historyLine || after.summary });
      const body = (await res.json().catch(() => null)) as { dossier?: ScaDossier; error?: string } | null;
      if (!res.ok || body?.error) throw new Error(body?.error || t("sca", "advisorAfterFail"));
      const dossier = body?.dossier;
      if (dossier) queryClient.setQueryData<ScaDossier[]>(SCA_DOSSIERS_KEY, (list) => list?.map((row) => (row.id === dossier.id ? keepFavorite(dossier, row) : row)));
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("sca", "advisorAfterFail"));
    } finally {
      setSaving(false);
    }
  }

  const block = (mark: string, title: string, items: string[], textSize = 9) => (
    <View style={advisorStyles.box}>
      <View style={styles.blockHead}>
        <AdvisorSeal mark={mark} size={24} textSize={textSize} />
        <Text accessibilityRole="header" style={advisorStyles.heading}>
          {title}
        </Text>
      </View>
      {items.map((item) => (
        <Text key={item} style={styles.text}>
          {item}
        </Text>
      ))}
    </View>
  );

  return (
    <View style={styles.box}>
      {hideHero ? (
        <Text style={styles.hint}>{t("sca", "advisorAfterHint")}</Text>
      ) : advisor ? (
        <View style={[advisorStyles.card, styles.hero]}>
          <AdvisorAvatar advisor={advisor} size="lg" round />
          <View style={styles.grow}>
            <Text style={styles.name}>{advisor.name}</Text>
            <Text style={advisorStyles.muted}>{t("sca", "advisorAfterHint")}</Text>
          </View>
        </View>
      ) : null}
      <View style={[advisorStyles.card, styles.form]}>
        <Text style={styles.label}>{t("sca", "advisorAfterHappened")}</Text>
        <ScaTextInput accessibilityLabel={t("sca", "advisorAfterHappened")} value={happened} onChangeText={setHappened} minRows={4} maxLength={SCA_ADVISOR_HAPPENED_MAX} />
        <AdvisorButton Icon={Sparkles} busy={busy} disabled={!happened.trim()} label={t("sca", busy ? "advisorAfterRunning" : "advisorAfterRun")} onPress={() => void run()} />
      </View>
      {after ? (
        <AdvisorUnfurl watch={after.summary}>
          <View style={[advisorStyles.card, styles.form]}>
            {after.summary ? block("Ấn", t("sca", "advisorAfterSummary"), [after.summary]) : null}
            {after.learned.length ? block("Học", t("sca", "advisorAfterLearned"), after.learned) : null}
            {after.next.length ? block("Bước", t("sca", "advisorAfterNext"), after.next, 8) : null}
            <AdvisorButton kind="bronze" busy={saving} disabled={saved} label={t("sca", saved ? "advisorAfterSaved" : "advisorAfterSaveHistory")} onPress={() => void saveHistory()} />
          </View>
        </AdvisorUnfurl>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  hint: { fontFamily: font.body, fontSize: 13, color: tw.slate600 },
  hero: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  name: { fontFamily: font.bodySemibold, fontSize: 14, color: parchment.ink },
  form: { gap: 8 },
  label: { fontFamily: font.bodySemibold, fontSize: 13, color: parchment.ink },
  blockHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  text: { fontFamily: font.body, fontSize: 14, lineHeight: 24, color: tw.slate800 },
  error: { fontFamily: font.body, fontSize: 14, color: tw.rose700 },
});
