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
import { SafeAreaView } from "react-native-safe-area-context";
import { ModuleScreen } from "../../components/ModuleScreen";
import {
  createMeeting,
  deleteMeeting,
  listDossiers,
  listMeetings,
  updateMeeting,
} from "../../lib/api";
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
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ScaMeeting | null>(null);
  const [form, setForm] = useState(emptyForm);
  const people = useQuery({ queryKey: ["sca-people"], queryFn: () => listDossiers("smart") });
  const q = useQuery({ queryKey: ["sca-meetings", filter], queryFn: () => listMeetings({ filter }) });

  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["sca-meetings"] }),
      qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
    ]);
  };

  const save = useMutation({
    mutationFn: async () => {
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
      await invalidate();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteMeeting(id),
    onSuccess: async () => {
      setOpen(false);
      setEditing(null);
      await invalidate();
    },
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
    setEditing(null);
    setForm(emptyForm());
    setOpen(true);
  }

  function openEdit(item: ScaMeeting) {
    setEditing(item);
    setForm({
      title: item.title,
      location: item.location,
      notes: item.notes,
      when: new Date(item.startsAt).toISOString().slice(0, 16),
      dossierId: item.dossierId,
      status: item.status,
    });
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
            contentContainerStyle={styles.list}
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
              <Text style={styles.modalTitle}>{editing ? t.meetingEdit : t.meetingAdd}</Text>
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
                <Pressable
                  style={[styles.personChip, !form.dossierId && styles.personChipActive]}
                  onPress={() => setForm((c) => ({ ...c, dossierId: null }))}
                >
                  <Text style={[styles.personChipText, !form.dossierId && styles.personChipTextActive]}>
                    {t.meetingNoPerson}
                  </Text>
                </Pressable>
                {(people.data ?? []).map((person) => {
                  const active = form.dossierId === person.id;
                  return (
                    <Pressable
                      key={person.id}
                      style={[styles.personChip, active && styles.personChipActive]}
                      onPress={() => setForm((c) => ({ ...c, dossierId: person.id, title: c.title || person.displayName }))}
                    >
                      <Text style={[styles.personChipText, active && styles.personChipTextActive]} numberOfLines={1}>
                        {person.displayName}
                      </Text>
                    </Pressable>
                  );
                })}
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
              {save.isError ? <Text style={styles.err}>{save.error.message}</Text> : null}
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
