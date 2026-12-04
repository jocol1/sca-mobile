import * as Clipboard from "expo-clipboard";
import { Copy, Sparkles } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { advisorById, type ScaAdvisorId } from "@/lib/sca/core/advisors";
import { parseLooseViDate, viDateToIso } from "@/lib/sca/core/historyKind";
import type { ScaMeetingBrief } from "@/lib/sca/core/meetingBrief";
import { scaRequest } from "@/lib/sca/http";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, parchment, tw } from "@/lib/sca/theme";
import { ScaTextInput } from "../ScaTextInput";
import { AdvisorAvatar } from "./AdvisorAvatar";
import { AdvisorButton, AdvisorSeal, AdvisorUnfurl, advisorStyles } from "./theme";

/**
 * `5/12 9:30` → `2026-12-05T09:30`, the value the web's date-time box sends. Anything that is not just a date and
 * an optional time goes as typed, so no words are lost.
 */
function meetingWhen(text: string): string {
  const match = /^\s*(\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?)(?:\s+(\d{1,2})[:h](\d{2})?)?\s*$/.exec(text);
  const day = match ? viDateToIso(parseLooseViDate(match[1]!)) : "";
  if (!match || !day) return text.trim();
  return match[2] ? `${day}T${match[2].padStart(2, "0")}:${match[3] ?? "00"}` : day;
}

export function AdvisorPrepPanel({ dossierId, advisorId, hideHero }: { dossierId: string; advisorId: ScaAdvisorId; hideHero?: boolean }) {
  const { t } = useTranslation();
  const advisor = advisorById(advisorId);
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [location, setLocation] = useState("");
  const [brief, setBrief] = useState<ScaMeetingBrief | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await scaRequest("/api/sca/meeting-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: dossierId, advisorId, title, when: meetingWhen(when), location }),
      });
      const body = (await res.json().catch(() => null)) as { brief?: ScaMeetingBrief; error?: string } | null;
      if (!res.ok || !body?.brief) throw new Error(body?.error || t("sca", "meetPrepBriefFail"));
      setBrief(body.brief);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("sca", "meetPrepBriefFail"));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!brief) return;
    const text = [brief.opening, ...brief.talkPoints, ...brief.avoid.map((item) => t("sca", "prepAvoid").replace("{item}", item)), ...brief.questions]
      .filter(Boolean)
      .join("\n");
    await Clipboard.setStringAsync(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const field = (label: string, value: string, onChange: (next: string) => void, placeholder?: string) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <ScaTextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} minRows={placeholder ? undefined : 1} />
    </View>
  );

  return (
    <View style={styles.box}>
      {hideHero ? (
        <Text style={styles.hint}>{t("sca", "advisorPrepHint")}</Text>
      ) : advisor ? (
        <View style={[advisorStyles.card, styles.hero]}>
          <AdvisorAvatar advisor={advisor} size="lg" round />
          <View style={styles.grow}>
            <Text style={styles.name}>{advisor.name}</Text>
            <Text style={advisorStyles.muted}>{t("sca", "advisorPrepHint")}</Text>
          </View>
        </View>
      ) : null}
      <View style={[advisorStyles.card, styles.form]}>
        {field(t("sca", "advisorPrepTitle"), title, setTitle)}
        {field(t("sca", "advisorPrepWhen"), when, setWhen, "dd/mm/yyyy hh:mm")}
        {field(t("sca", "advisorPrepWhere"), location, setLocation)}
        <AdvisorButton Icon={Sparkles} busy={busy} label={t("sca", busy ? "meetPrepBriefRunning" : "advisorPrepRun")} onPress={() => void run()} />
      </View>
      {brief ? (
        <AdvisorUnfurl watch={brief.opening}>
          <View style={[advisorStyles.card, styles.form]}>
            <View style={styles.briefHead}>
              <AdvisorSeal mark="Sách" size={28} textSize={9} />
              <Text accessibilityRole="header" style={[advisorStyles.title, styles.grow]}>
                {t("sca", "meetPrepBrief")}
              </Text>
              <AdvisorButton kind="bronze" Icon={Copy} label={t("sca", copied ? "meetPrepCopied" : "meetPrepCopy")} onPress={() => void copy()} />
            </View>
            {brief.opening ? <Text style={styles.text}>{brief.opening}</Text> : null}
            {brief.talkPoints.map((item) => (
              <View key={item} style={styles.bulletRow}>
                <View style={styles.dot} />
                <Text style={[styles.text, styles.grow]}>{item}</Text>
              </View>
            ))}
            {brief.avoid.length ? (
              <View style={styles.avoid}>
                <Text style={styles.avoidTitle}>{t("sca", "advisorPlanAvoid")}</Text>
                {brief.avoid.map((item) => (
                  <Text key={item} style={styles.avoidText}>
                    {item}
                  </Text>
                ))}
              </View>
            ) : null}
            {brief.questions.map((item, index) => (
              <Text key={item} style={styles.text}>
                {index + 1}. {item}
              </Text>
            ))}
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
  field: { gap: 4 },
  label: { fontFamily: font.bodySemibold, fontSize: 13, color: parchment.ink },
  briefHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  text: { fontFamily: font.body, fontSize: 14, lineHeight: 24, color: tw.slate800 },
  bulletRow: { flexDirection: "row", gap: 8 },
  dot: { marginTop: 9, height: 6, width: 6, borderRadius: 3, backgroundColor: "#3b82f6" },
  avoid: { borderRadius: 8, borderWidth: 1, borderColor: "#ffe4e6", backgroundColor: tw.rose50, paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
  avoidTitle: { fontFamily: font.bodySemibold, fontSize: 11, color: "#9f1239" },
  avoidText: { fontFamily: font.body, fontSize: 14, color: "#4c0519" },
  error: { fontFamily: font.body, fontSize: 14, color: tw.rose700 },
});
