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
  createThread,
  deleteThread,
  listDossiers,
  listMessages,
  listThreads,
  sendMessage,
} from "../../lib/api";
import { t } from "../../lib/strings";
import { color } from "../../lib/theme";
import type { ScaMessageDirection } from "../../lib/types";

export default function MessagesScreen() {
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [direction, setDirection] = useState<ScaMessageDirection>("out");
  const [createOpen, setCreateOpen] = useState(false);
  const [pickedDossierId, setPickedDossierId] = useState<string | null>(null);

  const people = useQuery({ queryKey: ["sca-people"], queryFn: () => listDossiers("smart") });
  const threads = useQuery({ queryKey: ["sca-threads"], queryFn: listThreads });
  const messages = useQuery({
    queryKey: ["sca-messages", activeId],
    queryFn: () => listMessages(activeId!),
    enabled: Boolean(activeId),
  });

  const activeThread = useMemo(
    () => (threads.data ?? []).find((row) => row.id === activeId) ?? null,
    [threads.data, activeId],
  );

  const create = useMutation({
    mutationFn: async () => {
      const person = (people.data ?? []).find((row) => row.id === pickedDossierId);
      const title = person?.displayName || `Hội thoại ${new Date().toLocaleDateString("vi-VN")}`;
      return createThread({ title, dossierId: pickedDossierId });
    },
    onSuccess: async (thread) => {
      setCreateOpen(false);
      setPickedDossierId(null);
      setActiveId(thread.id);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-threads"] }),
        qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
    },
  });

  const send = useMutation({
    mutationFn: () => sendMessage(activeId!, draft, direction),
    onSuccess: async () => {
      setDraft("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-messages", activeId] }),
        qc.invalidateQueries({ queryKey: ["sca-threads"] }),
      ]);
    },
  });

  const remove = useMutation({
    mutationFn: () => deleteThread(activeId!),
    onSuccess: async () => {
      setActiveId(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-threads"] }),
        qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
    },
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ModuleScreen
        title={t.messagesTitle}
        subtitle={t.messagesSubtitle}
        action={
          <Pressable style={styles.add} onPress={() => setCreateOpen(true)}>
            <Text style={styles.addText}>{t.messageAdd}</Text>
          </Pressable>
        }
      >
        <View style={styles.split}>
          <View style={styles.sidebar}>
            {threads.isLoading ? (
              <ActivityIndicator color={color.leaf} style={{ marginTop: 24 }} />
            ) : (
              <FlatList
                data={threads.data ?? []}
                keyExtractor={(item) => item.id}
                ListEmptyComponent={
                  <View style={styles.center}>
                    <Text style={styles.emptyTitle}>{t.messagesEmpty}</Text>
                    <Text style={styles.emptyHint}>{t.messagesEmptyHint}</Text>
                  </View>
                }
                renderItem={({ item }) => {
                  const active = item.id === activeId;
                  return (
                    <Pressable
                      onPress={() => setActiveId(item.id)}
                      style={[styles.thread, active && styles.threadActive]}
                    >
                      <Text style={[styles.threadTitle, active && styles.threadTitleActive]} numberOfLines={1}>
                        {item.dossierName || item.title}
                      </Text>
                      <Text style={styles.threadMeta} numberOfLines={2}>
                        {item.preview || new Date(item.updatedAt).toLocaleString("vi-VN")}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            )}
          </View>

          <View style={styles.chat}>
            {!activeId ? (
              <View style={styles.center}>
                <Text style={styles.emptyHint}>{t.messagesEmptyHint}</Text>
              </View>
            ) : (
              <>
                <View style={styles.chatHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chatTitle}>{activeThread?.dossierName || activeThread?.title}</Text>
                    {activeThread?.dossierName ? (
                      <Text style={styles.chatSub}>{activeThread.title}</Text>
                    ) : null}
                  </View>
                  <Pressable onPress={() => remove.mutate()} disabled={remove.isPending}>
                    <Text style={styles.delete}>{t.messageDeleteThread}</Text>
                  </Pressable>
                </View>
                <FlatList
                  data={messages.data ?? []}
                  keyExtractor={(item) => item.id}
                  contentContainerStyle={{ padding: 12, gap: 8 }}
                  renderItem={({ item }) => {
                    const mine = item.direction !== "in";
                    return (
                      <View style={[styles.bubble, mine ? styles.bubbleOut : styles.bubbleIn]}>
                        <Text style={[styles.bubbleText, mine && styles.bubbleTextOut]}>{item.body}</Text>
                        <Text style={[styles.bubbleMeta, mine && styles.bubbleMetaOut]}>
                          {new Date(item.createdAt).toLocaleTimeString("vi-VN")}
                        </Text>
                      </View>
                    );
                  }}
                />
                <View style={styles.dirRow}>
                  <Pressable
                    style={[styles.dirChip, direction === "out" && styles.dirChipActive]}
                    onPress={() => setDirection("out")}
                  >
                    <Text style={[styles.dirText, direction === "out" && styles.dirTextActive]}>{t.messageAsMe}</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.dirChip, direction === "in" && styles.dirChipActive]}
                    onPress={() => setDirection("in")}
                  >
                    <Text style={[styles.dirText, direction === "in" && styles.dirTextActive]}>{t.messageAsThem}</Text>
                  </Pressable>
                </View>
                <View style={styles.composer}>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={t.messagePlaceholder}
                    placeholderTextColor={color.faint}
                    style={styles.input}
                  />
                  <Pressable
                    style={styles.send}
                    disabled={send.isPending || !draft.trim()}
                    onPress={() => send.mutate()}
                  >
                    <Text style={styles.sendText}>{t.messageSend}</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </ModuleScreen>

      <Modal visible={createOpen} transparent animationType="fade" onRequestClose={() => setCreateOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t.messageAdd}</Text>
            <Text style={styles.fieldLabel}>{t.messagePickPerson}</Text>
            <ScrollView style={{ maxHeight: 280 }}>
              <Pressable
                style={[styles.personRow, !pickedDossierId && styles.personRowActive]}
                onPress={() => setPickedDossierId(null)}
              >
                <Text style={styles.personRowText}>{t.meetingNoPerson}</Text>
              </Pressable>
              {(people.data ?? []).map((person) => {
                const active = pickedDossierId === person.id;
                return (
                  <Pressable
                    key={person.id}
                    style={[styles.personRow, active && styles.personRowActive]}
                    onPress={() => setPickedDossierId(person.id)}
                  >
                    <Text style={styles.personRowText}>{person.displayName}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.modalActions}>
              <Pressable onPress={() => setCreateOpen(false)}>
                <Text style={styles.secondaryText}>{t.close}</Text>
              </Pressable>
              <Pressable style={styles.add} onPress={() => create.mutate()} disabled={create.isPending}>
                <Text style={styles.addText}>{create.isPending ? t.saving : t.save}</Text>
              </Pressable>
            </View>
            {create.isError ? <Text style={styles.err}>{create.error.message}</Text> : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  split: { flex: 1, flexDirection: "row" },
  sidebar: {
    width: 158,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: color.slate200,
    backgroundColor: color.slate50,
  },
  chat: { flex: 1 },
  center: { padding: 20, alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: color.text, textAlign: "center" },
  emptyHint: { fontSize: 12, color: color.muted, textAlign: "center" },
  add: { backgroundColor: color.leaf, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  addText: { color: color.white, fontWeight: "700", fontSize: 12 },
  thread: {
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.slate200,
  },
  threadActive: { backgroundColor: color.leafSoft },
  threadTitle: { fontSize: 13, fontWeight: "700", color: color.text },
  threadTitleActive: { color: color.leafText },
  threadMeta: { marginTop: 4, fontSize: 10, color: color.muted },
  chatHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.slate200,
    backgroundColor: color.leafSofter,
  },
  chatTitle: { fontSize: 14, fontWeight: "800", color: color.leafText },
  chatSub: { fontSize: 11, color: color.muted, marginTop: 2 },
  delete: { color: color.danger, fontWeight: "700", fontSize: 11 },
  bubble: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, maxWidth: "88%" },
  bubbleOut: { alignSelf: "flex-end", backgroundColor: color.leaf },
  bubbleIn: { alignSelf: "flex-start", backgroundColor: color.slate100 },
  bubbleText: { color: color.text, fontSize: 14 },
  bubbleTextOut: { color: color.white },
  bubbleMeta: { marginTop: 4, fontSize: 10, color: color.muted },
  bubbleMetaOut: { color: "rgba(255,255,255,0.8)" },
  dirRow: { flexDirection: "row", gap: 8, paddingHorizontal: 10, paddingTop: 8 },
  dirChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dirChipActive: { backgroundColor: color.leafSoft, borderColor: color.leafBorderStrong },
  dirText: { fontSize: 11, fontWeight: "700", color: color.muted },
  dirTextActive: { color: color.leafText },
  composer: {
    flexDirection: "row",
    gap: 8,
    padding: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.slate200,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: color.text,
  },
  send: { backgroundColor: color.leaf, borderRadius: 12, paddingHorizontal: 12, justifyContent: "center" },
  sendText: { color: color.white, fontWeight: "700" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.35)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: color.white, borderRadius: 18, padding: 16, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: color.leafText },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: color.muted },
  personRow: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  personRowActive: { backgroundColor: color.leafSoft, borderColor: color.leafBorderStrong },
  personRowText: { fontWeight: "600", color: color.text },
  modalActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  secondaryText: { color: color.muted, fontWeight: "600" },
  err: { color: color.danger, fontSize: 12 },
});
