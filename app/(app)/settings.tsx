import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ModuleScreen } from "../../components/ModuleScreen";
import { useAuth } from "../../lib/auth";
import { getUserSettings, saveUserSettings } from "../../lib/api";
import { t } from "../../lib/strings";
import { color } from "../../lib/theme";

export default function SettingsScreen() {
  const { session, signOut } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sca-settings"], queryFn: getUserSettings });
  const save = useMutation({
    mutationFn: saveUserSettings,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["sca-settings"] });
    },
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ModuleScreen title={t.settingsTitle}>
        {q.isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={color.leaf} />
          </View>
        ) : (
          <View style={styles.body}>
            <View style={styles.card}>
              <Text style={styles.section}>{t.settingsAccount}</Text>
              <Text style={styles.value}>{session?.user.email ?? session?.user.phone ?? "—"}</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.section}>{t.settingsLanguage}</Text>
              <View style={styles.row}>
                {(["vi", "en"] as const).map((lang) => {
                  const active = (q.data?.language ?? "vi") === lang;
                  return (
                    <Pressable
                      key={lang}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => save.mutate({ language: lang })}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {lang === "vi" ? "Tiếng Việt" : "English"}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.cardRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.section}>{t.settingsReminders}</Text>
                <Text style={styles.hint}>{t.remindersHint}</Text>
              </View>
              <Switch
                value={q.data?.remindersEnabled !== false}
                onValueChange={(remindersEnabled) => save.mutate({ remindersEnabled })}
                trackColor={{ true: color.leafBorderStrong, false: color.slate200 }}
                thumbColor={q.data?.remindersEnabled !== false ? color.leaf : color.faint}
              />
            </View>

            <Pressable style={styles.signOut} onPress={() => void signOut()}>
              <Text style={styles.signOutText}>{t.signOut}</Text>
            </Pressable>
          </View>
        )}
      </ModuleScreen>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  body: { padding: 16, gap: 12 },
  card: {
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 16,
    padding: 14,
    backgroundColor: color.white,
    gap: 8,
  },
  cardRow: {
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 16,
    padding: 14,
    backgroundColor: color.white,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  section: { fontSize: 14, fontWeight: "700", color: color.leafText },
  value: { fontSize: 15, color: color.text },
  hint: { marginTop: 4, fontSize: 12, color: color.muted },
  row: { flexDirection: "row", gap: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: color.leafSoft, borderColor: color.leafBorderStrong },
  chipText: { fontWeight: "600", color: color.muted },
  chipTextActive: { color: color.leafText },
  signOut: {
    marginTop: 8,
    borderRadius: 14,
    backgroundColor: color.rose50,
    paddingVertical: 14,
    alignItems: "center",
  },
  signOutText: { color: color.danger, fontWeight: "700" },
});
