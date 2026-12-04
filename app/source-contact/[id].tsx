import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Phone, Plus, Sparkles, Trash2 } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ConvertToSmartSheet } from "../../components/ConvertToSmartSheet";
import { ScreenHeader } from "../../components/ScreenHeader";
import { useAuth } from "../../lib/auth";
import { fieldsFromValues, getDossier, listDossiers, saveDossier, setDossierStage } from "../../lib/api";
import { dossierHeadline, dossierMeta, initialsOf } from "../../lib/sca/core/person";
import { fieldLabel, t } from "../../lib/strings";
import { color } from "../../lib/theme";
import { asCoreDossier, SCA_CARD_KEYS, type ScaDossier, type ScaSavedField } from "../../lib/types";

type DetailTab = "info" | "relations" | "history" | "notes";

const TABS: { id: DetailTab; label: string }[] = [
  { id: "info", label: "Thông tin" },
  { id: "relations", label: "Quan hệ" },
  { id: "history", label: "Lịch sử" },
  { id: "notes", label: "Ghi chú" },
];

const REL_KEY = "source_relation";
const HIST_KEY = "source_history";
const NOTE_KEY = "source_note";

function valuesOf(fields: ScaSavedField[], key: string): string[] {
  return fields.filter((f) => f.key === key && f.value.trim()).map((f) => f.value.trim());
}

function replaceKey(fields: ScaSavedField[], key: string, values: string[]): ScaSavedField[] {
  const kept = fields.filter((f) => f.key !== key);
  return [
    ...kept,
    ...values
      .map((v) => v.trim())
      .filter(Boolean)
      .map((value) => ({ key, value, kind: "fact" as const, excerpt: value })),
  ];
}

/**
 * Contact Source detail — danh bạ thô (4 tab).
 * Không có hồ sơ nhân vật 8 tab.
 */
