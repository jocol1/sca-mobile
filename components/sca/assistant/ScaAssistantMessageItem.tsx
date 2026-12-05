import { Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowUpRight, SearchCheck } from "lucide-react-native";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { SCA_INTENTS, type ScaIntent } from "@/lib/sca/core/intent";
import { dossierHeadline, dossierListNames, dossierMeta } from "@/lib/sca/core/person";
import { sourceHitKey, type ScaSourceHit } from "@/lib/sca/core/search";
import type { ScaAssistantMessage } from "@/hooks/sca/useScaAssistant";
import type { ScaDossier } from "@/lib/sca/types";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaPeopleGroup, type ScaPeopleRow } from "./ScaAssistantPeople";

type ScaAssistantMessageItemProps = {
  message: ScaAssistantMessage;
  onOpenPerson: (dossier: ScaDossier) => void;
  onOpenSource: (hit: ScaSourceHit) => void;
  /** Open a dossier by id (after "Thêm vào Smart"). */
  onOpenSmart: (dossierId: string) => void;
  /** "Thêm vào Smart" on a Contact Sources card. */
  onAddToSmart: (hit: ScaSourceHit) => void;
  /** Search the other place; undefined while busy. */
  onExpand?: () => void;
  /** Answer the same words as another intent; undefined while busy. */
  onRerun?: (intent: ScaIntent) => void;
};

/** Web `ScaAssistantMessageItem`. Write proposals show what the agent prepared; the app has no route to run them. */
export function ScaAssistantMessageItem({ message, onOpenPerson, onOpenSource, onOpenSmart, onAddToSmart, onExpand, onRerun }: ScaAssistantMessageItemProps) {
  const { t } = useTranslation();
  if (message.role === "user") {
    return (
      <View style={styles.userRow}>
        <Text selectable style={styles.userBubble}>
          {message.text}
        </Text>
      </View>
    );
  }
  const people = message.people ?? [];
  const sources = message.sources ?? [];
  const proposals = [...(message.proposal ? [message.proposal] : []), ...(message.proposals ?? [])];
  const peopleRows: ScaPeopleRow[] = people.map((dossier) => {
    const names = dossierListNames(dossier);
    const meta = dossierMeta(dossier);
    return {
      key: dossier.id,
      name: names.primary || dossierHeadline(dossier),
      detail: [names.secondary, meta.title, meta.company].filter(Boolean).join(" · "),
      reason: message.reasons?.[dossier.id],
      onOpen: () => onOpenPerson(dossier),
    };
  });
  const sourceRows: ScaPeopleRow[] = sources.map((hit) => {
    const move = message.moved?.[sourceHitKey(hit)];
    return {
      key: sourceHitKey(hit),
      name: hit.nickname && hit.nickname !== hit.full_name ? `${hit.nickname} (${hit.full_name})` : hit.full_name,
      detail: [hit.job_title, hit.company, hit.city].filter(Boolean).join(" · "),
      onOpen: () => onOpenSource(hit),
      action: {
        label: t("sca", "chatAddToSmart"),
        doneLabel: t("sca", "chatAddedToSmart"),
        icon: ArrowUpRight,
        move,
        onRun: () => onAddToSmart(hit),
        onOpenDone: move && "to" in move && move.to === "smart" ? () => onOpenSmart(move.dossierId) : undefined,
      },
    };
  });
  return (
    <View style={styles.assistantRow}>
      {message.text ? (
        <Text selectable style={[styles.assistantBubble, message.error && styles.errorBubble]}>
          {message.text}
        </Text>
      ) : null}
      {proposals.map((proposal, index) => (
        <View key={`${proposal.tool}-${index}`} style={styles.proposal}>
          <Text style={styles.proposalText}>{proposal.preview}</Text>
          <Text style={styles.proposalNote}>{t("sca", "assistantProposalAppOnly")}</Text>
        </View>
      ))}
      <ScaPeopleGroup title={t("sca", "searchGroupSca")} tone="sca" rows={peopleRows} />
      <ScaPeopleGroup title={t("sca", "searchGroupSources")} tone="source" rows={sourceRows} />
      {message.expand ? (
        <Pressable disabled={!onExpand} onPress={onExpand} style={[styles.expand, !onExpand && styles.dim]}>
          <SearchCheck size={14} color={tw.blue700} />
          <Text style={styles.expandText}>{t("sca", `searchExpandTo_${message.expand.to}`)}</Text>
        </Pressable>
      ) : null}
      {message.intent && message.query ? (
        <View style={styles.intentLine}>
          <Text style={styles.intentText}>
            {t("sca", "intentUnderstood")} <Text style={styles.intentStrong}>{t("sca", `intent_${message.intent}`)}</Text> · {t("sca", "intentSwitch")}
          </Text>
          {SCA_INTENTS.filter((intent) => intent !== message.intent).map((intent) => (
            <Pressable key={intent} disabled={!onRerun} onPress={() => onRerun?.(intent)} hitSlop={6} style={[styles.intentBtn, !onRerun && styles.dim]}>
              <Text style={styles.intentBtnText}>{t("sca", `intent_${intent}`)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  userRow: { alignItems: "flex-end" },
  userBubble: {
    maxWidth: "85%",
    borderRadius: radius.x2,
    borderBottomRightRadius: 6,
    backgroundColor: tw.blue600,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontFamily: font.body,
    fontSize: 14,
    lineHeight: 24,
    color: tw.white,
    overflow: "hidden",
  },
  assistantRow: { alignItems: "flex-start", gap: 8 },
  assistantBubble: {
    maxWidth: "92%",
    borderRadius: radius.x2,
    borderBottomLeftRadius: 6,
    backgroundColor: tw.slate100,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontFamily: font.body,
    fontSize: 14,
    lineHeight: 24,
    color: tw.slate800,
    overflow: "hidden",
  },
  errorBubble: { borderWidth: 1, borderColor: "#fecaca", backgroundColor: tw.red50, color: "#991b1b" },
  proposal: { width: "100%", borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, padding: 12, gap: 4 },
  proposalText: { fontFamily: font.bodyMedium, fontSize: 14, color: tw.slate900 },
  proposalNote: { fontFamily: font.body, fontSize: 12, color: tw.slate500 },
  expand: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: tw.blue200,
    backgroundColor: tw.white,
    paddingHorizontal: 12,
  },
  expandText: { fontFamily: font.semibold, fontSize: 12, color: tw.blue700 },
  dim: { opacity: 0.5 },
  intentLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, paddingHorizontal: 4 },
  intentText: { fontFamily: font.regular, fontSize: 11, color: tw.slate400 },
  intentStrong: { fontFamily: font.semibold, color: tw.slate500 },
  intentBtn: { borderRadius: radius.full, paddingHorizontal: 6, paddingVertical: 2 },
  intentBtnText: { fontFamily: font.semibold, fontSize: 11, color: tw.blue600 },
});
