import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { phoneFromSourceRow, splitSourceKey } from "@/lib/sca/core/fromDirectory";
import { scaRequest } from "@/lib/sca/http";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaTextInput } from "../ScaTextInput";

type SourceCandidate = { source: string; source_ref: string; full_name: string; company?: string | null; job_title?: string | null };

/**
 * Phone from Contact Sources: "Chọn từ Nguồn" opens a list to search and pick the contact (nothing is matched by
 * itself — namesakes are common). A person made from a Source contact can also read its own number directly.
 */
export function PhoneFromSource({
  sourceKey,
  lookupName,
  disabled,
  onPhone,
}: {
  sourceKey: string | null | undefined;
  lookupName: string;
  disabled?: boolean;
  onPhone: (phone: string) => void;
}) {
  const { t } = useTranslation();
  const split = sourceKey ? splitSourceKey(sourceKey) : null;
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<SourceCandidate[]>([]);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState(lookupName);

  async function phoneOf(source: string, sourceRef: string) {
    setBusy(true);
    setHint(null);
    try {
      const res = await scaRequest(`/api/smart-contact-ai/contacts/${source}/${encodeURIComponent(sourceRef)}`);
      const body = (await res.json().catch(() => null)) as { row?: { phone?: string | null; phone_landline?: string | null }; error?: string } | null;
      if (!res.ok) throw new Error(body?.error || t("sca", "phoneFromSourceFail"));
      const phone = phoneFromSourceRow(body?.row);
      if (!phone) {
        setHint(t("sca", "phoneFromSourceEmpty"));
        return;
      }
      onPhone(phone);
      setCandidates([]);
      setPicking(false);
      setHint(t("sca", "phoneFromSourceOk"));
    } catch (err) {
      setHint(err instanceof Error ? err.message : t("sca", "phoneFromSourceFail"));
    } finally {
      setBusy(false);
    }
  }

  async function search(text: string) {
    const words = text.trim();
    if (words.length < 2) return;
    setBusy(true);
    setHint(null);
    setCandidates([]);
    try {
      const res = await scaRequest("/api/sca/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: words }),
      });
      const body = (await res.json().catch(() => null)) as { hits?: SourceCandidate[]; error?: string } | null;
      if (!res.ok) throw new Error(body?.error || t("sca", "phoneFromSourceFail"));
      const hits = (body?.hits ?? []).slice(0, 8);
      setCandidates(hits);
      if (hits.length === 0) setHint(t("sca", "phoneFromSourceNone"));
    } catch (err) {
      setHint(err instanceof Error ? err.message : t("sca", "phoneFromSourceFail"));
    } finally {
      setBusy(false);
    }
  }

  function togglePicker() {
    const next = !picking;
    setPicking(next);
    setHint(null);
    if (next) void search(query);
    else setCandidates([]);
  }

  const link = (label: string, onPress: () => void, expanded?: boolean) => (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} disabled={disabled || busy} onPress={onPress} hitSlop={10}>
      <Text style={[styles.link, (disabled || busy) && styles.off]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={styles.box}>
      <View style={styles.links}>
        {link(t("sca", "phoneFromSourcePick"), togglePicker, picking)}
        {split ? link(t("sca", "phoneFromSource"), () => void phoneOf(split.source, split.source_ref)) : null}
        {busy ? <Text style={styles.hint}>{t("sca", "phoneFromSourceRunning")}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      {picking ? (
        <View style={styles.picker}>
          <ScaTextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => void search(query)}
            returnKeyType="search"
            placeholder={t("sca", "phoneFromSourcePh")}
            accessibilityLabel={t("sca", "phoneFromSourcePh")}
          />
          {candidates.map((item) => (
            <Pressable
              key={`${item.source}:${item.source_ref}`}
              accessibilityRole="button"
              disabled={disabled || busy}
              onPress={() => void phoneOf(item.source, item.source_ref)}
              style={({ pressed }) => [styles.candidate, pressed && styles.candidatePressed]}
            >
              <Text style={styles.candidateText}>
                <Text style={styles.candidateName}>{item.full_name}</Text>
                {[item.job_title, item.company].filter(Boolean).length ? ` · ${[item.job_title, item.company].filter(Boolean).join(", ")}` : ""}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  links: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 4, paddingVertical: 4 },
  link: { fontFamily: font.medium, fontSize: 12, color: tw.blue800 },
  off: { opacity: 0.5 },
  hint: { fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  picker: { gap: 6, borderWidth: 1, borderColor: tw.slate200, borderRadius: radius.xl, backgroundColor: tw.slate50, padding: 8 },
  candidate: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderColor: tw.slate200, borderRadius: radius.lg, backgroundColor: tw.white, paddingHorizontal: 10, paddingVertical: 6 },
  candidatePressed: { backgroundColor: tw.blue50 },
  candidateText: { fontFamily: font.regular, fontSize: 12, color: tw.slate700 },
  candidateName: { fontFamily: font.semibold, color: tw.slate900 },
});
