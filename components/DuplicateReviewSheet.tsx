import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { mergeDossiers } from "../lib/api";
import { findSmartDuplicatePairs } from "../lib/sca/core/duplicates";
import { dossierHeadline, dossierMeta } from "../lib/sca/core/person";
import { t } from "../lib/strings";
import { color } from "../lib/theme";
import { asCoreDossier, type ScaDossier } from "../lib/types";

/** Quét trùng Source — giữ A/B hoặc bỏ qua (parity CRM DuplicateReview). */
export function DuplicateReviewSheet({
  open,
  rows,
  onClose,
  onChanged,
}: {
  open: boolean;
  rows: ScaDossier[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const pairs = useMemo(
    () =>
      findSmartDuplicatePairs(rows.map(asCoreDossier)).map((pair) => ({
        id: `${pair.a.id}:${pair.b.id}`,
        a: rows.find((row) => row.id === pair.a.id) ?? rows[0],
        b: rows.find((row) => row.id === pair.b.id) ?? rows[0],
        reason: pair.reason,
      })),
    [rows],
  );
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) {
      setIndex(0);
      setDoneMsg(null);
      setSkipped(new Set());
    }
  }, [open]);

  const visible = pairs.filter((p) => !skipped.has(p.id));
  const current = visible[Math.min(index, Math.max(0, visible.length - 1))];

  async function keep(side: "a" | "b") {
    if (!current || busy) return;
    setBusy(true);
    try {
      const keepRow = side === "a" ? current.a : current.b;
      const dropRow = side === "a" ? current.b : current.a;
      await mergeDossiers(keepRow, dropRow);
      setSkipped((s) => new Set(s).add(current.id));
      setDoneMsg(`Đã gộp vào ${dossierHeadline(asCoreDossier(keepRow))}`);
      onChanged();
      setIndex(0);
    } catch (err) {
      setDoneMsg(err instanceof Error ? err.message : "Gộp thất bại");
    } finally {
      setBusy(false);
    }
  }

  async function dismissPair() {
    if (!current || busy) return;
    setBusy(true);
    try {
      // Bỏ qua: archive phía sau (b) như “không phải trùng cần xử lý ngay” — chỉ skip UI.
      setSkipped((s) => new Set(s).add(current.id));
      setDoneMsg("Đã bỏ qua cặp này");
      setIndex(0);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Quét trùng</Text>
          <Text style={styles.hint}>
            {visible.length === 0
              ? "Không còn cặp nghi trùng."
              : `Còn ${visible.length} cặp · ${current?.reason ?? ""}`}
          </Text>

          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
            {!current ? (
              <Text style={styles.empty}>Danh bạ sạch hoặc đã xử lý hết cặp.</Text>
            ) : (
              <>
                <Card side="A" dossier={current.a} />
                <Text style={styles.vs}>vs</Text>
                <Card side="B" dossier={current.b} />
              </>
            )}
            {doneMsg ? <Text style={styles.msg}>{doneMsg}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.secondary}>
              <Text style={styles.secondaryText}>{t.close}</Text>
            </Pressable>
            {current ? (
              <View style={styles.actions}>
                <Pressable style={[styles.btn, styles.btnGhost]} disabled={busy} onPress={() => void dismissPair()}>
                  <Text style={styles.btnGhostText}>Bỏ qua</Text>
                </Pressable>
                <Pressable style={styles.btn} disabled={busy} onPress={() => void keep("a")}>
                  {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Giữ A</Text>}
                </Pressable>
                <Pressable style={styles.btn} disabled={busy} onPress={() => void keep("b")}>
                  <Text style={styles.btnText}>Giữ B</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Card({ side, dossier }: { side: string; dossier: ScaDossier }) {
  const meta = dossierMeta(asCoreDossier(dossier));
  return (
    <View style={styles.pairCard}>
      <Text style={styles.side}>{side}</Text>
      <Text style={styles.name}>{dossierHeadline(asCoreDossier(dossier))}</Text>
      <Text style={styles.meta}>{[meta.phone, meta.company, meta.title].filter(Boolean).join(" · ") || "—"}</Text>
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
