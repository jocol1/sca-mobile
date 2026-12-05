import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import {
  deleteSource,
  ignoreSourceDuplicate,
  isMutableSource,
  listSourceDuplicates,
  sourceKeyOf,
  type SourceDuplicate,
  type SourceRow,
} from "../lib/sca/sources";
import { t } from "../lib/strings";
import { color } from "../lib/theme";

/** Quét trùng danh bạ (web DuplicateReview): giữ A/B (xóa bên kia) hoặc bỏ qua cặp. */
export function SourceDuplicatesSheet({
  open,
  onClose,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const q = useQuery({
    queryKey: ["sca", "sources", "duplicates"],
    queryFn: () => listSourceDuplicates(true),
    enabled: open,
    staleTime: 0,
  });
  const [done, setDone] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  function close() {
    setDone(new Set());
    setMsg(null);
    onClose();
  }

  const visible = (q.data ?? []).filter((pair) => !done.has(pair.id));
  const current: SourceDuplicate | undefined = visible[0];

  async function run(action: () => Promise<void>, text: string) {
    if (!current || busy) return;
    setBusy(true);
    try {
      await action();
      setDone((prev) => new Set(prev).add(current.id));
      setMsg(text);
      onChanged();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Thao tác thất bại");
    } finally {
      setBusy(false);
    }
  }

  function keep(side: "a" | "b") {
    if (!current?.a || !current.b) return;
    const drop = side === "a" ? current.b : current.a;
    const keepRow = side === "a" ? current.a : current.b;
    void run(() => deleteSource(sourceKeyOf(drop)), `Đã giữ ${keepRow.full_name}, xóa bản trùng`);
  }

  const canDrop = (row: SourceRow | null) => Boolean(row && isMutableSource(row.source));

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Quét trùng</Text>
          <Text style={styles.hint}>
            {q.isLoading
              ? "Đang quét danh bạ…"
              : visible.length === 0
                ? "Không còn cặp nghi trùng."
                : `Còn ${visible.length} cặp · ${current?.reason ?? ""}`}
          </Text>
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
            {q.isLoading ? (
              <ActivityIndicator color={color.leaf} />
            ) : q.isError ? (
              <Text style={styles.empty}>{q.error instanceof Error ? q.error.message : "Không quét được."}</Text>
            ) : !current ? (
              <Text style={styles.empty}>Danh bạ sạch hoặc đã xử lý hết cặp.</Text>
            ) : (
              <>
                <Card side="A" row={current.a} />
                <Text style={styles.vs}>vs</Text>
                <Card side="B" row={current.b} />
              </>
            )}
            {msg ? <Text style={styles.msg}>{msg}</Text> : null}
          </ScrollView>
          <View style={styles.footer}>
            <Pressable onPress={close} style={styles.secondary}>
              <Text style={styles.secondaryText}>{t.close}</Text>
            </Pressable>
            {current ? (
              <View style={styles.actions}>
                <Pressable
                  style={[styles.btn, styles.btnGhost]}
                  disabled={busy}
                  onPress={() => void run(() => ignoreSourceDuplicate(current.id), "Đã bỏ qua cặp này")}
                >
                  <Text style={styles.btnGhostText}>Bỏ qua</Text>
                </Pressable>
                {canDrop(current.b) ? (
                  <Pressable style={styles.btn} disabled={busy} onPress={() => keep("a")}>
                    {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Giữ A</Text>}
                  </Pressable>
                ) : null}
                {canDrop(current.a) ? (
                  <Pressable style={styles.btn} disabled={busy} onPress={() => keep("b")}>
                    <Text style={styles.btnText}>Giữ B</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Card({ side, row }: { side: string; row: SourceRow | null }) {
  return (
    <View style={styles.pairCard}>
      <Text style={styles.side}>{side}</Text>
      <Text style={styles.name}>{row?.full_name || row?.nickname || "—"}</Text>
      <Text style={styles.meta}>
        {[row?.phone, row?.email, row?.company, row?.job_title].filter(Boolean).join(" · ") || "—"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.4)", justifyContent: "flex-end" },
  card: {
    backgroundColor: color.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    paddingBottom: 22,
    maxHeight: "90%",
  },
  title: { fontSize: 18, fontWeight: "800", color: color.leafText },
  hint: { marginTop: 4, marginBottom: 12, fontSize: 13, color: color.muted },
  empty: { fontSize: 14, color: color.muted, textAlign: "center", paddingVertical: 24 },
  pairCard: {
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 14,
    padding: 12,
    backgroundColor: color.slate50,
  },
  side: { fontSize: 11, fontWeight: "800", color: color.leaf },
  name: { marginTop: 4, fontSize: 16, fontWeight: "800", color: color.text },
  meta: { marginTop: 4, fontSize: 12, color: color.muted },
  vs: { textAlign: "center", fontWeight: "800", color: color.faint },
  msg: { fontSize: 13, color: color.leafText, fontWeight: "600" },
  footer: { marginTop: 12, gap: 10 },
  secondary: { alignSelf: "flex-start", paddingVertical: 8 },
  secondaryText: { fontWeight: "700", color: color.muted },
  actions: { flexDirection: "row", gap: 8 },
  btn: {
    flex: 1,
    backgroundColor: color.leaf,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    minHeight: 44,
    justifyContent: "center",
  },
  btnGhost: { backgroundColor: color.slate100 },
  btnText: { color: color.white, fontWeight: "800" },
  btnGhostText: { color: color.slate700, fontWeight: "700" },
});
