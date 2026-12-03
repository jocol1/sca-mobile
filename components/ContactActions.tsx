import { useState } from "react";
import { Linking, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Mail, MessageCircle, Phone, Share2 } from "lucide-react-native";
import { ActionItem, ActionSheet } from "./ActionSheet";
import { mailHref, shareDossierText, smsHref, telHref, waHref, zaloHref } from "../lib/contactActions";
import { fieldValue } from "../lib/tabFields";
import { fieldLabel, t } from "../lib/strings";
import { color } from "../lib/theme";
import type { ScaDossier } from "../lib/types";

async function openHref(href: string | null) {
  if (!href) return;
  try {
    await Linking.openURL(href);
  } catch {
    // OS has no handler
  }
}

export function ContactActions({ dossier, compact }: { dossier: ScaDossier; compact?: boolean }) {
  const [messageOpen, setMessageOpen] = useState(false);
  const phone = fieldValue(dossier, "phone");
  const email = fieldValue(dossier, "email");
  const call = telHref(phone);
  const mail = mailHref(email);
  const sms = smsHref(phone);
  const zalo = zaloHref(phone);
  const wa = waHref(phone);
  const canMessage = Boolean(sms || zalo || wa);

  async function share() {
    const message = shareDossierText(dossier, fieldLabel);
    if (!message) return;
    await Share.share({ message });
  }

  const btn = compact ? styles.iconBtn : styles.btn;
  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      <Pressable disabled={!call} onPress={() => void openHref(call)} style={[btn, !call && styles.off]} accessibilityLabel={t.callPhone}>
        <Phone size={18} color={call ? color.slate600 : color.slate200} />
        {compact ? null : <Text style={styles.label}>{t.callPhone}</Text>}
      </Pressable>
      <Pressable disabled={!mail} onPress={() => void openHref(mail)} style={[btn, !mail && styles.off]} accessibilityLabel={t.sendMail}>
        <Mail size={18} color={mail ? color.slate600 : color.slate200} />
        {compact ? null : <Text style={styles.label}>{t.sendMail}</Text>}
      </Pressable>
      <Pressable disabled={!canMessage} onPress={() => setMessageOpen(true)} style={[btn, !canMessage && styles.off]} accessibilityLabel={t.sendMessage}>
        <MessageCircle size={18} color={canMessage ? color.slate600 : color.slate200} />
        {compact ? null : <Text style={styles.label}>{t.sendMessage}</Text>}
      </Pressable>
      <Pressable onPress={() => void share()} style={btn} accessibilityLabel={t.shareContact}>
        <Share2 size={18} color={color.slate600} />
        {compact ? null : <Text style={styles.label}>{t.shareContact}</Text>}
      </Pressable>
      <ActionSheet visible={messageOpen} title={t.openWith} onClose={() => setMessageOpen(false)}>
        {sms ? (
          <ActionItem
            label={t.sendSms}
            onPress={() => {
              setMessageOpen(false);
              void openHref(sms);
            }}
          />
        ) : null}
        {zalo ? (
          <ActionItem
            label={t.openZalo}
            onPress={() => {
              setMessageOpen(false);
              void openHref(zalo);
            }}
          />
        ) : null}
        {wa ? (
          <ActionItem
            label={t.sendWhatsApp}
            onPress={() => {
              setMessageOpen(false);
              void openHref(wa);
            }}
          />
        ) : null}
      </ActionSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  rowCompact: { justifyContent: "flex-end", paddingHorizontal: 0 },
  btn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    alignItems: "center",
    justifyContent: "center",
  },
  off: { opacity: 0.4 },
  label: { fontSize: 11, fontWeight: "600", color: color.slate600 },
});
