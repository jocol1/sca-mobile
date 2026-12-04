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
import { GOOGLE_CONTACTS_REDIRECT, mapOAuthError } from "../lib/oauth";
import {
  deleteGoogleAccount,
  listGoogleAccounts,
  syncGoogleContacts,
  upsertGoogleAccount,
  type GoogleSyncProgress,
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
  const [progress, setProgress] = useState<GoogleSyncProgress | null>(null);
  const accounts = useQuery({ queryKey: ["sca-google"], queryFn: listGoogleAccounts });

  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: GOOGLE_OAUTH_CLIENT_ID,
      scopes: SCOPES,
      redirectUri: GOOGLE_CONTACTS_REDIRECT,
      responseType: AuthSession.ResponseType.Code,
      usePKCE: true,
      extraParams: {
        include_granted_scopes: "true",
        prompt: "consent",
        access_type: "offline",
      },
    },
    discovery,
  );

  useEffect(() => {
    if (!response) return;
    if (response.type !== "success") {
      if (response.type === "error") setStatus(mapOAuthError(response.error?.message) || "Google bị hủy.");
      return;
    }
    const code = response.params.code;
    if (!code || !request?.codeVerifier) {
      // Fallback implicit-style token if provider still returns access_token
      const accessToken =
        response.authentication?.accessToken || (response.params as { access_token?: string }).access_token;
      if (!accessToken) {
        setStatus(mapOAuthError("unauthorized_client"));
        return;
      }
      void saveToken({
        accessToken,
        refreshToken: response.authentication?.refreshToken,
        expiresIn: Number(response.authentication?.expiresIn || 3600),
      });
      return;
    }

    void (async () => {
      try {
        setStatus("Đang đổi mã Google…");
        const token = await AuthSession.exchangeCodeAsync(
          {
            clientId: GOOGLE_OAUTH_CLIENT_ID,
            code,
            redirectUri: GOOGLE_CONTACTS_REDIRECT,
            extraParams: { code_verifier: request.codeVerifier ?? "" },
          },
          discovery,
        );
        await saveToken({
          accessToken: token.accessToken,
          refreshToken: token.refreshToken,
          expiresIn: Number(token.expiresIn || 3600),
        });
      } catch (err) {
        setStatus(err instanceof Error ? err.message : "Đổi mã Google thất bại.");
      }
    })();

    async function saveToken(input: {
      accessToken: string;
      refreshToken?: string | null;
      expiresIn: number;
    }) {
      setStatus("Đang lưu tài khoản…");
      const me = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${input.accessToken}` },
      }).then((r) => r.json());
      const email = String(me.email || "").trim();
      if (!email) throw new Error("Google không trả email.");
      await upsertGoogleAccount({
        email,
        accessToken: input.accessToken,
        refreshToken: input.refreshToken || undefined,
        expiresAt: new Date(Date.now() + input.expiresIn * 1000).toISOString(),
      });
      await qc.invalidateQueries({ queryKey: ["sca-google"] });
      setStatus(
        input.refreshToken
          ? `Đã kết nối ${email} (có refresh token).`
          : `Đã kết nối ${email}. Token sẽ hết hạn — kết nối lại khi sync lỗi.`,
      );
    }
  }, [response, request, qc]);

  const sync = useMutation({
    mutationFn: (id: string) =>
      syncGoogleContacts(id, (p) => {
        setProgress({ ...p });
      }),
    onSuccess: async (result) => {
      setProgress(null);
      setStatus(
        `Đã kéo ${result.fetched} liên hệ Google → nhập mới ${result.imported}, bỏ qua trùng/thiếu tên ${result.skipped}.`,
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-sources"] }),
        qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
    },
    onError: (err) => {
      setProgress(null);
      setStatus(err instanceof Error ? err.message : "Đồng bộ lỗi.");
    },
  });

  const disconnect = useMutation({
    mutationFn: deleteGoogleAccount,
    onSuccess: async () => {
      setStatus("Đã ngắt kết nối.");
      await qc.invalidateQueries({ queryKey: ["sca-google"] });
    },
  });

  if (!session) return <Redirect href="/login" />;

  const progressLabel = progress
    ? progress.phase === "fetch"
      ? `Đang tải từ Google… ${progress.done}`
      : `Đang nhập Source… ${progress.done}/${progress.total || "?"}`
    : null;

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
                  setProgress(null);
                  sync.mutate(acc.id);
                }}
              >
                <Text style={styles.leafText}>{sync.isPending ? "Đang đồng bộ…" : t.sourceGoogleSync}</Text>
              </Pressable>
              <Pressable onPress={() => disconnect.mutate(acc.id)} disabled={sync.isPending}>
                <Text style={styles.danger}>{t.sourceGoogleDisconnect}</Text>
              </Pressable>
            </View>
            {progressLabel && sync.isPending ? (
              <View style={styles.progressBox}>
                <ActivityIndicator size="small" color={color.leaf} />
                <Text style={styles.progressText}>{progressLabel}</Text>
              </View>
            ) : null}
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
  progressBox: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  progressText: { fontSize: 13, color: color.muted },
});
