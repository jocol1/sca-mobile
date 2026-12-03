import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { GOOGLE_OAUTH_CLIENT_ID } from "../lib/config";
import {
  deleteGoogleAccount,
  listGoogleAccounts,
  syncGoogleContacts,
  upsertGoogleAccount,
} from "../lib/sourceHub";
import { t } from "../lib/strings";
import { color } from "../lib/theme";

WebBrowser.maybeCompleteAuthSession();

const discovery = {
  authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenEndpoint: "https://oauth2.googleapis.com/token",
};

const SCOPES = [
  "openid",
  "profile",
  "email",
  "https://www.googleapis.com/auth/contacts.readonly",
];

export default function SourceGoogleScreen() {
  const { session } = useAuth();
  const qc = useQueryClient();
  const [status, setStatus] = useState<string | null>(null);
  const accounts = useQuery({ queryKey: ["sca-google"], queryFn: listGoogleAccounts });

  const redirectUri = AuthSession.makeRedirectUri({ scheme: "sca", path: "source-google" });
  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: GOOGLE_OAUTH_CLIENT_ID,
      scopes: SCOPES,
      redirectUri,
      responseType: AuthSession.ResponseType.Token,
      extraParams: { include_granted_scopes: "true" },
    },
    discovery,
  );

  useEffect(() => {
    if (!response || response.type !== "success") {
      if (response?.type === "error") setStatus(response.error?.message || "Google bị hủy.");
      return;
    }
    const accessToken = response.authentication?.accessToken || (response.params as { access_token?: string }).access_token;
    if (!accessToken) {
      setStatus("Không nhận được access token Google.");
      return;
    }
    const expiresIn = Number(response.authentication?.expiresIn || response.params.expires_in || 3600);
    void (async () => {
      try {
        setStatus("Đang lưu tài khoản…");
        const me = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: `Bearer ${accessToken}` },
        }).then((r) => r.json());
        const email = String(me.email || "").trim();
        if (!email) throw new Error("Google không trả email.");
        await upsertGoogleAccount({
          email,
          accessToken,
          expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
        });
        await qc.invalidateQueries({ queryKey: ["sca-google"] });
        setStatus(`Đã kết nối ${email}`);
      } catch (err) {
        setStatus(err instanceof Error ? err.message : "Kết nối Google thất bại.");
      }
    })();
  }, [response, qc]);

  const sync = useMutation({
    mutationFn: syncGoogleContacts,
    onSuccess: async (count) => {
      setStatus(`Đã nhập ${count} liên hệ vào Contact Source.`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-sources"] }),
        qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
    },
    onError: (err) => setStatus(err instanceof Error ? err.message : "Đồng bộ lỗi."),
  });

  const disconnect = useMutation({
    mutationFn: deleteGoogleAccount,
    onSuccess: async () => {
      setStatus("Đã ngắt kết nối.");
      await qc.invalidateQueries({ queryKey: ["sca-google"] });
    },
  });

  if (!session) return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={t.sourceGoogleTitle} onBack={() => router.back()} />
      <View style={styles.body}>
        <Text style={styles.hint}>{t.sourceGoogleHint}</Text>
        <Pressable
          style={[styles.primary, !request && styles.off]}
          disabled={!request}
          onPress={() => {
            setStatus(null);
            void promptAsync({ showInRecents: true });
          }}
        >
          <Text style={styles.primaryText}>{t.sourceGoogleConnect}</Text>
        </Pressable>

        {accounts.isLoading ? <ActivityIndicator color={color.leaf} /> : null}
        {(accounts.data ?? []).length === 0 && !accounts.isLoading ? (
          <Text style={styles.empty}>{t.sourceGoogleEmpty}</Text>
        ) : null}

        {(accounts.data ?? []).map((acc) => (
          <View key={acc.id} style={styles.card}>
            <Text style={styles.email}>{acc.email}</Text>
            {acc.expiresAt ? (
              <Text style={styles.meta}>Token hết hạn: {new Date(acc.expiresAt).toLocaleString()}</Text>
            ) : null}
            <View style={styles.row}>
              <Pressable
                style={styles.leafBtn}
                disabled={sync.isPending}
                onPress={() => {
                  setStatus(null);
                  sync.mutate(acc.id);
                }}
              >
                <Text style={styles.leafText}>{sync.isPending ? "Đang đồng bộ…" : t.sourceGoogleSync}</Text>
              </Pressable>
              <Pressable onPress={() => disconnect.mutate(acc.id)}>
                <Text style={styles.danger}>{t.sourceGoogleDisconnect}</Text>
              </Pressable>
            </View>
          </View>
        ))}

        {status ? <Text style={styles.status}>{status}</Text> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { padding: 16, gap: 12 },
  hint: { fontSize: 14, color: color.muted, lineHeight: 20 },
  primary: {
    height: 44,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: color.white, fontWeight: "700" },
  off: { backgroundColor: color.slate200 },
  empty: { color: color.muted, marginTop: 8 },
  card: {
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  email: { fontSize: 16, fontWeight: "700", color: color.text },
  meta: { fontSize: 12, color: color.muted },
  row: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 4 },
  leafBtn: {
    backgroundColor: color.leafSoft,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: color.leaf,
  },
  leafText: { color: color.leaf, fontWeight: "700", fontSize: 13 },
  danger: { color: color.danger, fontWeight: "600" },
  status: { marginTop: 8, color: color.slate700, lineHeight: 20 },
});
