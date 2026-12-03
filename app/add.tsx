import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { saveDossier } from "../lib/api";
import { fieldsFromValues, hasRequiredIdentity } from "../lib/person";
import { fieldLabel, t } from "../lib/strings";
import { color } from "../lib/theme";
import { SCA_CARD_KEYS, SCA_SOURCE_MAX, type ScaStage } from "../lib/types";

export default function AddScreen() {
  const { session } = useAuth();
  const client = useQueryClient();
  const params = useLocalSearchParams<{ stage?: string }>();
  const stage: ScaStage = params.stage === "source" ? "source" : "smart";
  const [draft, setDraft] = useState<Record<string, string>>({});
  const fields = useMemo(() => fieldsFromValues(draft), [draft]);
  const save = useMutation({
    mutationFn: () => {
      const sourceText = (draft.full_name || draft.alias || t.addPerson).slice(0, SCA_SOURCE_MAX);
      return saveDossier({ sourceText, fields, stage });
    },
    onSuccess: (dossier) => {
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-sources"] });
      void client.invalidateQueries({ queryKey: ["sca-dashboard"] });
      // Source = danh bạ thô; Smart mới vào hồ sơ nhân vật (8 tab).
      router.replace(stage === "source" ? `/source-contact/${dossier.id}` : `/person/${dossier.id}`);
    },
  });

  if (!session) return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={t.addPerson} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {SCA_CARD_KEYS.map((key) => (
          <View key={key} style={styles.field}>
            <Text style={styles.label}>{fieldLabel(key)}</Text>
            <TextInput
              value={draft[key] ?? ""}
              onChangeText={(value) => setDraft((current) => ({ ...current, [key]: value }))}
              placeholder={key === "alias" ? t.aliasPlaceholder : key === "full_name" ? t.namePlaceholder : undefined}
              keyboardType={key === "phone" ? "phone-pad" : "default"}
              style={styles.input}
            />
          </View>
        ))}
        {save.error instanceof Error ? <Text style={styles.error}>{save.error.message}</Text> : null}
        {!hasRequiredIdentity(fields) ? <Text style={styles.hint}>{t.nothingKept}</Text> : null}
      </ScrollView>
      <View style={styles.saveBar}>
        <Pressable
          onPress={() => save.mutate()}
          disabled={save.isPending || !hasRequiredIdentity(fields)}
          style={[styles.save, (save.isPending || !hasRequiredIdentity(fields)) && styles.saveOff]}
        >
          <Text style={styles.saveText}>{save.isPending ? t.saving : t.save}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { paddingBottom: 40 },
  field: { paddingHorizontal: 12, paddingTop: 12 },
  label: { fontSize: 12, fontWeight: "600", color: color.muted, marginBottom: 6 },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: color.slate200, backgroundColor: "rgba(248,250,252,0.8)", paddingHorizontal: 14, fontSize: 16, color: color.text },
  hint: { paddingHorizontal: 12, marginTop: 12, color: color.muted },
  error: { paddingHorizontal: 12, marginTop: 12, color: color.danger },
  saveBar: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.slate200, padding: 12, paddingBottom: 24, backgroundColor: color.white },
  save: { height: 44, borderRadius: 12, backgroundColor: color.leaf, alignItems: "center", justifyContent: "center" },
  saveOff: { backgroundColor: color.slate200 },
  saveText: { color: color.white, fontWeight: "600" },
});
