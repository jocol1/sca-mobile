import { Check, ExternalLink, Gem, Layers, MessageSquareQuote, PencilLine, Phone, Sparkles, User, type LucideIcon } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SCA_NETWORK_INFO_MAX, SCA_NETWORK_NOTE_MAX, SCA_NETWORK_PHONE_MAX, type ScaNetworkNote, type ScaNetworkNoteInput } from "@/lib/sca/core/networkNotes";
import { dossierHeadline, dossierMeta } from "@/lib/sca/core/person";
import { roleFromSaid, type PowerSlotKey } from "@/lib/sca/core/powerMap";
import { scaErrorText } from "@/lib/sca/i18n/scaText";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaDossier } from "@/lib/sca/types";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";
import { ScaTextInput } from "../ScaTextInput";
import { Initials, SLOT_FILL, type PowerMapContacts } from "./shared";

/** AI proposals the user already answered this session (so the popup does not ask again for the same person). */
const ANSWERED = new Set<string>();

type Draft = Pick<ScaNetworkNoteInput, "highlight" | "resources" | "note" | "company" | "title" | "sector" | "phone">;

const emptyDraft = (): Draft => ({ highlight: "", resources: "", note: "", company: "", title: "", sector: "", phone: "" });
const draftOf = (note: ScaNetworkNote | undefined): Draft => ({
  highlight: note?.highlight ?? "",
  resources: note?.resources ?? "",
  note: note?.note ?? "",
  company: note?.company ?? "",
  title: note?.title ?? "",
  sector: note?.sector ?? "",
  phone: note?.phone ?? "",
});
const sameDraft = (a: Draft, b: Draft) =>
  a.highlight === b.highlight && a.resources === b.resources && a.note === b.note && a.company === b.company && a.title === b.title && a.sector === b.sector && a.phone === b.phone;
const linesOf = (value: string) =>
  value
    .split("\n")
    .map((row) => row.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);

