import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, MessageCircle, Phone, Sparkles, Trash2 } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "../../components/ScreenHeader";
import { SCA_DOSSIERS_KEY, useScaDossierList } from "../../hooks/sca/useScaDossierList";
import { useAuth } from "../../lib/auth";
import { initialsOf, zaloHref } from "../../lib/sca/core/person";
import {
  createSource,
  deleteSource,
  getSource,
  isMutableSource,
  listSmartSourceKeys,
  promoteSources,
  promoteSummary,
  SOURCE_EDIT_KEYS,
  SOURCE_EDIT_LABELS,
  SOURCE_SMART_KEYS,
  sourceHref,
  SOURCES_KEY,
  updateSource,
  type SourceEditKey,
  type SourceRow,
} from "../../lib/sca/sources";
import { t } from "../../lib/strings";
import { scaAlert, scaConfirm } from "../../lib/sca/confirm";
import { color } from "../../lib/theme";

type Draft = Partial<Record<SourceEditKey, string>>;

const MULTILINE: SourceEditKey[] = ["address", "notes"];
const KEYBOARD: Partial<Record<SourceEditKey, "phone-pad" | "email-address" | "numbers-and-punctuation">> = {
  phone: "phone-pad",
  email: "email-address",
  birthday: "numbers-and-punctuation",
};

