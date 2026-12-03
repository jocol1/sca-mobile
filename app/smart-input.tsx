import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScanLine } from "lucide-react-native";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { extractFields, getDossier, saveDossier, scanCardToDraft } from "../lib/api";
import { mergeDraftIntoFields } from "../lib/mergeFields";
import { hasRequiredIdentity, scanDraftToNote } from "../lib/person";
import { fieldLabel, t } from "../lib/strings";
import { color } from "../lib/theme";
import { SCA_SOURCE_MAX, type ScaDraftField, type ScaSavedField } from "../lib/types";

export default function SmartInputScreen() {
  const { session } = useAuth();
  const client = useQueryClient();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const targetId = typeof id === "string" && id.length ? id : undefined;
  const existing = useQuery({
    queryKey: ["sca-dossier", targetId],
    queryFn: () => getDossier(String(targetId)),
    enabled: Boolean(session && targetId),
  });
  const [note, setNote] = useState("");
  const [fields, setFields] = useState<ScaDraftField[] | null>(null);
  const [dropped, setDropped] = useState<Set<string>>(new Set());
  const [scanError, setScanError] = useState<string | null>(null);
  const classify = useMutation({
    mutationFn: () => extractFields(note.trim()),
    onSuccess: (rows) => {
      setDropped(new Set());
      setFields(rows);
    },
  });
  const save = useMutation({
    mutationFn: async (kept: ScaSavedField[]) => {
      if (targetId && existing.data) {
        const merged = mergeDraftIntoFields(existing.data.fields, kept);
        const sourceText = [existing.data.sourceText, note.trim()]
          .filter(Boolean)
          .join("\n\n")
          .slice(0, SCA_SOURCE_MAX);
        return saveDossier({
          id: targetId,
          sourceText: sourceText || existing.data.sourceText,
          fields: merged,
          stage: existing.data.stage ?? "smart",
        });
      }
      const sourceText = note.trim().slice(0, SCA_SOURCE_MAX) || t.addPerson;
      return saveDossier({ sourceText, fields: kept });
    },
    onSuccess: (dossier) => {
      void client.invalidateQueries({ queryKey: ["dossiers"] });
      void client.invalidateQueries({ queryKey: ["sca-sources"] });
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
      void client.invalidateQueries({ queryKey: ["sca-dashboard"] });
      void client.invalidateQueries({ queryKey: ["sca-dossier", dossier.id] });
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

  const kept = (fields ?? [])
    .filter((field) => field.value.trim() && !dropped.has(field.key + "|" + field.value))
    .map(({ key, value, kind, excerpt }) => ({ key, value, kind, excerpt }));

  const title = targetId
    ? `${t.smartInputForPerson}${existing.data ? ` — ${existing.data.displayName}` : ""}`
    : t.smartInputTitle;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={title} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {fields === null ? (
          <>
            {targetId ? (
              <Text style={styles.hint}>
                Ghi chú sẽ được AI tách field rồi ghi đè/gộp vào hồ sơ Smart hiện tại. Bỏ tick field không muốn giữ.
              </Text>
            ) : null}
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
            {fields.map((field) => {
              const token = field.key + "|" + field.value;
              const on = !dropped.has(token);
              return (
                <View key={field.id || token} style={[styles.field, !on && styles.fieldOff]}>
                  <Pressable
                    onPress={() =>
                      setDropped((cur) => {
                        const next = new Set(cur);
                        if (next.has(token)) next.delete(token);
                        else next.add(token);
                        return next;
                      })
                    }
                    style={styles.keepRow}
                  >
                    <View style={[styles.check, on && styles.checkOn]}>
                      {on ? <Text style={styles.checkMark}>✓</Text> : null}
                    </View>
                    <Text style={styles.label}>{fieldLabel(field.key)}</Text>
                  </Pressable>
                  <TextInput
                    value={field.value}
                    onChangeText={(value) =>
                      setFields((current) => (current ?? []).map((row) => (row === field ? { ...row, value } : row)))
                    }
                    style={styles.input}
                    editable={on}
                  />
                </View>
              );
            })}
            {save.error instanceof Error ? <Text style={styles.error}>{save.error.message}</Text> : null}
            <Pressable onPress={() => setFields(null)} style={styles.ghost}>
              <Text style={styles.ghostText}>{t.smartConfirmBack}</Text>
            </Pressable>
            <Pressable
              onPress={() => save.mutate(kept)}
              disabled={
                save.isPending ||
                (!targetId && !hasRequiredIdentity(kept)) ||
                (Boolean(targetId) && kept.length === 0)
              }
              style={[
                styles.primary,
                (save.isPending ||
                  (!targetId && !hasRequiredIdentity(kept)) ||
                  (Boolean(targetId) && kept.length === 0)) &&
                  styles.off,
              ]}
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
  note: {
    minHeight: 160,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: "rgba(248,250,252,0.8)",
    padding: 14,
    fontSize: 16,
    color: color.text,
    textAlignVertical: "top",
  },
  actions: { gap: 8 },
  ghost: {
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ghostText: { fontSize: 14, fontWeight: "500", color: color.slate700 },
  primary: { height: 44, borderRadius: 12, backgroundColor: color.leaf, alignItems: "center", justifyContent: "center" },
  primaryText: { color: color.white, fontWeight: "600" },
  off: { backgroundColor: color.slate200 },
  hint: { fontSize: 14, color: color.muted, lineHeight: 20 },
  field: { gap: 6 },
  fieldOff: { opacity: 0.45 },
  keepRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  check: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: color.slate200,
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { backgroundColor: color.leaf, borderColor: color.leaf },
  checkMark: { color: color.white, fontSize: 12, fontWeight: "800" },
  label: { fontSize: 12, fontWeight: "600", color: color.muted },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 14,
    fontSize: 16,
    color: color.text,
  },
  error: { color: color.danger },
});