export default function SourceContactScreen() {
  const { session } = useAuth();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tab, setTab] = useState<DetailTab>("info");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [relations, setRelations] = useState<string[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [relDraft, setRelDraft] = useState("");
  const [histDraft, setHistDraft] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteResults, setPromoteResults] = useState<{ id: string; ok: boolean; error?: string }[] | null>(null);

  const q = useQuery({
    queryKey: ["sca-source-contact", id],
    queryFn: () => getDossier(String(id)),
    enabled: Boolean(session && id),
  });
  const sourceQ = useQuery({ queryKey: ["sca-sources"], queryFn: () => listDossiers("source"), enabled: Boolean(session) });
  const smartQ = useQuery({ queryKey: ["sca-people"], queryFn: () => listDossiers("smart"), enabled: Boolean(session) });
  const allDossiers = useMemo(
    () => [...(sourceQ.data ?? []), ...(smartQ.data ?? [])],
    [sourceQ.data, smartQ.data],
  );

  const dossier = q.data ?? null;

  useEffect(() => {
    if (dossier?.stage === "smart") router.replace(`/person/${dossier.id}`);
  }, [dossier?.id, dossier?.stage]);

  // Hydrate editor when query payload identity changes (avoid sync setState in effect).
  const seedKey = dossier
    ? `${dossier.id}:${dossier.fields.map((f) => `${f.key}=${f.value}`).join("|").slice(0, 200)}`
    : "";
  useEffect(() => {
    if (!dossier || dossier.stage === "smart") return;
    const next: Record<string, string> = {};
    for (const key of SCA_CARD_KEYS) {
      const value = dossier.fields.find((f) => f.key === key)?.value;
      if (value) next[key] = String(value);
    }
    queueMicrotask(() => {
      setDraft(next);
      setRelations(valuesOf(dossier.fields, REL_KEY));
      setHistory(valuesOf(dossier.fields, HIST_KEY));
      setNote(valuesOf(dossier.fields, NOTE_KEY)[0] || "");
    });
  }, [seedKey, dossier]);

  const headline = dossier ? dossierHeadline(asCoreDossier(dossier)) : "";
  const meta = dossier ? dossierMeta(asCoreDossier(dossier)) : null;

  async function persist(nextFields: ScaSavedField[]) {
    if (!dossier) throw new Error("Thiếu liên hệ.");
    return saveDossier({
      id: dossier.id,
      sourceText: dossier.sourceText || headline || t.directoryTitle,
      fields: nextFields,
      stage: "source",
    });
  }

  const saveInfo = useMutation({
    mutationFn: async () => {
      if (!dossier) throw new Error("Thiếu liên hệ.");
      let fields = dossier.fields.filter(
        (f) => !SCA_CARD_KEYS.includes(f.key as (typeof SCA_CARD_KEYS)[number]),
      );
      fields = [...fieldsFromValues(draft), ...fields];
      fields = replaceKey(fields, REL_KEY, relations);
      fields = replaceKey(fields, HIST_KEY, history);
      fields = replaceKey(fields, NOTE_KEY, note.trim() ? [note.trim()] : []);
      return persist(fields);
    },
    onMutate: () => setSaveState("saving"),
    onSuccess: async () => {
      setSaveState("saved");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-source-contact", id] }),
        qc.invalidateQueries({ queryKey: ["sca-sources"] }),
        qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
    },
    onError: () => setSaveState("error"),
  });

  const promoteRun = useMutation({
    mutationFn: async (rows: ScaDossier[]) => {
      const out: { id: string; ok: boolean; error?: string }[] = [];
      for (const row of rows) {
        try {
          await setDossierStage(row.id, "smart");
          out.push({ id: row.id, ok: true });
        } catch (err) {
          out.push({ id: row.id, ok: false, error: err instanceof Error ? err.message : "Lỗi" });
        }
      }
      return out;
    },
    onSuccess: async (results) => {
      setPromoteResults(results);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-sources"] }),
        qc.invalidateQueries({ queryKey: ["sca-people"] }),
        qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
        qc.invalidateQueries({ queryKey: ["sca-source-contact", id] }),
      ]);
    },
  });

  if (!session) return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={t.directoryTitle} onBack={() => router.replace("/(app)/sources")} />

      {q.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.leaf} />
        </View>
      ) : q.isError || !dossier ? (
        <View style={styles.center}>
          <Text style={styles.err}>{q.error?.message || t.loadError}</Text>
          <Pressable onPress={() => void q.refetch()}>
            <Text style={styles.link}>{t.retry}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.hero}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initialsOf(headline || "?")}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={2}>
                {headline || "—"}
              </Text>
              {meta && (meta.title || meta.company) ? (
                <Text style={styles.sub} numberOfLines={1}>
                  {[meta.title, meta.company].filter(Boolean).join(" · ")}
                </Text>
              ) : null}
              <View style={styles.badgeRow}>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>Source</Text>
                </View>
                <Text style={styles.badgeHint}>Chưa có hồ sơ Smart</Text>
              </View>
            </View>
          </View>

          <View style={styles.actionRow}>
            {meta?.phone ? (
              <Pressable style={styles.chip} onPress={() => void Linking.openURL(`tel:${meta.phone}`)}>
                <Phone size={14} color={color.leafText} />
                <Text style={styles.chipText}>Gọi</Text>
              </Pressable>
            ) : null}
            {draft.email ? (
              <Pressable style={styles.chip} onPress={() => void Linking.openURL(`mailto:${draft.email}`)}>
                <Mail size={14} color={color.leafText} />
                <Text style={styles.chipText}>Email</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={styles.promote}
              onPress={() => {
                setPromoteResults(null);
                setPromoteOpen(true);
              }}
            >
              <Sparkles size={14} color={color.white} />
              <Text style={styles.promoteText}>{t.promoteSmart}</Text>
            </Pressable>
          </View>

          <View style={styles.tabs}>
            {TABS.map((item) => {
              const on = tab === item.id;
              return (
                <Pressable key={item.id} onPress={() => setTab(item.id)} style={[styles.tab, on && styles.tabOn]}>
                  <Text style={[styles.tabText, on && styles.tabTextOn]}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {tab === "info" ? (
              <>
                {SCA_CARD_KEYS.map((key) => (
                  <View key={key} style={styles.field}>
                    <Text style={styles.label}>{fieldLabel(key)}</Text>
                    <TextInput
                      value={draft[key] ?? ""}
                      onChangeText={(value) => {
                        setSaveState("idle");
                        setDraft((c) => ({ ...c, [key]: value }));
                      }}
                      style={styles.input}
                      placeholderTextColor={color.faint}
                    />
                  </View>
                ))}
              </>
            ) : null}

            {tab === "relations" ? (
              <LineList
                title="Người liên quan"
                hint="Ghi nhanh quan hệ ở Source (tên · vai trò)."
                items={relations}
                draft={relDraft}
                onDraft={setRelDraft}
                onAdd={() => {
                  if (!relDraft.trim() || !dossier) return;
                  const next = [...relations, relDraft.trim()];
                  setRelations(next);
                  setRelDraft("");
                  void persist(
                    replaceKey(
                      replaceKey(replaceKey(dossier.fields, REL_KEY, next), HIST_KEY, history),
                      NOTE_KEY,
                      note.trim() ? [note.trim()] : [],
                    ),
                  ).then(() => {
                    setSaveState("saved");
                    void qc.invalidateQueries({ queryKey: ["sca-source-contact", id] });
                  });
                }}
                onRemove={(index) => {
                  if (!dossier) return;
                  const next = relations.filter((_, i) => i !== index);
                  setRelations(next);
                  void persist(
                    replaceKey(
                      replaceKey(replaceKey(dossier.fields, REL_KEY, next), HIST_KEY, history),
                      NOTE_KEY,
                      note.trim() ? [note.trim()] : [],
                    ),
                  ).then(() => {
                    setSaveState("saved");
                    void qc.invalidateQueries({ queryKey: ["sca-source-contact", id] });
                  });
                }}
              />
            ) : null}

            {tab === "history" ? (
              <LineList
                title="Lịch sử"
                hint="Mốc tiếp xúc / thay đổi liên quan contact."
                items={history}
                draft={histDraft}
                onDraft={setHistDraft}
                onAdd={() => {
                  if (!histDraft.trim() || !dossier) return;
                  const next = [...history, histDraft.trim()];
                  setHistory(next);
                  setHistDraft("");
                  void persist(
                    replaceKey(
                      replaceKey(replaceKey(dossier.fields, HIST_KEY, next), REL_KEY, relations),
                      NOTE_KEY,
                      note.trim() ? [note.trim()] : [],
                    ),
                  ).then(() => {
                    setSaveState("saved");
                    void qc.invalidateQueries({ queryKey: ["sca-source-contact", id] });
                  });
                }}
                onRemove={(index) => {
                  if (!dossier) return;
                  const next = history.filter((_, i) => i !== index);
                  setHistory(next);
                  void persist(
                    replaceKey(
                      replaceKey(replaceKey(dossier.fields, HIST_KEY, next), REL_KEY, relations),
                      NOTE_KEY,
                      note.trim() ? [note.trim()] : [],
                    ),
                  ).then(() => {
                    setSaveState("saved");
                    void qc.invalidateQueries({ queryKey: ["sca-source-contact", id] });
                  });
                }}
              />
            ) : null}

            {tab === "notes" ? (
              <View style={{ gap: 12 }}>
                <View style={styles.field}>
                  <Text style={styles.label}>Ghi chú Source</Text>
                  <TextInput
                    value={note}
                    onChangeText={(value) => {
                      setNote(value);
                      setSaveState("idle");
                    }}
                    style={[styles.input, styles.noteInput]}
                    multiline
                    textAlignVertical="top"
                    placeholder="Ghi chú gắn contact danh bạ thô…"
                    placeholderTextColor={color.faint}
                  />
                </View>
                {dossier.sourceText.trim() ? (
                  <View style={styles.field}>
                    <Text style={styles.label}>Nguồn nhập</Text>
                    <Text style={styles.sourceText}>{dossier.sourceText}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            <Text style={styles.saveHint}>
              {saveState === "saving"
                ? t.saving
                : saveState === "saved"
                  ? "Đã lưu"
                  : saveState === "error"
                    ? saveInfo.error?.message || "Lỗi lưu"
                    : "Danh bạ thô — chưa phải hồ sơ nhân vật Smart."}
            </Text>
          </ScrollView>

          <View style={styles.saveBar}>
            <Pressable
              style={[styles.saveBtn, saveInfo.isPending && styles.saveOff]}
              disabled={saveInfo.isPending}
              onPress={() => saveInfo.mutate()}
            >
              <Text style={styles.saveBtnText}>{saveInfo.isPending ? t.saving : t.save}</Text>
            </Pressable>
          </View>

          <ConvertToSmartSheet
            open={promoteOpen}
            rows={[dossier]}
            allDossiers={allDossiers}
            busy={promoteRun.isPending}
            results={promoteResults}
            onClose={() => setPromoteOpen(false)}
            onConfirm={(rows) => promoteRun.mutate(rows)}
            onOpenSmart={(dossierId) => router.replace(`/person/${dossierId}`)}
          />
        </>
      )}
    </SafeAreaView>
  );
}

function LineList({
  title,
  hint,
  items,
  draft,
  onDraft,
  onAdd,
  onRemove,
}: {
  title: string;
  hint: string;
  items: string[];
  draft: string;
  onDraft: (v: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
}) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.label}>{title}</Text>
      <Text style={styles.saveHint}>{hint}</Text>
      {items.length === 0 ? <Text style={styles.emptyHint}>Chưa có mục nào.</Text> : null}
      {items.map((item, index) => (
        <View key={`${item}-${index}`} style={styles.lineRow}>
          <Text style={styles.lineText}>{item}</Text>
          <Pressable onPress={() => onRemove(index)} hitSlop={8}>
            <Trash2 size={16} color={color.danger} />
          </Pressable>
        </View>
      ))}
      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={onDraft}
          style={[styles.input, { flex: 1 }]}
          placeholder="Thêm…"
          placeholderTextColor={color.faint}
        />
        <Pressable style={styles.addBtn} onPress={onAdd}>
          <Plus size={18} color={color.white} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 24 },
  err: { color: color.danger, textAlign: "center" },
  link: { color: color.leaf, fontWeight: "700" },

  hero: {
    flexDirection: "row",
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    alignItems: "center",
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: color.leafSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 22, fontWeight: "800", color: color.leafText },
  name: { fontSize: 20, fontWeight: "800", color: color.text },
  sub: { marginTop: 2, fontSize: 13, color: color.muted },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  badge: {
    backgroundColor: color.slate100,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 11, fontWeight: "700", color: color.slate600 },
  badgeHint: { fontSize: 11, color: color.faint },

  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.leafBorder,
    backgroundColor: color.leafSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: { fontSize: 13, fontWeight: "700", color: color.leafText },
  promote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    backgroundColor: color.leaf,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  promoteText: { fontSize: 13, fontWeight: "700", color: color.white },

  tabs: {
    flexDirection: "row",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.slate200,
    paddingHorizontal: 8,
  },
  tab: { flex: 1, paddingVertical: 10, alignItems: "center" },
  tabOn: { borderBottomWidth: 2, borderBottomColor: color.leaf },
  tabText: { fontSize: 13, fontWeight: "600", color: color.muted },
  tabTextOn: { color: color.leafText },

  body: { padding: 16, paddingBottom: 40, gap: 4 },
  field: { marginBottom: 12 },
  label: { fontSize: 12, fontWeight: "700", color: color.muted, marginBottom: 6 },
  input: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.slate50,
    paddingHorizontal: 12,
    fontSize: 15,
    color: color.text,
  },
  noteInput: { minHeight: 140, paddingTop: 12 },
  sourceText: { fontSize: 14, lineHeight: 21, color: color.slate700 },
  saveHint: { marginTop: 4, fontSize: 12, color: color.muted, lineHeight: 17 },
  emptyHint: { fontSize: 13, color: color.faint },

  lineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  lineText: { flex: 1, fontSize: 14, color: color.text },
  addRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },

  saveBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.slate200,
    padding: 12,
    paddingBottom: 20,
    backgroundColor: color.white,
  },
  saveBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  saveOff: { opacity: 0.6 },
  saveBtnText: { color: color.white, fontWeight: "700" },
});