/** One short fact (position, phone): tap to edit, saved on leaving the box. */
function InfoField({
  icon: Icon,
  label,
  value,
  maxLength,
  readOnly,
  tel,
  onChange,
  onCommit,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  maxLength: number;
  readOnly?: boolean;
  tel?: boolean;
  onChange: (value: string) => void;
  onCommit: () => void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  return (
    <View style={styles.info}>
      <Icon size={18} color={tw.slate400} />
      <View style={styles.grow}>
        <Text style={styles.infoLabel}>{label}</Text>
        {editing ? (
          <ScaTextInput
            autoFocus
            accessibilityLabel={label}
            value={value}
            maxLength={maxLength}
            keyboardType={tel ? "phone-pad" : "default"}
            onChangeText={onChange}
            onBlur={() => {
              setEditing(false);
              onCommit();
            }}
          />
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value || t("sca", "resNotUpdated")}`} disabled={readOnly} onPress={() => setEditing(true)} style={styles.infoTap}>
            <Text style={value ? styles.infoValue : styles.placeholder}>{value || t("sca", "resNotUpdated")}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function FieldBlock({
  icon: Icon,
  title,
  value,
  placeholder,
  bullets,
  rows,
  readOnly,
  onChange,
  onCommit,
}: {
  icon: LucideIcon;
  title: string;
  value: string;
  placeholder: string;
  bullets?: boolean;
  rows: number;
  readOnly?: boolean;
  onChange: (value: string) => void;
  onCommit: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const lines = linesOf(value);
  return (
    <View>
      <View style={styles.blockHead}>
        <Icon size={18} color={tw.blue600} />
        <Text accessibilityRole="header" style={styles.blockTitle}>
          {title}
        </Text>
      </View>
      {editing ? (
        <ScaTextInput
          autoFocus
          accessibilityLabel={title}
          value={value}
          minRows={rows}
          maxLength={SCA_NETWORK_NOTE_MAX}
          placeholder={placeholder}
          onChangeText={onChange}
          onBlur={() => {
            setEditing(false);
            onCommit();
          }}
        />
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`${title}: ${value || placeholder}`} disabled={readOnly} onPress={() => setEditing(true)} style={styles.block}>
          {bullets && lines.length > 0 ? (
            lines.map((line, index) => (
              <View key={`${index}-${line}`} style={styles.bulletRow}>
                <Text style={styles.blockText}>•</Text>
                <Text style={[styles.blockText, styles.grow]}>{line}</Text>
              </View>
            ))
          ) : (
            <Text style={value.trim() ? styles.blockText : styles.placeholder}>{value.trim() ? value : placeholder}</Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

/**
 * One person on the network: details, standout value, resources, extra notes, and "Mở Smart Contact" once they are one.
 * What is typed is saved when a box loses focus, or when the person is left with the box still open.
 */
export function PersonNotes({
  name,
  slot,
  detail,
  suggest,
  ready = true,
  dossier,
  saved,
  readOnly,
  contacts,
  onSave,
}: {
  name: string;
  /** Role on the map; none for someone only mentioned in notes. */
  slot?: PowerSlotKey;
  /** What the dossier says about someone only mentioned (the sentence after their name). */
  detail?: string;
  /** What AI read from the sentence about them: fills "Thông tin" fields that are still empty. */
  suggest?: { company: string; title: string; sector: string; phone: string };
  /** The saved notes have been loaded (filling earlier could overwrite them). */
  ready?: boolean;
  dossier?: ScaDossier;
  saved?: ScaNetworkNote;
  readOnly?: boolean;
  contacts?: PowerMapContacts;
  onSave: (input: ScaNetworkNoteInput) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Draft>(() => draftOf(saved));
  const [last, setLast] = useState<Draft>(() => draftOf(saved));
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const meta = dossier ? dossierMeta(dossier) : null;
  const headline = dossier ? dossierHeadline(dossier) : name;
  const tone = slot ? SLOT_FILL[slot] : { fill: tw.slate100, text: tw.slate700 };
  const peeled = roleFromSaid(detail ?? "");
  const titleHint = peeled.title.length <= SCA_NETWORK_INFO_MAX ? peeled.title : "";
  const quote = titleHint ? peeled.rest : (detail ?? "");

  // The saved copy arrives after the first render: take it while nothing is typed here.
  const [stamp, setStamp] = useState(saved?.updatedAt);
  if (saved && saved.updatedAt !== stamp) {
    setStamp(saved.updatedAt);
    if (sameDraft(draft, emptyDraft())) {
      setDraft(draftOf(saved));
      setLast(draftOf(saved));
    }
  }

  // AI-read details for the empty fields are only proposed: a popup lists them and nothing is written until "Điền vào".
  const [aiFilled, setAiFilled] = useState(false);
  const [answered, setAnswered] = useState<string | null>(null);
  const signature = suggest ? `${name}|${suggest.company}|${suggest.title}|${suggest.sector}|${suggest.phone}` : "";
  let proposal: Draft | null = null;
  if (suggest && ready && !readOnly && signature !== answered && !ANSWERED.has(signature)) {
    const base = saved ? draftOf(saved) : draft;
    const next: Draft = {
      ...base,
      company: base.company || suggest.company.slice(0, SCA_NETWORK_INFO_MAX),
      title: base.title || suggest.title.slice(0, SCA_NETWORK_INFO_MAX),
      sector: base.sector || suggest.sector.slice(0, SCA_NETWORK_INFO_MAX),
      phone: base.phone || suggest.phone.slice(0, SCA_NETWORK_PHONE_MAX),
    };
    if (!sameDraft(next, base)) proposal = next;
  }

  async function commit(next: Draft) {
    if (readOnly || sameDraft(next, last)) return;
    setStatus("saving");
    setError(null);
    try {
      await onSave({ personName: name, ...next });
      setLast(next);
      setStatus("saved");
    } catch (err) {
      setStatus("error");
      setError(scaErrorText(err, "errorGeneric"));
    }
  }

  // Leaving the person with a box still open never fires its blur: save what is typed on the way out.
  const pending = useRef<ScaNetworkNoteInput | null>(null);
  const saveRef = useRef(onSave);
  useEffect(() => {
    pending.current = readOnly || sameDraft(draft, last) ? null : { personName: name, ...draft };
    saveRef.current = onSave;
  });
  useEffect(
    () => () => {
      if (pending.current) void saveRef.current(pending.current).catch(() => undefined);
    },
    [],
  );

  function answerProposal(accept: boolean) {
    if (!proposal) return;
    ANSWERED.add(signature);
    setAnswered(signature);
    if (!accept) return;
    // Merge into what is on screen now, in case something was typed while the popup was open.
    const next: Draft = {
      ...draft,
      company: draft.company || proposal.company,
      title: draft.title || proposal.title,
      sector: draft.sector || proposal.sector,
      phone: draft.phone || proposal.phone,
    };
    setDraft(next);
    setAiFilled(true);
    void commit(next);
  }

  function patch(key: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setStatus("idle");
  }

  const infoValue = (key: "company" | "title" | "sector" | "phone") => draft[key] || meta?.[key] || (key === "title" ? titleHint : "");
  const underName = [infoValue("company"), infoValue("sector")].filter(Boolean).join(" · ");

  return (
    <View style={styles.box}>
      <View style={styles.header}>
        <Initials name={headline} size={48} fill={tone.fill} color={tone.text} />
        <View style={styles.grow}>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.name}>
            {headline}
          </Text>
          {underName ? (
            <Text numberOfLines={1} style={styles.underName}>
              {underName}
            </Text>
          ) : null}
        </View>
        {dossier && contacts ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "resOpenSmart")} onPress={() => contacts.onOpen(dossier)} style={styles.open}>
            <ExternalLink size={16} color={tw.blue700} />
          </Pressable>
        ) : null}
      </View>

      <View accessibilityLabel={t("sca", "resInfoTitle")}>
        {aiFilled ? (
          <View style={styles.aiFilled}>
            <Sparkles size={14} color="#6d28d9" />
            <Text style={styles.aiFilledText}>{t("sca", "resInfoAiFilled")}</Text>
          </View>
        ) : null}
        <View style={styles.infoRow}>
          <View style={styles.grow}>
            <InfoField icon={User} label={t("sca", "resTitleRole")} value={infoValue("title")} maxLength={SCA_NETWORK_INFO_MAX} readOnly={readOnly} onChange={(value) => patch("title", value)} onCommit={() => void commit(draft)} />
          </View>
          <View style={styles.phone}>
            <InfoField icon={Phone} label={t("sca", "resPhone")} value={infoValue("phone")} maxLength={SCA_NETWORK_PHONE_MAX} readOnly={readOnly} tel onChange={(value) => patch("phone", value)} onCommit={() => void commit(draft)} />
          </View>
        </View>
      </View>

      {quote ? (
        <View style={styles.quote}>
          <View style={styles.quoteHead}>
            <MessageSquareQuote size={14} color={tw.slate500} />
            <Text style={styles.quoteTitle}>{t("sca", "resMentionedNote")}</Text>
          </View>
          <Text style={styles.quoteText}>{quote}</Text>
        </View>
      ) : null}

      <ScaSheet open={Boolean(proposal)} onClose={() => answerProposal(false)} title={t("sca", "resAiAskTitle")} description={t("sca", "resAiAskHint")}>
        {proposal ? (
          <View style={styles.sheet}>
            <View style={styles.proposal}>
              {(
                [
                  ["company", t("sca", "resCompany")],
                  ["title", t("sca", "resTitleRole")],
                  ["sector", t("sca", "resSector")],
                  ["phone", t("sca", "resPhone")],
                ] as const
              )
                .filter(([key]) => proposal[key] && proposal[key] !== draft[key])
                .map(([key, label]) => (
                  <View key={key} style={styles.proposalRow}>
                    <Text style={styles.proposalLabel}>{label}</Text>
                    <Text style={styles.proposalValue}>{proposal[key]}</Text>
                  </View>
                ))}
            </View>
            <View style={styles.actions}>
              <ScaButton kind="ghost" label={t("sca", "resAiAskSkip")} onPress={() => answerProposal(false)} />
              <ScaButton label={t("sca", "resAiAskFill")} onPress={() => answerProposal(true)} />
            </View>
          </View>
        ) : null}
      </ScaSheet>

      <FieldBlock icon={Gem} title={t("sca", "resHighlight")} value={draft.highlight} placeholder={t("sca", "resHighlightPh")} bullets rows={3} readOnly={readOnly} onChange={(value) => patch("highlight", value)} onCommit={() => void commit(draft)} />
      <FieldBlock icon={Layers} title={t("sca", "resResources")} value={draft.resources} placeholder={t("sca", "resResourcesPh")} bullets rows={3} readOnly={readOnly} onChange={(value) => patch("resources", value)} onCommit={() => void commit(draft)} />
      <FieldBlock icon={PencilLine} title={t("sca", "resNote")} value={draft.note} placeholder={t("sca", "resNotePh")} rows={4} readOnly={readOnly} onChange={(value) => patch("note", value)} onCommit={() => void commit(draft)} />

      <View accessibilityLiveRegion="polite" style={styles.status}>
        {status === "saving" ? <ActivityIndicator size="small" color={tw.slate500} /> : null}
        {status === "saved" ? <Check size={14} color="#059669" /> : null}
        <Text accessibilityRole={status === "error" ? "alert" : undefined} style={[styles.statusText, status === "error" && styles.statusError]}>
          {status === "saving" ? t("sca", "resSaving") : status === "saved" ? t("sca", "resSaved") : status === "error" ? error : ""}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 20 },
  grow: { flex: 1, minWidth: 0 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontFamily: font.bold, fontSize: 20, lineHeight: 28, color: tw.slate900 },
  underName: { fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  open: { height: 44, width: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.lg, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  aiFilled: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 },
  aiFilledText: { fontFamily: font.regular, fontSize: 12, color: "#6d28d9" },
  infoRow: { flexDirection: "row", gap: 12 },
  phone: { width: "45%" },
  info: { flexDirection: "row", alignItems: "flex-start", gap: 8, minWidth: 0 },
  infoLabel: { fontFamily: font.regular, fontSize: 12, color: tw.slate400 },
  infoTap: { minHeight: 44, justifyContent: "center" },
  infoValue: { fontFamily: font.semibold, fontSize: 15, color: tw.slate900 },
  placeholder: { fontFamily: font.regular, fontSize: 14, color: tw.slate400 },
  quote: { borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, paddingHorizontal: 16, paddingVertical: 12 },
  quoteHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  quoteTitle: { fontFamily: font.semibold, fontSize: 12, textTransform: "uppercase", color: tw.slate500 },
  quoteText: { marginTop: 6, fontFamily: font.regular, fontSize: 15, lineHeight: 24, color: tw.slate800 },
  blockHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  blockTitle: { fontFamily: font.bold, fontSize: 15, color: tw.slate900 },
  block: { minHeight: 44, justifyContent: "center", gap: 2, borderRadius: radius.x2, backgroundColor: tw.slate50, paddingHorizontal: 16, paddingVertical: 12 },
  blockText: { fontFamily: font.regular, fontSize: 14, lineHeight: 24, color: tw.slate700 },
  bulletRow: { flexDirection: "row", gap: 8 },
  status: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 20 },
  statusText: { fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  statusError: { color: tw.red700 },
  sheet: { gap: 12 },
  proposal: { gap: 8, borderRadius: radius.x2, backgroundColor: tw.slate50, padding: 12 },
  proposalRow: { flexDirection: "row", gap: 8 },
  proposalLabel: { width: 96, fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  proposalValue: { flex: 1, minWidth: 0, fontFamily: font.semibold, fontSize: 14, color: tw.slate900 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
