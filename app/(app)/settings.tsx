import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ModuleScreen } from "../../components/ModuleScreen";
import { MyPhonesCard } from "../../components/MyPhonesCard";
import { useAuth } from "../../lib/auth";
import { setAppLang, useAppLang, type AppLang } from "../../lib/sca/i18n/lang";
import { t } from "../../lib/strings";
import { color } from "../../lib/theme";

const LANGS: { id: AppLang; label: string }[] = [
  { id: "vi", label: "Tiếng Việt" },
  { id: "en", label: "English" },
];

/** Account, my phone numbers, app language (Tiếng Việt / English, saved on this device) and sign-out. */
export default function SettingsScreen() {
  const { session, signOut } = useAuth();
  const lang = useAppLang();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ModuleScreen title={t.settingsTitle}>
        <View style={styles.body}>
          <View style={styles.card}>
            <Text style={styles.section}>{t.settingsAccount}</Text>
            <Text style={styles.value}>{session?.user.email ?? session?.user.phone ?? "—"}</Text>
          </View>

          <MyPhonesCard />

          <View style={styles.card}>
            <Text style={styles.section}>{t.settingsLanguage}</Text>
            <View style={styles.langRow} accessibilityRole="radiogroup">
              {LANGS.map((item) => {
                const on = item.id === lang;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => setAppLang(item.id)}
                    style={[styles.langOption, on && styles.langOn]}
                  >
                    <Text style={[styles.langText, on && styles.langTextOn]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>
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
  langRow: { flexDirection: "row", gap: 8 },
  langOption: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
  },
  langOn: { borderColor: "#1d4ed8", backgroundColor: "#eff6ff" },
  langText: { fontSize: 15, fontWeight: "600", color: color.text },
  langTextOn: { color: "#1d4ed8" },
  signOut: {
    marginTop: 8,
    borderRadius: 14,
    backgroundColor: color.rose50,
    paddingVertical: 14,
    alignItems: "center",
  },
  signOutText: { color: color.danger, fontWeight: "700" },
});
