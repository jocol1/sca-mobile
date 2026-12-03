import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScanLine } from "lucide-react-native";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { extractFields, saveDossier, scanCardToDraft } from "../lib/api";
import { hasRequiredIdentity, scanDraftToNote } from "../lib/person";
import { fieldLabel, t } from "../lib/strings";
import { color } from "../lib/theme";
import { SCA_SOURCE_MAX, type ScaDraftField, type ScaSavedField } from "../lib/types";

export default function SmartInputScreen() {
  const { session } = useAuth();
  const client = useQueryClient();
  const [note, setNote] = useState("");
  const [fields, setFields] = useState<ScaDraftField[] | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const classify = useMutation({
    mutationFn: () => extractFields(note.trim()),
    onSuccess: setFields,
  });
  const save = useMutation({
    mutationFn: async (kept: ScaSavedField[]) => {
      const sourceText = note.trim().slice(0, SCA_SOURCE_MAX) || t.addPerson;
      return saveDossier({ sourceText, fields: kept });
    },
    onSuccess: (dossier) => {
      void client.invalidateQueries({ queryKey: ["dossiers"] });
      void client.invalidateQueries({ queryKey: ["sca-sources"] });
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-dashboard"] });
      router.replace(`/person/${dossier.id}`);
    },
  });

  if (!session) return <Redirect href="/login" />;

  async function pickScan() {
    setScanError(null);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return;
    const shot = await ImagePicker.launchCameraAsync({ quality: 0.7, base64: true });
    if (shot.canceled || !shot.assets[0]) return;
    const asset = shot.assets[0];
    try {
      const payload = asset.base64 || asset.uri;
      const draft = await scanCardToDraft(payload, asset.mimeType ?? "image/jpeg", asset.fileName ?? "card.jpg");
      const next = scanDraftToNote(draft);
      setNote((current) => [current.trim(), next].filter(Boolean).join("\n"));
    } catch (err) {
      setScanError(err instanceof Error ? err.message : t.loadError);
    }
  }

  const kept = (fields ?? []).filter((field) => field.value.trim()).map(({ key, value, kind, excerpt }) => ({ key, value, kind, excerpt }));

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={t.smartInputTitle} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {fields === null ? (
          <>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t.smartInputPlaceholder}
              multiline
              style={styles.note}
            />
            <View style={styles.actions}>
              <Pressable onPress={() => void pickScan()} style={styles.ghost}>
                <ScanLine size={16} color={color.slate700} />
                <Text style={styles.ghostText}>{t.smartInputScan}</Text>
              </Pressable>
              <Pressable
                onPress={() => classify.mutate()}
                disabled={!note.trim() || classify.isPending}
                style={[styles.primary, (!note.trim() || classify.isPending) && styles.off]}
              >
                <Text style={styles.primaryText}>{classify.isPending ? t.smartInputClassifying : t.smartInputClassify}</Text>
              </Pressable>
            </View>
            {scanError ? <Text style={styles.error}>{scanError}</Text> : null}
            {classify.error instanceof Error ? <Text style={styles.error}>{classify.error.message}</Text> : null}
          </>
        ) : (
          <>
            <Text style={styles.hint}>{kept.length ? t.smartConfirmHint : t.smartConfirmEmpty}</Text>
            {fields.map((field) => (
              <View key={field.id || `${field.key}-${field.value}`} style={styles.field}>
                <Text style={styles.label}>{fieldLabel(field.key)}</Text>
                <TextInput
                  value={field.value}
                  onChangeText={(value) =>
                    setFields((current) => (current ?? []).map((row) => (row === field ? { ...row, value } : row)))
                  }
                  style={styles.input}
                />
              </View>
            ))}
            {save.error instanceof Error ? <Text style={styles.error}>{save.error.message}</Text> : null}
            <Pressable onPress={() => setFields(null)} style={styles.ghost}>
              <Text style={styles.ghostText}>{t.smartConfirmBack}</Text>
            </Pressable>
            <Pressable
              onPress={() => save.mutate(kept)}
              disabled={save.isPending || !hasRequiredIdentity(kept)}
              style={[styles.primary, (save.isPending || !hasRequiredIdentity(kept)) && styles.off]}
            >
              <Text style={styles.primaryText}>{save.isPending ? t.saving : t.smartConfirmApply}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { padding: 12, paddingBottom: 40, gap: 12 },
  note: { minHeight: 160, borderRadius: 12, borderWidth: 1, borderColor: color.slate200, backgroundColor: "rgba(248,250,252,0.8)", padding: 14, fontSize: 16, color: color.text, textAlignVertical: "top" },
  actions: { gap: 8 },
  ghost: { height: 40, borderRadius: 12, borderWidth: 1, borderColor: color.slate200, backgroundColor: color.white, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  ghostText: { fontSize: 14, fontWeight: "500", color: color.slate700 },
  primary: { height: 44, borderRadius: 12, backgroundColor: color.blue700, alignItems: "center", justifyContent: "center" },
  primaryText: { color: color.white, fontWeight: "600" },
  off: { backgroundColor: color.slate200 },
  hint: { fontSize: 14, color: color.muted, lineHeight: 20 },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: "600", color: color.muted },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: color.slate200, paddingHorizontal: 14, fontSize: 16, color: color.text },
  error: { color: color.danger },
});
