import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ModuleScreen } from "../../components/ModuleScreen";
import { useAuth } from "../../lib/auth";
import { t } from "../../lib/strings";
import { color } from "../../lib/theme";

/** Language and reminder switches come back with T6.17, when changing them does something. */
export default function SettingsScreen() {
  const { session, signOut } = useAuth();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ModuleScreen title={t.settingsTitle}>
        <View style={styles.body}>
          <View style={styles.card}>
            <Text style={styles.section}>{t.settingsAccount}</Text>
            <Text style={styles.value}>{session?.user.email ?? session?.user.phone ?? "—"}</Text>
          </View>

          <Pressable style={styles.signOut} onPress={() => void signOut()}>
            <Text style={styles.signOutText}>{t.signOut}</Text>
          </Pressable>
        </View>
      </ModuleScreen>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { padding: 16, gap: 12 },
  card: {
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 16,
    padding: 14,
    backgroundColor: color.white,
    gap: 8,
  },
  section: { fontSize: 14, fontWeight: "700", color: color.leafText },
  value: { fontSize: 15, color: color.text },
  signOut: {
    marginTop: 8,
    borderRadius: 14,
    backgroundColor: color.rose50,
    paddingVertical: 14,
    alignItems: "center",
  },
  signOutText: { color: color.danger, fontWeight: "700" },
});
