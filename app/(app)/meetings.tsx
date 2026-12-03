import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Sparkles } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ModuleScreen } from "../../components/ModuleScreen";
import {
  askChatAi,
  createMeeting,
  deleteMeeting,
  listDossiers,
  listMeetings,
  updateMeeting,
} from "../../lib/api";
import { summarizeDossier } from "../../lib/chatAi";
import { useScaLayout } from "../../lib/layout";
import { t } from "../../lib/strings";
import { color } from "../../lib/theme";
import type { ScaMeeting, ScaMeetingStatus } from "../../lib/types";

type Filter = "all" | "upcoming" | "past";

const emptyForm = () => ({
  title: "",
  location: "",
  notes: "",
  when: new Date().toISOString().slice(0, 16),
  dossierId: null as string | null,
  status: "planned" as ScaMeetingStatus,
});

export default function MeetingsScreen() {
  const qc = useQueryClient();
  const router = useRouter();
  const { tablet } = useScaLayout();
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ScaMeeting | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [brief, setBrief] = useState<string | null>(null);
  const people = useQuery({ queryKey: ["sca-people"], queryFn: () => listDossiers("smart") });
  const q = useQuery({ queryKey: ["sca-meetings", filter], queryFn: () => listMeetings({ filter }) });
  const allMeetings = useQuery({ queryKey: ["sca-meetings", "all"], queryFn: () => listMeetings({ filter: "all" }) });

  const prepPerson = useMemo(
    () => (people.data ?? []).find((p) => p.id === form.dossierId) ?? null,
    [people.data, form.dossierId],
  );
  const pastWithPerson = useMemo(() => {
    if (!form.dossierId) return [];
    return (allMeetings.data ?? [])
      .filter((m) => m.dossierId === form.dossierId && m.id !== editing?.id)
      .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
      .slice(0, 3);
  }, [allMeetings.data, form.dossierId, editing?.id]);
  const counselHint =
    prepPerson?.fields.find((f) => f.key === "counsel")?.value ||
    prepPerson?.fields.find((f) => f.key === "counsel_ask")?.value ||
    "";

  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["sca-meetings"] }),
      qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
    ]);
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!form.dossierId) throw new Error(t.meetingPersonRequired);
      const payload = {
        title: form.title,
        location: form.location,
        notes: form.notes,
        startsAt: new Date(form.when).toISOString(),
        dossierId: form.dossierId,
        status: form.status,
      };
      if (editing) return updateMeeting(editing.id, payload);
      return createMeeting(payload);
    },
    onSuccess: async () => {
      setOpen(false);
      setEditing(null);
      setForm(emptyForm());
      setFormError(null);
      await invalidate();
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteMeeting(id),
    onSuccess: async () => {
      setOpen(false);
      setEditing(null);
      await invalidate();
    },
  });

  const prepAi = useMutation({
    mutationFn: async () => {
      if (!prepPerson) throw new Error("Chọn Smart Contact trước.");
      const past = pastWithPerson
        .map((m) => `${new Date(m.startsAt).toLocaleDateString("vi-VN")}: ${m.title || "Cuộc hẹn"} — ${m.notes || ""}`)
        .join("\n");
      const prompt = [
        "Soạn brief chuẩn bị buổi gặp (tiếng Việt, ngắn, actionable).",
        "Gồm: Mở đầu · 3 điểm nên nói · Điều cần tránh · 3 câu hỏi · Bước tiếp theo.",
        `Tiêu đề: ${form.title || "Buổi gặp"}`,
        `Thời gian: ${form.when}`,
        `Địa điểm: ${form.location || "chưa rõ"}`,
        `Ghi chú hiện có: ${form.notes || "—"}`,
        past ? `Lần gặp trước:\n${past}` : "Chưa có lịch sử gặp.",
        "",
        "Hồ sơ:",
        summarizeDossier(prepPerson),
      ].join("\n");
      const { answer } = await askChatAi({
        question: prompt,
        dossierName: prepPerson.displayName,
        context: summarizeDossier(prepPerson),
      });
      return answer;
    },
    onSuccess: (text) => {
      setBrief(text);
      setForm((c) => ({
        ...c,
        notes: c.notes.trim() ? `${c.notes.trim()}\n\n--- Brief AI ---\n${text}` : text,
      }));
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const filters = useMemo(
    () =>
      [
        { key: "upcoming" as const, label: t.meetingFilterUpcoming },
        { key: "past" as const, label: t.meetingFilterPast },
        { key: "all" as const, label: t.meetingFilterAll },
      ] as const,
    [],
  );

  function openCreate() {
    setBrief(null);
    setEditing(null);
    setForm(emptyForm());
    setFormError(null);
    setOpen(true);
  }

  function openEdit(item: ScaMeeting) {
    setBrief(null);
    setEditing(item);
    setForm({
      title: item.title,
      location: item.location,
      notes: item.notes,
      when: new Date(item.startsAt).toISOString().slice(0, 16),
      dossierId: item.dossierId,
      status: item.status,
    });
    setFormError(null);
    setOpen(true);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ModuleScreen
        title={t.meetingsTitle}
        subtitle={t.meetingsSubtitle}
        action={
          <Pressable style={styles.add} onPress={openCreate}>
            <Text style={styles.addText}>{t.meetingAdd}</Text>
          </Pressable>
        }
      >
        <View style={styles.filters}>
          {filters.map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {q.isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={color.leaf} />
          </View>
        ) : (
          <FlatList
            data={q.data ?? []}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[styles.list, tablet && styles.listTablet]}
            ListEmptyComponent={
              <View style={styles.center}>
                <Text style={styles.emptyTitle}>{t.meetingsEmpty}</Text>
                <Text style={styles.emptyHint}>{t.meetingsEmptyHint}</Text>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable style={styles.card} onPress={() => openEdit(item)}>
                <View style={styles.cardTop}>
                  <Text style={styles.name}>{item.title || "Cuộc hẹn"}</Text>
                  <StatusPill status={item.status} />
                </View>
                <Text style={styles.meta}>{new Date(item.startsAt).toLocaleString("vi-VN")}</Text>
                {item.dossierName ? <Text style={styles.person}>{item.dossierName}</Text> : null}
                {item.location ? <Text style={styles.meta}>{item.location}</Text> : null}
              </Pressable>
            )}
          />
        )}
      </ModuleScreen>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitle}>{editing ? "Chuẩn bị buổi gặp" : t.meetingAdd}</Text>

              {editing && prepPerson ? (
                <View style={styles.prepBox}>
                  <Text style={styles.prepTitle}>{prepPerson.displayName}</Text>
                  <Text style={styles.prepMeta}>
                    {[
                      prepPerson.fields.find((f) => f.key === "title")?.value,
                      prepPerson.fields.find((f) => f.key === "company")?.value,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Smart Contact"}
                  </Text>
                  {counselHint ? (
                    <Text style={styles.prepCounsel}>Gợi ý: {counselHint}</Text>
                  ) : (
                    <Text style={styles.prepCounsel}>Chưa có gợi ý Quân sư — mở hồ sơ để bổ sung.</Text>
                  )}
                  {pastWithPerson.length > 0 ? (
                    <View style={{ marginTop: 8, gap: 4 }}>
                      <Text style={styles.fieldLabel}>Lần gặp trước</Text>
                      {pastWithPerson.map((m) => (
                        <Text key={m.id} style={styles.prepPast}>
                          {new Date(m.startsAt).toLocaleDateString("vi-VN")} · {m.title || "Cuộc hẹn"}
                        </Text>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.prepPast}>Chưa có lịch sử gặp trước.</Text>
                  )}
                  <Pressable
                    style={styles.prepOpen}
                    onPress={() => {
                      setOpen(false);
                      router.push(`/person/${prepPerson.id}`);
                    }}
                  >
                    <Text style={styles.link}>{t.meetingOpenSmart}</Text>
                  </Pressable>
                </View>
              ) : null}

              {form.dossierId && prepPerson ? (
                <Pressable
                  style={[styles.briefBtn, prepAi.isPending && { opacity: 0.6 }]}
                  disabled={prepAi.isPending}
                  onPress={() => prepAi.mutate()}
                >
                  {prepAi.isPending ? (
                    <ActivityIndicator color={color.white} />
                  ) : (
                    <Sparkles size={16} color={color.white} />
                  )}
                  <Text style={styles.briefBtnText}>
                    {prepAi.isPending ? "Đang soạn brief…" : "Soạn brief AI buổi gặp"}
                  </Text>
                </Pressable>
              ) : null}
              {brief ? <Text style={styles.briefPreview}>{brief}</Text> : null}

              <TextInput
                value={form.title}
                onChangeText={(title) => setForm((c) => ({ ...c, title }))}
                placeholder={t.meetingTitle}
                placeholderTextColor={color.faint}
                style={styles.input}
              />
              <TextInput
                value={form.when}
                onChangeText={(when) => setForm((c) => ({ ...c, when }))}
                placeholder="YYYY-MM-DDTHH:mm"
                placeholderTextColor={color.faint}
                style={styles.input}
              />
              <TextInput
                value={form.location}
                onChangeText={(location) => setForm((c) => ({ ...c, location }))}
                placeholder={t.meetingWhere}
                placeholderTextColor={color.faint}
                style={styles.input}
              />
              <TextInput
                value={form.notes}
                onChangeText={(notes) => setForm((c) => ({ ...c, notes }))}
                placeholder={t.meetingNotes}
                placeholderTextColor={color.faint}
                style={[styles.input, { minHeight: 72, textAlignVertical: "top" }]}
                multiline
              />

              <Text style={styles.fieldLabel}>{t.meetingPerson}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.peopleRow}>
                {(people.data ?? []).length === 0 ? (
                  <Text style={styles.meta}>{t.messagesNoPeers}</Text>
                ) : (
                  (people.data ?? []).map((person) => {
                    const active = form.dossierId === person.id;
                    return (
                      <Pressable
                        key={person.id}
                        style={[styles.personChip, active && styles.personChipActive]}
                        onPress={() =>
                          setForm((c) => ({ ...c, dossierId: person.id, title: c.title || person.displayName }))
                        }
                      >
                        <Text style={[styles.personChipText, active && styles.personChipTextActive]} numberOfLines={1}>
                          {person.displayName}
                        </Text>
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
              <Text style={styles.fieldLabel}>{t.meetingStatus}</Text>
              <View style={styles.statusRow}>
                {(
                  [
                    ["planned", t.meetingPlanned],
                    ["done", t.meetingDone],
                    ["cancelled", t.meetingCancelled],
                  ] as const
                ).map(([key, label]) => {
                  const active = form.status === key;
                  return (
                    <Pressable
                      key={key}
                      style={[styles.statusChip, active && styles.statusChipActive]}
                      onPress={() => setForm((c) => ({ ...c, status: key }))}
                    >
                      <Text style={[styles.statusChipText, active && styles.statusChipTextActive]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.modalActions}>
                {editing ? (
                  <Pressable onPress={() => remove.mutate(editing.id)} style={styles.danger}>
                    <Text style={styles.dangerText}>{t.meetingDelete}</Text>
                  </Pressable>
                ) : (
                  <View />
                )}
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Pressable onPress={() => setOpen(false)} style={styles.secondary}>
                    <Text style={styles.secondaryText}>{t.close}</Text>
                  </Pressable>
                  <Pressable onPress={() => save.mutate()} disabled={save.isPending} style={styles.primary}>
                    <Text style={styles.primaryText}>{save.isPending ? t.saving : t.save}</Text>
                  </Pressable>
                </View>
              </View>
              {formError ? <Text style={styles.err}>{formError}</Text> : null}
              {remove.isError ? <Text style={styles.err}>{remove.error.message}</Text> : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function StatusPill({ status }: { status: ScaMeetingStatus }) {
  const label = status === "done" ? t.meetingDone : status === "cancelled" ? t.meetingCancelled : t.meetingPlanned;
  const tone =
    status === "done" ? styles.pillDone : status === "cancelled" ? styles.pillCancel : styles.pillPlan;
  return (
    <View style={[styles.pill, tone]}>
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  center: { padding: 28, alignItems: "center", gap: 8 },
  list: { padding: 12, gap: 10, flexGrow: 1 },
  listTablet: { paddingHorizontal: 20, maxWidth: 720, alignSelf: "center", width: "100%" },
  link: { fontSize: 13, fontWeight: "700", color: color.leaf },
  prepBox: {
    borderWidth: 1,
    borderColor: color.leafBorder,
    backgroundColor: color.leafSofter,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    gap: 4,
  },
  prepTitle: { fontSize: 16, fontWeight: "800", color: color.leafText },
  prepMeta: { fontSize: 12, color: color.muted },
  prepCounsel: { marginTop: 6, fontSize: 13, color: color.text, lineHeight: 18 },
  prepPast: { fontSize: 12, color: color.slate600 },
  prepOpen: { marginTop: 8 },
  briefBtn: {
    marginBottom: 10,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: color.leaf,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  briefBtnText: { color: color.white, fontWeight: "800", fontSize: 14 },
  briefPreview: {
    fontSize: 13,
    lineHeight: 19,
    color: color.slate700,
    backgroundColor: color.leafSofter,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  filters: { flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: color.white,
  },
  chipActive: { backgroundColor: color.leafSoft, borderColor: color.leafBorderStrong },
  chipText: { fontSize: 12, fontWeight: "700", color: color.muted },
  chipTextActive: { color: color.leafText },
  card: {
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 16,
    padding: 14,
    backgroundColor: color.white,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "center" },
  name: { flex: 1, fontSize: 16, fontWeight: "700", color: color.text },
  meta: { marginTop: 4, fontSize: 13, color: color.muted },
  person: { marginTop: 6, fontSize: 13, fontWeight: "700", color: color.leafText },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: color.text },
  emptyHint: { fontSize: 13, color: color.muted, textAlign: "center" },
  add: { backgroundColor: color.leaf, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  addText: { color: color.white, fontWeight: "700", fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.35)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: color.white, borderRadius: 18, padding: 16, maxHeight: "88%" },
  modalTitle: { fontSize: 18, fontWeight: "800", color: color.leafText, marginBottom: 10 },
  input: {
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: color.text,
    marginBottom: 8,
  },
  fieldLabel: { marginTop: 4, marginBottom: 8, fontSize: 12, fontWeight: "700", color: color.muted },
  peopleRow: { gap: 8, paddingBottom: 8 },
  personChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: 160,
  },
  personChipActive: { backgroundColor: color.leafSoft, borderColor: color.leafBorderStrong },
  personChipText: { fontSize: 12, fontWeight: "600", color: color.muted },
  personChipTextActive: { color: color.leafText },
  statusRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  statusChip: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingVertical: 10,
    alignItems: "center",
  },
  statusChipActive: { backgroundColor: color.leafSoft, borderColor: color.leafBorderStrong },
  statusChipText: { fontSize: 12, fontWeight: "700", color: color.muted },
  statusChipTextActive: { color: color.leafText },
  modalActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 },
  secondary: { paddingHorizontal: 12, paddingVertical: 10 },
  secondaryText: { color: color.muted, fontWeight: "600" },
  primary: { backgroundColor: color.leaf, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  primaryText: { color: color.white, fontWeight: "700" },
  danger: { paddingHorizontal: 8, paddingVertical: 10 },
  dangerText: { color: color.danger, fontWeight: "700" },
  err: { color: color.danger, fontSize: 12, marginTop: 8 },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  pillPlan: { backgroundColor: color.leafSoft },
  pillDone: { backgroundColor: color.emerald50 },
  pillCancel: { backgroundColor: color.rose50 },
  pillText: { fontSize: 11, fontWeight: "700", color: color.leafText },
});
