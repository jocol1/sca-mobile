import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import { sessionFromOAuthCode, sessionFromUrl, useAuth } from "../../lib/auth";
import { color } from "../../lib/theme";

/** Deep link target for Google OAuth: sca://auth/callback?code=… */
export default function AuthCallbackScreen() {
  const { session } = useAuth();
  const params = useLocalSearchParams<{ code?: string | string[]; error?: string; error_description?: string }>();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const err = typeof params.error === "string" ? params.error : null;
      if (err) {
        if (alive) setError(params.error_description?.toString() || err);
        return;
      }
      const codeRaw = params.code;
      const code = Array.isArray(codeRaw) ? codeRaw[0] : codeRaw;
      let message: string | null = null;
      if (code) {
        message = await sessionFromOAuthCode(code);
      } else {
        const url = (await Linking.getInitialURL()) ?? Linking.createURL("auth/callback");
        message = await sessionFromUrl(url);
      }
      if (!alive) return;
      if (message) setError(message);
      else setDone(true);
    })();
    return () => {
      alive = false;
    };
  }, [params.code, params.error, params.error_description]);

  if (session || done) return <Redirect href="/(app)/dashboard" />;

  return (
    <View style={styles.wrap}>
      {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={color.blue700} />}
      {!error ? <Text style={styles.hint}>Đang đăng nhập Google…</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.white, padding: 24, gap: 12 },
  hint: { color: color.muted, fontSize: 15 },
  error: { color: color.danger, fontSize: 15, textAlign: "center" },
});
