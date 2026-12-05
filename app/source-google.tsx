import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { connectGoogleAccount, deleteGoogleAccount, listGoogleAccounts, syncGoogleAccount } from "../lib/sourceHub";
import { t } from "../lib/strings";
import { color } from "../lib/theme";

// Web: the Google popup lands back on this route and hands its URL to the opener.
WebBrowser.maybeCompleteAuthSession();

const GOOGLE_KEY = ["sca", "google"] as const;

function googleErrorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : "";
  if (/GOOGLE_CLIENT_(ID|SECRET) is not configured/.test(raw)) return "Máy chủ chưa cấu hình Google (thiếu Client ID/Secret).";
  return raw || "Google lỗi.";
}

/** Đồng bộ danh bạ Google (web integrations): token giữ trên máy chủ, app chỉ mở trang đồng ý. */
export default function SourceGoogleScreen() {
  const { session, ready } = useAuth();
  const qc = useQueryClient();
  const [status, setStatus] = useState<string | null>(null);
  const accounts = useQuery({ queryKey: GOOGLE_KEY, queryFn: listGoogleAccounts, enabled: Boolean(session) });

  async function refreshSources() {
    await qc.invalidateQueries({ queryKey: ["sca", "sources"] });
  }

  const sync = useMutation({
    mutationFn: (id?: string) => syncGoogleAccount(id),
    onSuccess: async (result) => {
      setStatus(
        [
          `Đã quét ${result.scanned} liên hệ Google, nhập mới ${result.imported}.`,
          result.duplicates ? `Bỏ qua ${result.duplicates} người đã có trong Danh bạ (trùng SĐT, email hoặc tên).` : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
      await Promise.all([refreshSources(), qc.invalidateQueries({ queryKey: GOOGLE_KEY })]);
    },
    onError: (err) => setStatus(googleErrorText(err)),
  });

  const connect = useMutation({
    mutationFn: connectGoogleAccount,
    onMutate: () => setStatus(null),
    onSuccess: async (email) => {
      if (!email) {
        setStatus("Đã hủy kết nối Google.");
        return;
      }
      setStatus(`Đã kết nối ${email}. Đang đồng bộ…`);
      await qc.invalidateQueries({ queryKey: GOOGLE_KEY });
      sync.mutate(undefined);
    },
    onError: (err) => setStatus(googleErrorText(err)),
  });

  const disconnect = useMutation({
    mutationFn: deleteGoogleAccount,
    onSuccess: async () => {
      setStatus("Đã ngắt kết nối.");
      await qc.invalidateQueries({ queryKey: GOOGLE_KEY });
    },
    onError: (err) => setStatus(googleErrorText(err)),
  });

  if (!ready) return null;
  if (!session) return <Redirect href="/login" />;
  const busy = connect.isPending || sync.isPending;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={t.sourceGoogleTitle} onBack={() => (router.canGoBack() ? router.back() : router.replace("/sources" as never))} />
      <View style={styles.body}>
        <Text style={styles.hint}>{t.sourceGoogleHint}</Text>
        <Pressable style={[styles.primary, busy && styles.off]} disabled={busy} onPress={() => connect.mutate()}>
          <Text style={styles.primaryText}>{connect.isPending ? "Đang mở Google…" : t.sourceGoogleConnect}</Text>
        </Pressable>
        {accounts.isLoading ? <ActivityIndicator color={color.leaf} /> : null}
        {accounts.isError ? <Text style={styles.status}>{googleErrorText(accounts.error)}</Text> : null}
        {(accounts.data ?? []).length === 0 && !accounts.isLoading && !accounts.isError ? (
          <Text style={styles.empty}>{t.sourceGoogleEmpty}</Text>
        ) : null}
        {(accounts.data ?? []).map((acc) => (
          <View key={acc.id} style={styles.card}>
            <Text style={styles.email}>{acc.email}</Text>
            <Text style={styles.meta}>
              {acc.lastSyncedAt
                ? `Đồng bộ lần cuối: ${new Date(acc.lastSyncedAt).toLocaleString()} · ${acc.contactsCount} liên hệ`
                : "Chưa đồng bộ"}
            </Text>
            <View style={styles.row}>
              <Pressable style={styles.leafBtn} disabled={busy} onPress={() => sync.mutate(acc.id)}>
                <Text style={styles.leafText}>{sync.isPending ? "Đang đồng bộ…" : t.sourceGoogleSync}</Text>
              </Pressable>
              <Pressable onPress={() => disconnect.mutate(acc.id)} disabled={busy}>
                <Text style={styles.danger}>{t.sourceGoogleDisconnect}</Text>
              </Pressable>
            </View>
            {sync.isPending ? (
              <View style={styles.progressBox}>
                <ActivityIndicator size="small" color={color.leaf} />
                <Text style={styles.progressText}>Đang tải danh bạ Google…</Text>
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
