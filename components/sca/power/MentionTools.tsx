import { CircleHelp, Network, Pencil, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { scaConfirm } from "@/lib/sca/confirm";
import type { ScaInlineRow } from "@/lib/sca/core/inlineEdit";
import { POWER_SLOT_KEYS, type PowerSlotKey } from "@/lib/sca/core/powerMap";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaButton } from "../ScaButton";
import { ScaTextInput } from "../ScaTextInput";
import { SLOT_FILL } from "./shared";

/** The box for "Thêm người được nhắc": one sentence, saved with "Thêm". */
export function AddMentionPanel({ onAdd }: { onAdd: (value: string) => Promise<boolean> }) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);

  async function submit() {
    const text = value.trim();
    if (!text || busy) return;
    setBusy(true);
    const ok = await onAdd(text);
    setBusy(false);
    if (ok) setValue("");
  }

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("sca", "resAddMentioned")}
        </Text>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: guide }} aria-expanded={guide} onPress={() => setGuide(!guide)} style={styles.link}>
          <CircleHelp size={16} color={tw.blue700} />
          <Text style={styles.linkText}>{t("sca", "resGuide")}</Text>
        </Pressable>
      </View>
      {guide ? <Text style={styles.guide}>{t("sca", "resAddMentionedHint")}</Text> : null}
      <ScaTextInput value={value} minRows={3} maxLength={500} onChangeText={setValue} placeholder={t("sca", "resAddMentionedPh")} accessibilityLabel={t("sca", "resAddMentioned")} />
      <View style={styles.end}>
        <ScaButton Icon={Plus} busy={busy} disabled={!value.trim()} label={t("sca", "resAddMentionedGo")} onPress={() => void submit()} />
      </View>
    </View>
  );
}

/** "Sửa câu gốc" of a mentioned person: the whole sentence, with a way to drop the person. */
export function MentionSourceEditor({ row, text, onSave }: { row: ScaInlineRow; text: string; onSave: (row: ScaInlineRow, value: string) => Promise<boolean> }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(text);
  const [busy, setBusy] = useState(false);

  async function save(next: string) {
    setBusy(true);
    const ok = await onSave(row, next);
    setBusy(false);
    if (ok) setOpen(false);
  }

  if (!open) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.link}>
        <Pencil size={16} color={tw.blue700} />
        <Text style={styles.linkText}>{t("sca", "resEditSource")}</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.card}>
      <ScaTextInput autoFocus value={value} minRows={3} maxLength={500} onChangeText={setValue} accessibilityLabel={t("sca", "resEditSource")} />
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={async () => {
          if (await scaConfirm(t("sca", "resRemoveMentionedConfirm"), t("sca", "resRemoveMentioned"), t("sca", "cancel"), true)) void save("");
        }}
        style={styles.link}
      >
        <Trash2 size={16} color="#e11d48" />
        <Text style={[styles.linkText, styles.danger]}>{t("sca", "resRemoveMentioned")}</Text>
      </Pressable>
      <View style={styles.end}>
        <ScaButton
          kind="ghost"
          disabled={busy}
          label={t("sca", "cancel")}
          onPress={() => {
            setValue(text);
            setOpen(false);
          }}
        />
        <ScaButton busy={busy} disabled={!value.trim() || value.trim() === text} label={t("sca", "historySave")} onPress={() => void save(value.trim())} />
      </View>
    </View>
  );
}

/**
 * "Chuyển vào mạng lưới": a mentioned person gets a role and moves from the mentioned list to the network, keeping what
 * was written about them.
 */
export function PromoteMention({ onPromote }: { onPromote: (slot: PowerSlotKey) => Promise<boolean> }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<PowerSlotKey | null>(null);

  async function pick(slot: PowerSlotKey) {
    setBusy(slot);
    const ok = await onPromote(slot);
    setBusy(null);
    if (ok) setOpen(false);
  }

  if (!open) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.link}>
        <Network size={16} color={tw.blue700} />
        <Text style={styles.linkText}>{t("sca", "resPromote")}</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.card}>
      <Text style={styles.ask}>{t("sca", "resPromoteAsk")}</Text>
      <View style={styles.slots}>
        {POWER_SLOT_KEYS.map((slot) => {
          const tone = SLOT_FILL[slot];
          return (
            <Pressable key={slot} accessibilityRole="button" disabled={busy !== null} onPress={() => void pick(slot)} style={[styles.slot, { backgroundColor: tone.fill }, busy !== null && styles.off]}>
              {busy === slot ? <ActivityIndicator size="small" color={tone.text} /> : null}
              <Text style={[styles.slotText, { color: tone.text }]}>{t("sca", `powerSlot_${slot}`)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" disabled={busy !== null} onPress={() => setOpen(false)} style={styles.link}>
        <Text style={[styles.linkText, styles.muted]}>{t("sca", "cancel")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: "100%", gap: 12 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { flexShrink: 1, fontFamily: font.bold, fontSize: 16, color: tw.slate900 },
  link: { alignSelf: "flex-start", minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.lg, paddingHorizontal: 8 },
  linkText: { fontFamily: font.semibold, fontSize: 14, color: tw.blue700 },
  danger: { color: "#e11d48" },
  muted: { color: tw.slate500 },
  guide: { borderRadius: radius.xl, backgroundColor: tw.slate50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 13, lineHeight: 20, color: tw.slate600 },
  end: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  card: { width: "100%", gap: 8, borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, padding: 12 },
  ask: { fontFamily: font.semibold, fontSize: 13, color: tw.slate700 },
  slots: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  slot: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.full, paddingHorizontal: 12 },
  slotText: { fontFamily: font.semibold, fontSize: 12 },
  off: { opacity: 0.6 },
});
