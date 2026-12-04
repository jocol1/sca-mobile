import { useQuery } from "@tanstack/react-query";
import { Check, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import type { CleanupPerson, CleanupPlan } from "@/lib/sca/core/networkCleanup";
import type { NetworkMergeTarget } from "@/lib/sca/core/networkMerge";
import { scaRequest } from "@/lib/sca/http";
import { scaErrorText } from "@/lib/sca/i18n/scaText";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { CheckMark } from "../CheckBox";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";

export type CleanupCandidate = { target: NetworkMergeTarget; label: string; group: "network" | "mentioned"; detail?: string };
export type CleanupChoice = {
  merges: { keep: NetworkMergeTarget; drops: NetworkMergeTarget[] }[];
  junk: NetworkMergeTarget[];
};

/**
 * "AI gộp & dọn": everyone on the network and in the mentioned list goes to the AI; it proposes who is the same person
 * and which lines are not a person. Every proposal starts ticked; nothing changes until "Áp dụng".
 * Mount with a new key each time it opens, so the AI is asked afresh.
 */
export function CleanupSheet({
  open,
  run,
  onClose,
  people,
  onApply,
}: {
  open: boolean;
  /** Which opening this is. */
  run: number;
  onClose: () => void;
  people: CleanupCandidate[];
  onApply: (choice: CleanupChoice) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  // N1… for the network, M1… for mentioned: what the AI reads, mapped back to the real rows on apply.
  let n = 0;
  let m = 0;
  const rows: (CleanupPerson & { candidate: CleanupCandidate })[] = people.map((person) => ({
    id: person.group === "network" ? `N${++n}` : `M${++m}`,
    group: person.group,
    label: person.label,
    detail: person.detail,
    candidate: person,
  }));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const asked = rows.map(({ id, group, label, detail }) => ({ id, group, label, detail }));

  const query = useQuery({
    queryKey: ["sca", "networkCleanup", run, JSON.stringify(asked)],
    enabled: open,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const response = await scaRequest("/api/sca/network-cleanup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ people: asked }) });
      const body = (await response.json().catch(() => null)) as (CleanupPlan & { error?: string }) | null;
      if (!response.ok || !body || !Array.isArray(body.merges)) throw new Error(scaErrorText(body?.error, "errorGeneric"));
      return body;
    },
  });
  const plan = query.data;
  const merges = (plan?.merges ?? []).filter((group) => byId.has(group.keep) && group.drops.every((id) => byId.has(id)));
  const junk = (plan?.junk ?? []).filter((row) => byId.has(row.id));
  const picked = merges.filter((group) => !off.has(`m:${group.keep}`)).length + junk.filter((row) => !off.has(`j:${row.id}`)).length;

  const toggle = (key: string) =>
    setOff((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  async function apply() {
    setBusy(true);
    const ok = await onApply({
      merges: merges
        .filter((group) => !off.has(`m:${group.keep}`))
        .map((group) => ({ keep: byId.get(group.keep)!.candidate.target, drops: group.drops.map((id) => byId.get(id)!.candidate.target) })),
      junk: junk.filter((row) => !off.has(`j:${row.id}`)).map((row) => byId.get(row.id)!.candidate.target),
    });
    setBusy(false);
    if (ok) onClose();
  }

  const tag = (id: string) => (byId.get(id)?.group === "network" ? <Text style={styles.tag}>{t("sca", "cleanupNetwork")}</Text> : null);

  const row = (key: string, danger: boolean, label: string, children: React.ReactNode) => {
    const on = !off.has(key);
    return (
      <Pressable
        key={key}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked: on }}
        aria-checked={on}
        onPress={() => toggle(key)}
        style={[styles.item, on ? (danger ? styles.itemJunk : styles.itemMerge) : styles.itemOff]}
      >
        <CheckMark checked={on} />
        <View style={styles.grow}>{children}</View>
      </Pressable>
    );
  };

  return (
    <ScaSheet open={open} onClose={onClose} title={t("sca", "cleanupTitle")} description={t("sca", "cleanupHint")} size="wide">
      <View style={styles.sheet}>
        {query.isFetching ? (
          <View style={styles.loading}>
            <ActivityIndicator size="small" color={tw.slate600} />
            <Text style={styles.note}>{t("sca", "cleanupReading").replace("{n}", String(rows.length))}</Text>
          </View>
        ) : null}
        {query.error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {query.error.message}
          </Text>
        ) : null}
        {plan && merges.length === 0 && junk.length === 0 ? <Text style={styles.note}>{t("sca", "cleanupNothing")}</Text> : null}

        {merges.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.heading}>{t("sca", "cleanupMerges").replace("{n}", String(merges.length))}</Text>
            {merges.map((group) =>
              row(
                `m:${group.keep}`,
                false,
                `${t("sca", "cleanupKeep")} ${byId.get(group.keep)!.label}`,
                <>
                  <View style={styles.line}>
                    <Check size={14} color="#059669" />
                    <Text style={styles.name}>
                      {t("sca", "cleanupKeep")} {byId.get(group.keep)!.label}
                    </Text>
                    {tag(group.keep)}
                  </View>
                  <Text style={styles.merged}>
                    {t("sca", "cleanupMergeIn")} {group.drops.map((id) => byId.get(id)!.label).join(" · ")}
                  </Text>
                  {group.reason ? <Text style={styles.reason}>{group.reason}</Text> : null}
                </>,
              ),
            )}
          </View>
        ) : null}

        {junk.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.heading}>{t("sca", "cleanupJunk").replace("{n}", String(junk.length))}</Text>
            {junk.map((item) =>
              row(
                `j:${item.id}`,
                true,
                byId.get(item.id)!.label,
                <>
                  <View style={styles.line}>
                    <Trash2 size={14} color="#e11d48" />
                    <Text style={styles.name}>{byId.get(item.id)!.label}</Text>
                    {tag(item.id)}
                  </View>
                  {item.reason ? <Text style={styles.reason}>{item.reason}</Text> : null}
                </>,
              ),
            )}
          </View>
        ) : null}

        <View style={styles.actions}>
          <ScaButton kind="ghost" disabled={busy} label={t("sca", "inlineCancel")} onPress={onClose} />
          <ScaButton busy={busy} disabled={query.isFetching || picked === 0} label={t("sca", "cleanupApply").replace("{n}", String(picked))} onPress={() => void apply()} />
        </View>
      </View>
    </ScaSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: 16 },
  grow: { flex: 1, minWidth: 0 },
  loading: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 24 },
  note: { flexShrink: 1, fontFamily: font.regular, fontSize: 14, color: tw.slate600 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
  section: { gap: 8 },
  heading: { fontFamily: font.bold, fontSize: 13, textTransform: "uppercase", color: tw.slate500 },
  item: { flexDirection: "row", gap: 12, borderRadius: radius.xl, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  itemMerge: { borderColor: tw.blue100, backgroundColor: tw.blue50 },
  itemJunk: { borderColor: tw.rose200, backgroundColor: tw.rose50 },
  itemOff: { borderColor: tw.slate200, backgroundColor: tw.white, opacity: 0.7 },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  name: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14, color: tw.slate900 },
  tag: { overflow: "hidden", borderRadius: radius.full, backgroundColor: tw.blue100, paddingHorizontal: 6, paddingVertical: 1, fontFamily: font.semibold, fontSize: 10, color: tw.blue800 },
  merged: { marginTop: 2, fontFamily: font.regular, fontSize: 14, color: tw.slate600 },
  reason: { marginTop: 2, fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
