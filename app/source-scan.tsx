import { useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { extractFromImage, saveSourceFromFields } from "../lib/sourceHub";
import { hasRequiredIdentity } from "../lib/api";
import { fieldLabel, t } from "../lib/strings";
import { color } from "../lib/theme";
import type { ScaDraftField, ScaSavedField } from "../lib/types";

export default function SourceScanScreen() {
  const { session, ready } = useAuth();
  const client = useQueryClient();
  const params = useLocalSearchParams<{ mode?: string }>();
  const isDoc = params.mode === "doc";
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [hint, setHint] = useState("");
  const [fields, setFields] = useState<ScaDraftField[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async (kept: ScaSavedField[]) => {
      const sourceText =
        hint.trim() ||
        kept
          .map((f) => f.value)
          .filter(Boolean)
          .join(" · ")
          .slice(0, 8000) ||
        "Scan";
      return saveSourceFromFields(kept, sourceText);
    },
    onSuccess: (key) => {
      void client.invalidateQueries({ queryKey: ["sca", "sources"] });
      void client.invalidateQueries({ queryKey: ["sca-dashboard"] });
      router.replace(`/source-contact/${encodeURIComponent(key)}`);
    },
  });

  if (!ready) return null;
  if (!session) return <Redirect href="/login" />;

  async function runExtract(base64: string, mimeType: string, uri: string) {
    setBusy(true);
    setError(null);
    setPreviewUri(uri);
    try {
      const next = await extractFromImage({
        base64,
        mimeType,
        hint: hint.trim() || (isDoc ? "Ảnh tài liệu liên hệ / hợp đồng có thông tin người." : undefined),
      });
      setFields(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.loadError);
      setFields(null);
    } finally {
      setBusy(false);
    }
  }

  async function pick(from: "camera" | "gallery") {
    setError(null);
    if (from === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError("Cần quyền máy ảnh.");
        return;
      }
      const shot = await ImagePicker.launchCameraAsync({ quality: 0.75, base64: true });
      if (shot.canceled || !shot.assets[0]?.base64) return;
      const asset = shot.assets[0];
      await runExtract(asset.base64!, asset.mimeType ?? "image/jpeg", asset.uri);
      return;
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("Cần quyền thư viện ảnh.");
      return;
    }
    const shot = await ImagePicker.launchImageLibraryAsync({
      quality: 0.75,
      base64: true,
      mediaTypes: ["images"],
    });
    if (shot.canceled || !shot.assets[0]?.base64) return;
    const asset = shot.assets[0];
    await runExtract(asset.base64!, asset.mimeType ?? "image/jpeg", asset.uri);
  }

  const kept = (fields ?? [])
    .filter((field) => field.value.trim())
    .map(({ key, value, kind, excerpt }) => ({ key, value, kind, excerpt }));

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={isDoc ? t.sourceScanDoc : t.sourceScanCard} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.hint}>{t.sourceScanHint}</Text>
        <TextInput
          value={hint}
          onChangeText={setHint}
          placeholder="Ghi chú thêm cho AI (tuỳ chọn)"
          style={styles.hintInput}
        />
        <View style={styles.actions}>
          <Pressable style={styles.primary} onPress={() => void pick("camera")} disabled={busy}>
            <Text style={styles.primaryText}>{t.sourceScanCamera}</Text>
          </Pressable>
          <Pressable style={styles.ghost} onPress={() => void pick("gallery")} disabled={busy}>
            <Text style={styles.ghostText}>{t.sourceScanGallery}</Text>
          </Pressable>
        </View>
        {busy ? (
          <View style={styles.center}>
            <ActivityIndicator color={color.leaf} />
            <Text style={styles.busy}>{t.sourceScanWorking}</Text>
          </View>
        ) : null}
        {previewUri ? <Image source={{ uri: previewUri }} style={styles.preview} resizeMode="cover" /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {fields ? (
          <>
            <Text style={styles.section}>Kết quả AI — chỉnh rồi lưu Contact Source</Text>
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
            <Pressable
              style={[styles.primary, (save.isPending || !hasRequiredIdentity(kept)) && styles.off]}
              disabled={save.isPending || !hasRequiredIdentity(kept)}
              onPress={() => save.mutate(kept)}
            >
              <Text style={styles.primaryText}>{save.isPending ? t.saving : t.save}</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { padding: 16, gap: 12, paddingBottom: 40 },
  hint: { fontSize: 14, color: color.muted, lineHeight: 20 },
  hintInput: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    fontSize: 15,
    color: color.text,
  },
  actions: { gap: 8 },
  primary: {
    height: 44,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: color.white, fontWeight: "700" },
  ghost: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.white,
  },
  ghostText: { color: color.slate700, fontWeight: "600" },
  off: { backgroundColor: color.slate200 },
  center: { alignItems: "center", gap: 8, paddingVertical: 12 },
  busy: { color: color.muted },
  preview: { width: "100%", height: 180, borderRadius: 14, backgroundColor: color.slate200 },
  section: { marginTop: 8, fontSize: 15, fontWeight: "700", color: color.text },
  field: { gap: 6 },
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
