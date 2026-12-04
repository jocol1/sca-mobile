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
import { Check } from "lucide-react-native";
import { findSmartDuplicatePairs } from "../lib/sca/core/duplicates";
import { dossierHeadline, dossierMeta } from "../lib/sca/core/person";
import { isBlockingIssue, promoteByDefault, promoteIssues, type ScaPromoteIssue } from "../lib/sca/core/promoteCheck";
import { scoreDirectoryQuality } from "../lib/sca/core/quality";
import { t } from "../lib/strings";
import { color } from "../lib/theme";
import { asCoreDossier, type ScaDossier } from "../lib/types";

const PROMOTE_ISSUE_LABEL: Record<ScaPromoteIssue, string> = {
  already_smart: "Đã là Smart Contact",
  dup: "Nghi trùng (SĐT/email)",
  missing_name: "Thiếu tên",
  missing_contact: "Thiếu SĐT hoặc email",
  bad_format: "SĐT/email sai định dạng",
  same_name_smart: "Trùng tên với Smart khác",
};

function issuesForDossier(row: ScaDossier, all: ScaDossier[]): ScaPromoteIssue[] {
  const core = asCoreDossier(row);
  const meta = dossierMeta(core);
  const email = row.fields.find((field) => field.key === "email")?.value ?? "";
  const quality = scoreDirectoryQuality({
    full_name: row.displayName,
    nickname: meta.alias,
    phone: meta.phone,
    email,
    company: meta.company,
    job_title: meta.title,
  });
  const pairs = findSmartDuplicatePairs(all.map(asCoreDossier));
  const name = dossierHeadline(core).trim().toLowerCase();
  return promoteIssues({
    quality,
    alreadySmart: row.stage === "smart",
    suspectedDup: pairs.some((pair) => pair.a.id === row.id || pair.b.id === row.id),
    sameNameSmart: all.some(
      (other) =>
        other.id !== row.id &&
        other.stage === "smart" &&
        dossierHeadline(asCoreDossier(other)).trim().toLowerCase() === name,
    ),
  });
}

type Result = { id: string; ok: boolean; error?: string };

/**
 * Source → Smart: chọn → kiểm tra dữ liệu → xác nhận (parity CRM ConvertToSmartModal).
 */
