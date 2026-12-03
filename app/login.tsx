import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../lib/auth";
import { t } from "../lib/strings";
import { color } from "../lib/theme";

export default function LoginScreen() {
  const { session, signIn, signInWithGoogle } = useAuth();
  const [user, setUser] = useState("demo");
  const [password, setPassword] = useState("Demo@123456");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session) return <Redirect href="/(app)/dashboard" />;

  async function onPassword() {
    setBusy(true);
    setError(null);
    const message = await signIn(user, password);
    setBusy(false);
    if (message) setError(message);
    else router.replace("/(app)/dashboard");
  }

  async function onGoogle() {
    setBusy(true);
    setError(null);
    const message = await signInWithGoogle();
    setBusy(false);
    if (message) setError(message);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.brand}>{t.loginTitle}</Text>
        <Text style={styles.subtitle}>{t.loginSubtitle}</Text>
        <Text style={styles.demoHint}>Tài khoản mẫu: demo / Demo@123456</Text>

        <Pressable
          onPress={() => void onGoogle()}
          disabled={busy}
          style={[styles.googleBtn, busy && styles.btnOff]}
          accessibilityRole="button"
          accessibilityLabel={t.signInGoogle}
        >
          <View style={styles.googleMark}>
            <Text style={styles.googleG}>G</Text>
          </View>
          <Text style={styles.googleText}>{t.signInGoogle}</Text>
        </Pressable>

        <View style={styles.dividerRow}>
          <View style={styles.line} />
          <Text style={styles.or}>{t.or}</Text>
          <View style={styles.line} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t.loginTabAccount}</Text>
          <TextInput
            value={user}
            onChangeText={setUser}
            placeholder={t.account}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            style={styles.input}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={t.password}
            secureTextEntry
            autoComplete="password"
            style={styles.input}
          />
          <Pressable onPress={() => void onPassword()} disabled={busy} style={[styles.btn, busy && styles.btnOff]}>
            <Text style={styles.btnText}>{busy ? t.saving : t.signIn}</Text>
          </Pressable>
          <Text style={styles.soon}>{t.whatsappSoon}</Text>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.footnote}>{t.loginHint}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.pane },
  scroll: { paddingHorizontal: 24, paddingTop: 48, paddingBottom: 32, gap: 14 },
  brand: { fontSize: 34, fontWeight: "800", color: color.text, letterSpacing: -0.9 },
  subtitle: { fontSize: 16, color: color.slate600, marginTop: -6, marginBottom: 4 },
  demoHint: {
    fontSize: 13,
    color: color.leafText,
    backgroundColor: color.leafSoft,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginBottom: 4,
    overflow: "hidden",
  },
  googleBtn: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: color.white,
    borderWidth: 1,
    borderColor: color.slate200,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 16,
    shadowColor: "#0f172a",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  googleMark: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#dadce0",
    alignItems: "center",
    justifyContent: "center",
  },
  googleG: { fontSize: 16, fontWeight: "800", color: "#4285F4" },
  googleText: { fontSize: 16, fontWeight: "700", color: color.text },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 2 },
  line: { flex: 1, height: 1, backgroundColor: color.slate200 },
  or: { color: color.muted, fontSize: 13, fontWeight: "500" },
  card: {
    backgroundColor: color.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: color.slate200,
    padding: 16,
    gap: 12,
  },
  cardTitle: { fontSize: 14, fontWeight: "600", color: color.slate600 },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.slate50,
    paddingHorizontal: 14,
    fontSize: 16,
    color: color.text,
  },
  error: { color: color.danger, fontSize: 14 },
  footnote: { color: color.faint, fontSize: 12, marginTop: 4 },
  soon: { fontSize: 12, color: color.faint, textAlign: "center" },
  btn: { height: 48, borderRadius: 12, backgroundColor: color.blue700, alignItems: "center", justifyContent: "center" },
  btnOff: { opacity: 0.55 },
  btnText: { color: color.white, fontSize: 16, fontWeight: "600" },
});