function draftOf(row: SourceRow): Draft {
  const out: Draft = {};
  for (const key of SOURCE_EDIT_KEYS) {
    const value = row[key];
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

/** Liên hệ danh bạ: xem, sửa, xóa, nâng lên Smart. `id` = `source:ref` hoặc `new`. */
export default function SourceContactScreen() {
  const { session, ready } = useAuth();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ id: string }>();
  const key = decodeURIComponent(String(params.id ?? ""));
  const isNew = key === "new";
  const [draft, setDraft] = useState<Draft>({});
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);

  const q = useQuery({
    queryKey: ["sca", "sources", "one", key],
    queryFn: () => getSource(key),
    enabled: Boolean(session && key && !isNew),
  });
  const smartQ = useQuery({ queryKey: SOURCE_SMART_KEYS, queryFn: listSmartSourceKeys, enabled: Boolean(session) });
  const dossierQ = useScaDossierList();
  const row = q.data ?? null;
  const editable = isNew || (row ? isMutableSource(row.source) : false);
  const isSmart = useMemo(() => (smartQ.data ?? []).includes(key), [smartQ.data, key]);

  useEffect(() => {
    if (row && !dirty) queueMicrotask(() => setDraft(draftOf(row)));
  }, [row, dirty]);

  async function refreshLists() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: SOURCES_KEY }),
      qc.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY }),
    ]);
  }

  const save = useMutation({
    mutationFn: async () => {
      if (isNew) return createSource(draft);
      await updateSource(key, draft);
      return key;
    },
    onSuccess: async (savedKey) => {
      setDirty(false);
      setSaved(true);
      await refreshLists();
      if (isNew) router.replace(sourceHref(savedKey) as never);
    },
    onError: (err) => scaAlert(err instanceof Error ? err.message : "Không lưu được."),
  });

  const remove = useMutation({
    mutationFn: () => deleteSource(key),
    onSuccess: async () => {
      await refreshLists();
      router.back();
    },
    onError: (err) => scaAlert(err instanceof Error ? err.message : "Không xóa được."),
  });

  const promote = useMutation({
    mutationFn: () => promoteSources([key]),
    onSuccess: async (outcome) => {
      await refreshLists();
      const id = outcome.results.find((item) => item.ok)?.dossierId;
      if (id) router.push(`/sca/${id}`);
      else scaAlert(promoteSummary(outcome));
    },
    onError: (err) => scaAlert(err instanceof Error ? err.message : "Không nâng được."),
  });

  function openSmart() {
    const dossier = (dossierQ.data ?? []).find((item) => item.sourceKey === key);
    if (dossier) router.push(`/sca/${dossier.id}`);
    else promote.mutate();
  }

  function setField(field: SourceEditKey, value: string) {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setDirty(true);
    setSaved(false);
  }

  function confirmDelete() {
    void scaConfirm(`Xóa "${draft.full_name || "liên hệ này"}" khỏi danh bạ?`, "Xóa", t.close, true).then((ok) => {
      if (ok) remove.mutate();
    });
  }

  if (!ready) return null;
  if (!session) return <Redirect href="/login" />;

  const name = draft.full_name?.trim() || draft.nickname?.trim() || (isNew ? "Liên hệ mới" : "");
  const phone = row?.phone?.trim() || row?.phone_landline?.trim() || "";
  const email = row?.email?.trim() || "";
  const zalo = zaloHref(row?.zalo?.trim() || phone);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScreenHeader
        title={isNew ? t.addContact : t.directoryTitle}
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/sources" as never))}
      />
      {!isNew && q.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.leaf} />
        </View>
      ) : !isNew && (q.isError || !row) ? (
        <View style={styles.center}>
          <Text style={styles.muted}>{q.error instanceof Error ? q.error.message : "Không tìm thấy liên hệ"}</Text>
          <Pressable style={styles.ghostBtn} onPress={() => void q.refetch()}>
            <Text style={styles.ghostText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <View style={styles.hero}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initialsOf(name || "?")}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={2}>
                  {name || "—"}
                </Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {[row?.job_title, row?.company].filter(Boolean).join(" · ") ||
                    (isNew ? "Danh bạ" : isSmart ? "Đã là Smart Contact" : "Source")}
                </Text>
              </View>
            </View>

            {!isNew ? (
              <View style={styles.actions}>
                <QuickAction
                  label="Gọi"
                  disabled={!phone}
                  onPress={() => void Linking.openURL(`tel:${phone}`)}
                  icon={<Phone size={18} color={phone ? color.blue700 : color.faint} />}
                />
                <QuickAction
                  label="Zalo"
                  disabled={!zalo}
                  onPress={() => zalo && void Linking.openURL(zalo)}
                  icon={<MessageCircle size={18} color={zalo ? color.blue700 : color.faint} />}
                />
                <QuickAction
                  label="Email"
                  disabled={!email}
                  onPress={() => void Linking.openURL(`mailto:${email}`)}
                  icon={<Mail size={18} color={email ? color.blue700 : color.faint} />}
                />
              </View>
            ) : null}

            {!isNew ? (
              <Pressable
                style={styles.smartBtn}
                disabled={promote.isPending}
                onPress={() => (isSmart ? openSmart() : promote.mutate())}
              >
                {promote.isPending ? (
                  <ActivityIndicator color={color.white} />
                ) : (
                  <Sparkles size={16} color={color.white} />
                )}
                <Text style={styles.smartText}>{isSmart ? "Mở hồ sơ Smart" : t.promoteSmart}</Text>
              </Pressable>
            ) : null}

            {!editable ? (
              <Text style={styles.note}>Liên hệ này đồng bộ từ hệ thống nên chỉ xem, không sửa được.</Text>
            ) : null}

            <View style={styles.card}>
              {SOURCE_EDIT_KEYS.map((field) => (
                <View key={field} style={styles.field}>
                  <Text style={styles.label}>{SOURCE_EDIT_LABELS[field]}</Text>
                  <TextInput
                    value={draft[field] ?? ""}
                    onChangeText={(value) => setField(field, value)}
                    editable={editable}
                    multiline={MULTILINE.includes(field)}
                    keyboardType={KEYBOARD[field] ?? "default"}
                    autoCapitalize={field === "email" ? "none" : "sentences"}
                    placeholder={field === "birthday" ? "1990-05-20" : ""}
                    placeholderTextColor={color.faint}
                    style={[styles.input, MULTILINE.includes(field) && styles.inputMulti, !editable && styles.inputLocked]}
                  />
                </View>
              ))}
            </View>

            {editable ? (
              <Pressable
                style={[styles.saveBtn, (!dirty || save.isPending) && styles.saveOff]}
                disabled={!dirty || save.isPending}
                onPress={() => save.mutate()}
              >
                <Text style={styles.saveText}>
                  {save.isPending ? "Đang lưu…" : saved && !dirty ? "Đã lưu" : isNew ? "Tạo liên hệ" : "Lưu thay đổi"}
                </Text>
              </Pressable>
            ) : null}

            {!isNew && editable ? (
              <Pressable style={styles.deleteBtn} disabled={remove.isPending} onPress={confirmDelete}>
                <Trash2 size={16} color={color.rose} />
                <Text style={styles.deleteText}>Xóa liên hệ</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

function QuickAction({
  label,
  icon,
  onPress,
  disabled,
}: {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable style={[styles.quick, disabled && { opacity: 0.45 }]} disabled={disabled} onPress={onPress}>
      {icon}
      <Text style={styles.quickText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.slate50 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  body: { padding: 16, gap: 14, paddingBottom: 40 },
  hero: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: color.blue50,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 20, fontWeight: "800", color: color.blue700 },
  name: { fontSize: 22, fontWeight: "800", color: color.text, letterSpacing: -0.4 },
  muted: { fontSize: 14, color: color.muted },
  note: { fontSize: 13, color: color.muted, fontStyle: "italic" },
  actions: { flexDirection: "row", gap: 10 },
  quick: {
    flex: 1,
    minHeight: 56,
    borderRadius: 12,
    backgroundColor: color.white,
    borderWidth: 1,
    borderColor: color.slate200,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  quickText: { fontSize: 12, fontWeight: "600", color: color.slate700 },
  smartBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: color.violet,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  smartText: { color: color.white, fontWeight: "700", fontSize: 15 },
  card: {
    backgroundColor: color.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    padding: 14,
    gap: 12,
  },
  field: { gap: 4 },
  label: { fontSize: 12, fontWeight: "600", color: color.muted },
  input: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: color.text,
    backgroundColor: color.white,
  },
  inputMulti: { minHeight: 88, textAlignVertical: "top" },
  inputLocked: { backgroundColor: color.slate50, color: color.slate700 },
  saveBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: color.blue700,
    alignItems: "center",
    justifyContent: "center",
  },
  saveOff: { opacity: 0.5 },
  saveText: { color: color.white, fontWeight: "700", fontSize: 15 },
  deleteBtn: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.rose50,
    backgroundColor: color.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  deleteText: { color: color.rose, fontWeight: "700" },
  ghostBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  ghostText: { color: color.slate700, fontWeight: "600" },
});