export function ConvertToSmartSheet({
  open,
  rows,
  allDossiers,
  busy,
  results,
  onClose,
  onConfirm,
  onOpenSmart,
}: {
  open: boolean;
  rows: ScaDossier[];
  allDossiers: ScaDossier[];
  busy: boolean;
  results: Result[] | null;
  onClose: () => void;
  onConfirm: (picked: ScaDossier[]) => void;
  onOpenSmart: (dossierId: string) => void;
}) {
  const [step, setStep] = useState(0);
  const [chosen, setChosen] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (!open) {
      setStep(0);
      setChosen(null);
    }
  }, [open]);

  const picked = chosen ?? new Set(rows.map((r) => r.id));

  const issuesById = useMemo(() => {
    const map = new Map<string, ScaPromoteIssue[]>();
    for (const row of rows) map.set(row.id, issuesForDossier(row, allDossiers));
    return map;
  }, [rows, allDossiers]);

  const selectedRows = rows.filter((row) => picked.has(row.id));
  const done = Boolean(results);
  const okResults = (results ?? []).filter((r) => r.ok);
  const firstOk = okResults[0]?.id;

  function toggle(id: string, blocked = false) {
    if (blocked) return;
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setChosen(next);
  }

  function goCheck() {
    setChosen(new Set([...picked].filter((id) => promoteByDefault(issuesById.get(id) ?? []))));
    setStep(1);
  }

  function close() {
    setStep(0);
    setChosen(null);
    onClose();
  }

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Chuyển sang Smart Contact</Text>

          <View style={styles.steps}>
            {["Chọn contact", "Kiểm tra dữ liệu"].map((label, index) => {
              const active = index === step && !done;
              const passed = index < step || done;
              return (
                <View key={label} style={styles.stepItem}>
                  <View style={[styles.stepDot, (active || passed) && styles.stepDotOn]}>
                    {passed ? <Check size={12} color="#fff" strokeWidth={3} /> : <Text style={styles.stepNum}>{index + 1}</Text>}
                  </View>
                  <Text style={[styles.stepLabel, active && styles.stepLabelOn]} numberOfLines={1}>
                    {label}
                  </Text>
                </View>
              );
            })}
          </View>

          <ScrollView style={styles.list} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
            {done ? (
              (results ?? []).map((result) => {
                const row = rows.find((r) => r.id === result.id);
                return (
                  <View key={result.id} style={styles.row}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {row ? dossierHeadline(asCoreDossier(row)) : result.id}
                    </Text>
                    <Text style={result.ok ? styles.ok : styles.bad}>
                      {result.ok ? "Đã chuyển" : result.error || "Lỗi"}
                    </Text>
                  </View>
                );
              })
            ) : step === 0 ? (
              <>
                <Text style={styles.hint}>Chọn contact Source cần chuyển. Bước sau sẽ kiểm tra trùng / thiếu dữ liệu.</Text>
                <Text style={styles.count}>Đã chọn {selectedRows.length}</Text>
                {rows.map((row) => {
                  const meta = dossierMeta(asCoreDossier(row));
                  const on = picked.has(row.id);
                  return (
                    <Pressable key={row.id} style={styles.row} onPress={() => toggle(row.id)}>
                      <Tick on={on} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.rowName} numberOfLines={1}>
                          {dossierHeadline(asCoreDossier(row))}
                        </Text>
                        <Text style={styles.rowMeta} numberOfLines={1}>
                          {[meta.title, meta.company].filter(Boolean).join(" · ") || "—"}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </>
            ) : (
              <>
                <Text style={styles.hint}>
                  Đỏ = chặn chuyển. Vàng = cảnh báo (vẫn có thể chuyển). Bỏ tick mục không muốn.
                </Text>
                {rows.map((row) => {
                  const issues = issuesById.get(row.id) ?? [];
                  const blocked = issues.some(isBlockingIssue);
                  const on = picked.has(row.id);
                  return (
                    <Pressable
                      key={row.id}
                      style={[styles.row, blocked && styles.rowBlocked]}
                      onPress={() => toggle(row.id, blocked)}
                    >
                      <Tick on={on} disabled={blocked} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.rowName} numberOfLines={1}>
                          {dossierHeadline(asCoreDossier(row))}
                        </Text>
                        {issues.length === 0 ? (
                          <Text style={styles.ok}>Sẵn sàng chuyển</Text>
                        ) : (
                          <View style={styles.chips}>
                            {issues.map((issue) => (
                              <View
                                key={issue}
                                style={[styles.chip, isBlockingIssue(issue) ? styles.chipBad : styles.chipWarn]}
                              >
                                <Text
                                  style={[styles.chipText, isBlockingIssue(issue) ? styles.chipTextBad : styles.chipTextWarn]}
                                >
                                  {PROMOTE_ISSUE_LABEL[issue]}
                                </Text>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </>
            )}
          </ScrollView>

          <View style={styles.footer}>
            {step > 0 && !done ? (
              <Pressable onPress={() => setStep(0)} style={styles.secondary}>
                <Text style={styles.secondaryText}>Quay lại</Text>
              </Pressable>
            ) : (
              <Pressable onPress={close} style={styles.secondary}>
                <Text style={styles.secondaryText}>{t.close}</Text>
              </Pressable>
            )}

            {done ? (
              firstOk ? (
                <Pressable
                  style={styles.primary}
                  onPress={() => {
                    close();
                    onOpenSmart(firstOk);
                  }}
                >
                  <Text style={styles.primaryText}>Mở hồ sơ Smart</Text>
                </Pressable>
              ) : null
            ) : step === 0 ? (
              <Pressable
                style={[styles.primary, selectedRows.length === 0 && styles.primaryOff]}
                disabled={selectedRows.length === 0}
                onPress={goCheck}
              >
                <Text style={styles.primaryText}>Tiếp theo</Text>
              </Pressable>
            ) : (
              <Pressable
                style={[styles.primary, (busy || selectedRows.length === 0) && styles.primaryOff]}
                disabled={busy || selectedRows.length === 0}
                onPress={() => onConfirm(selectedRows)}
              >
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryText}>Xác nhận chuyển ({selectedRows.length})</Text>
                )}
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Tick({ on, disabled }: { on: boolean; disabled?: boolean }) {
  return (
    <View style={[styles.tick, on && styles.tickOn, disabled && { opacity: 0.35 }]}>
      {on ? <Check size={12} color="#fff" strokeWidth={3} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.4)", justifyContent: "flex-end" },
  card: {
    backgroundColor: color.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: "88%",
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  title: { fontSize: 18, fontWeight: "800", color: color.leafText, marginBottom: 12 },
  steps: { flexDirection: "row", gap: 12, marginBottom: 12 },
  stepItem: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: color.slate100,
    alignItems: "center",
    justifyContent: "center",
  },
  stepDotOn: { backgroundColor: color.leaf },
  stepNum: { fontSize: 11, fontWeight: "800", color: color.muted },
  stepLabel: { flex: 1, fontSize: 12, fontWeight: "600", color: color.muted },
  stepLabelOn: { color: color.text },
  list: { maxHeight: 360 },
  hint: { fontSize: 13, color: color.muted, lineHeight: 18, marginBottom: 4 },
  count: { fontSize: 13, fontWeight: "700", color: color.text, marginBottom: 4 },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 12,
    padding: 10,
    backgroundColor: color.white,
  },
  rowBlocked: { backgroundColor: color.slate50 },
  rowName: { fontSize: 14, fontWeight: "700", color: color.text },
  rowMeta: { marginTop: 2, fontSize: 12, color: color.muted },
  ok: { marginTop: 2, fontSize: 12, fontWeight: "600", color: color.emerald },
  bad: { fontSize: 12, fontWeight: "700", color: color.danger },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 6 },
  chip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  chipBad: { backgroundColor: color.rose50 },
  chipWarn: { backgroundColor: "#fffbeb" },
  chipText: { fontSize: 11, fontWeight: "700" },
  chipTextBad: { color: color.danger },
  chipTextWarn: { color: "#92400e" },
  tick: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: color.slate200,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  tickOn: { backgroundColor: color.leaf, borderColor: color.leaf },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10, marginTop: 12 },
  secondary: { paddingHorizontal: 12, paddingVertical: 12 },
  secondaryText: { fontWeight: "700", color: color.muted },
  primary: {
    flex: 1,
    backgroundColor: color.leaf,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  primaryOff: { opacity: 0.5 },
  primaryText: { color: color.white, fontWeight: "700", fontSize: 14 },
});
