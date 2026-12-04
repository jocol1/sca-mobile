import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { SCA_DOSSIERS_KEY } from "../hooks/sca/useScaDossierList";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { createSmartDossier, fieldsFromValues, hasRequiredIdentity } from "../lib/api";
import { fieldLabel, t } from "../lib/strings";
import { color } from "../lib/theme";
import { SCA_CARD_KEYS } from "../lib/sca/core/inlineEdit";
import type { ScaDossier } from "../lib/sca/types";
import { asCoreDossier, SCA_SOURCE_MAX } from "../lib/types";

export default function AddScreen() {
  const { session, ready } = useAuth();
  const client = useQueryClient();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const fields = useMemo(() => fieldsFromValues(draft), [draft]);
  const save = useMutation({
    mutationFn: () => {
      const sourceText = (draft.full_name || draft.alias || t.addPerson).slice(0, SCA_SOURCE_MAX);
      return createSmartDossier({ sourceText, fields });
    },
    onSuccess: (dossier) => {
      // `/sca/[id]` sends an id the list does not hold back to the list, so add it before opening.
      client.setQueryData<ScaDossier[]>(SCA_DOSSIERS_KEY, (list) => (list ? [asCoreDossier(dossier), ...list] : list));
      void client.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY });
      void client.invalidateQueries({ queryKey: ["sca-dashboard"] });
      router.replace(`/sca/${dossier.id}`);
    },
  });

  if (!ready) return null;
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
