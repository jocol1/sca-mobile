import { useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { Download, Upload, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SCA_DOSSIERS_KEY, useScaDossierList } from "@/hooks/sca/useScaDossierList";
import { pickedFileText } from "@/lib/sca/client/pickedFile";
import {
  addImportResults,
  buildContactsFile,
  CONTACTS_IMPORT_BATCH,
  contactsFileName,
  readContactsFile,
  type ContactsImportResult,
} from "@/lib/sca/core/contactsTransfer";
import { scaRequest } from "@/lib/sca/http";
import { scaErrorText } from "@/lib/sca/i18n/scaText";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";

/** Web: a download link. Phone: write the file to cache and open the share sheet. */
async function saveTextFile(name: string, text: string): Promise<void> {
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return;
  }
  const { File, Paths } = await import("expo-file-system");
  const Sharing = await import("expo-sharing");
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json" });
}

/**
 * "Xuất" saves the contact list as a file; "Nhập" reads such a file back (contacts already in the list are skipped).
 */
export function ContactsTransfer({ variant }: { variant: "header" | "icon" }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const list = useScaDossierList();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const dossiers = list.data ?? [];

  async function exportFile() {
    try {
      await saveTextFile(contactsFileName(), JSON.stringify(buildContactsFile(dossiers), null, 2));
      setMessage({ text: t("sca", "transferExported").replace("{n}", String(dossiers.length)), error: false });
    } catch (err) {
      setMessage({ text: scaErrorText(err, "errorGeneric"), error: true });
    }
  }

  async function importFile() {
    const picked = await DocumentPicker.getDocumentAsync({ type: ["application/json"], copyToCacheDirectory: true });
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) return;
    setBusy(true);
    setMessage(null);
    try {
      let contacts: unknown[];
      try {
        contacts = readContactsFile(await pickedFileText({ uri: asset.uri, name: asset.name, type: asset.mimeType ?? "application/json", size: asset.size ?? 0 }));
      } catch (err) {
        const reason = err instanceof Error ? err.message : "";
        throw new Error(t("sca", reason === "newerVersion" ? "transferNewer" : "transferBadFile"));
      }
      if (contacts.length === 0) throw new Error(t("sca", "transferEmpty"));
      let total: ContactsImportResult = { created: 0, skipped: 0, failed: 0 };
      for (let from = 0; from < contacts.length; from += CONTACTS_IMPORT_BATCH) {
        const response = await scaRequest("/api/sca/dossiers/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contacts: contacts.slice(from, from + CONTACTS_IMPORT_BATCH) }),
        });
        const body = (await response.json().catch(() => null)) as (Partial<ContactsImportResult> & { error?: string }) | null;
        if (!response.ok || body?.created === undefined) throw new Error(scaErrorText(body?.error, "errorGeneric"));
        total = addImportResults(total, { created: body.created, skipped: body.skipped ?? 0, failed: body.failed ?? 0 });
        // Show people as they arrive instead of all at the end.
        await queryClient.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY });
      }
      setMessage({
        text: t("sca", "transferImported").replace("{n}", String(total.created)).replace("{s}", String(total.skipped)).replace("{f}", String(total.failed)),
        error: total.created === 0 && total.failed > 0,
      });
    } catch (err) {
      await queryClient.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY });
      setMessage({ text: err instanceof Error ? err.message : t("sca", "errorGeneric"), error: true });
    } finally {
      setBusy(false);
    }
  }

  const icon = variant === "icon";
  const button = (Icon: LucideIcon, label: string, onPress: () => void, disabled: boolean, spinning = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={icon ? 4 : 0}
      style={({ pressed }) => [icon ? styles.icon : styles.pill, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {spinning ? <ActivityIndicator size="small" color={tw.slate700} /> : <Icon size={16} color={tw.slate700} />}
      {icon ? null : <Text style={styles.pillText}>{label}</Text>}
    </Pressable>
  );

  return (
    <>
      {button(Download, t("sca", "transferExport"), () => void exportFile(), busy || dossiers.length === 0)}
      {button(Upload, t("sca", "transferImport"), () => void importFile(), busy, busy)}
      {message ? (
        // In a page header there is no room under the buttons: the result shows as a toast, tap to dismiss.
        <Modal visible transparent animationType="fade" onRequestClose={() => setMessage(null)}>
          <Pressable style={styles.toastRoot} onPress={() => setMessage(null)}>
            <View accessibilityRole="alert" style={[styles.toast, { backgroundColor: message.error ? tw.red600 : tw.slate900 }]}>
              <Text style={styles.toastText}>{message.text}</Text>
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  icon: { height: 36, width: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: tw.white, borderWidth: 1, borderColor: "rgba(0,0,0,0.06)" },
  pill: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.full, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 16 },
  pillText: { fontFamily: font.semibold, fontSize: 14, color: tw.slate700 },
  pressed: { backgroundColor: tw.slate100 },
  disabled: { opacity: 0.5 },
  toastRoot: { flex: 1, justifyContent: "flex-end", alignItems: "center", paddingBottom: 96, paddingHorizontal: 20 },
  toast: { borderRadius: radius.xl, paddingHorizontal: 16, paddingVertical: 10 },
  toastText: { fontFamily: font.medium, fontSize: 14, color: tw.white },
});
