import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MoreHorizontal, Search, SendHorizontal, Trash2, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  deleteThread,
  listDossiers,
  listMessages,
  listThreads,
  openDmForDossier,
  sendMessage,
} from "../../lib/api";
import { useScaLayout } from "../../lib/layout";
import { dossierHeadline, initialsOf } from "../../lib/sca/core/person";
import { t } from "../../lib/strings";
import { color } from "../../lib/theme";
import { asCoreDossier, type ScaDossier, type ScaMessageDirection, type ScaThread } from "../../lib/types";

/** Zalo messenger look — chỉ màn Tin nhắn. */
const zalo = {
  blue: "#0068FF",
  chatBg: "#E8EBF0",
  searchBg: "#F0F2F5",
  headerBorder: "#E5E7EB",
  time: "#8B95A5",
  preview: "#758195",
  name: "#0A1628",
};

const AVATAR_TONES = [
  { bg: "#DBEAFE", fg: "#1D4ED8" },
  { bg: "#D1FAE5", fg: "#047857" },
  { bg: "#FEF3C7", fg: "#B45309" },
  { bg: "#E0E7FF", fg: "#4338CA" },
  { bg: "#FCE7F3", fg: "#BE185D" },
] as const;

function toneOf(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function threadName(row: ScaThread) {
  return row.dossierName || row.title || "Hội thoại";
}

type SmartDmPeer = { dossierId: string; name: string };

function smartPeersOf(dossiers: ScaDossier[]): SmartDmPeer[] {
  return dossiers
    .filter((row) => row.stage !== "source" && !row.archivedAt)
    .map((row) => ({ dossierId: row.id, name: dossierHeadline(asCoreDossier(row)) || row.displayName || "—" }));
}

function matchesQuery(name: string, preview: string, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return `${name} ${preview}`.toLowerCase().includes(q);
}

function formatListTime(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThat = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round((startToday - startThat) / 86400000);
  if (dayDiff === 0) return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  if (dayDiff === 1) return "Hôm qua";
  if (dayDiff < 7) return d.toLocaleDateString("vi-VN", { weekday: "short" });
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

function formatBubbleTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function Avatar({ name, size = 48 }: { name: string; size?: number }) {
  const tone = toneOf(name || "?");
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: tone.bg },
      ]}
    >
      <Text style={[styles.avatarText, { color: tone.fg, fontSize: size * 0.34 }]}>
        {initialsOf(name || "?")}
      </Text>
    </View>
  );
}

export default function MessagesScreen() {
  const qc = useQueryClient();
  const { ipad } = useScaLayout();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState<ScaMessageDirection>("out");
  const [menuOpen, setMenuOpen] = useState(false);

  const people = useQuery({ queryKey: ["sca-people"], queryFn: () => listDossiers("smart") });
  const threads = useQuery({ queryKey: ["sca-threads"], queryFn: listThreads });
  const messages = useQuery({
    queryKey: ["sca-messages", activeId],
    queryFn: () => listMessages(activeId!),
    enabled: Boolean(activeId),
  });

  const peers = useMemo(() => smartPeersOf(people.data ?? []), [people.data]);
  const smartIds = useMemo(() => new Set(peers.map((p) => p.dossierId)), [peers]);
  const rooms = useMemo(
    () => (threads.data ?? []).filter((row) => Boolean(row.dossierId && smartIds.has(row.dossierId))),
    [threads.data, smartIds],
  );
  const fresh = useMemo(() => {
    const chatting = new Set(rooms.map((row) => row.dossierId).filter((id): id is string => Boolean(id)));
    return peers.filter((peer) => !chatting.has(peer.dossierId));
  }, [peers, rooms]);

  const listedRooms = useMemo(
    () => rooms.filter((row) => matchesQuery(threadName(row), row.preview || "", query)),
    [rooms, query],
  );
  const listedFresh = useMemo(() => fresh.filter((peer) => matchesQuery(peer.name, "", query)), [fresh, query]);

  const activeThread = useMemo(
    () => rooms.find((row) => row.id === activeId) ?? (threads.data ?? []).find((row) => row.id === activeId) ?? null,
    [rooms, threads.data, activeId],
  );

  const chatRows = useMemo(() => [...(messages.data ?? [])].reverse(), [messages.data]);

  const openPeer = useMutation({
    mutationFn: (peer: SmartDmPeer) => openDmForDossier({ dossierId: peer.dossierId, title: peer.name }),
    onSuccess: async (thread) => {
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
      setMenuOpen(false);
      setActiveId(null);
      setDraft("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-threads"] }),
        qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
    },
  });

  const showList = ipad || !activeId;
  const showChat = Boolean(activeId) || ipad;

  const listPane = (
    <View style={[styles.listPane, ipad && styles.listPaneTablet]}>
      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>{t.messagesTitle}</Text>
        <Text style={styles.listHint}>{t.messagesHint}</Text>
      </View>

      <View style={styles.searchWrap}>
        <Search size={16} color={zalo.time} strokeWidth={2.2} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t.messagesSearch}
          placeholderTextColor={zalo.time}
          style={styles.searchInput}
        />
        {query ? (
          <Pressable onPress={() => setQuery("")} hitSlop={8}>
            <X size={16} color={zalo.time} />
          </Pressable>
        ) : null}
      </View>

      {threads.isLoading || people.isLoading ? (
        <View style={styles.centerFlex}>
          <ActivityIndicator color={zalo.blue} />
        </View>
      ) : threads.isError || people.isError ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>Không tải được tin nhắn</Text>
          <Pressable
            style={styles.retryBtn}
            onPress={() => {
              void threads.refetch();
              void people.refetch();
            }}
          >
            <Text style={styles.retryText}>{t.messageRetry}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={[
            ...listedRooms.map((row) => ({ kind: "room" as const, row })),
            ...listedFresh.map((peer) => ({ kind: "peer" as const, peer })),
          ]}
          keyExtractor={(item) => (item.kind === "room" ? `r-${item.row.id}` : `p-${item.peer.dossierId}`)}
          contentContainerStyle={
            listedRooms.length === 0 && listedFresh.length === 0 ? styles.listEmptyPad : undefined
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyTitle}>
                {peers.length === 0 ? t.messagesNoPeers : t.messagesEmpty}
              </Text>
              <Text style={styles.emptyHint}>
                {peers.length === 0
                  ? "Thêm người ở tab Smart Contact rồi quay lại đây."
                  : t.messagesEmptyHint}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            if (item.kind === "room") {
              const name = threadName(item.row);
              const active = item.row.id === activeId;
              return (
                <Pressable
                  onPress={() => setActiveId(item.row.id)}
                  style={({ pressed }) => [styles.row, active && styles.rowActive, pressed && styles.rowPressed]}
                >
                  <Avatar name={name} />
                  <View style={styles.rowBody}>
                    <View style={styles.rowTop}>
                      <Text style={styles.rowName} numberOfLines={1}>
                        {name}
                      </Text>
                      <Text style={styles.rowTime}>{formatListTime(item.row.lastAt || item.row.updatedAt)}</Text>
                    </View>
                    <Text style={styles.rowPreview} numberOfLines={1}>
                      {item.row.preview || "Chưa có tin nhắn"}
                    </Text>
                  </View>
                </Pressable>
              );
            }
            const peer = item.peer;
            return (
              <Pressable
                onPress={() => openPeer.mutate(peer)}
                disabled={openPeer.isPending}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              >
                <Avatar name={peer.name} />
                <View style={styles.rowBody}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    {peer.name}
                  </Text>
                  <Text style={styles.startHint}>{t.messagesStart}</Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );

  const chatPane = !activeId ? (
    ipad ? (
      <View style={styles.chatEmpty}>
        <Text style={styles.emptyHint}>{t.messagesPick}</Text>
      </View>
    ) : null
  ) : (
    <View style={styles.chatPane}>
      <View style={styles.chatHeader}>
        {!ipad ? (
          <Pressable
            onPress={() => {
              setActiveId(null);
              setDraft("");
              setMenuOpen(false);
            }}
            hitSlop={10}
            style={styles.iconBtn}
            accessibilityLabel="Quay lại"
          >
            <ArrowLeft size={22} color={zalo.blue} strokeWidth={2.25} />
          </Pressable>
        ) : (
          <View style={{ width: 8 }} />
        )}
        <Avatar name={activeThread ? threadName(activeThread) : "?"} size={36} />
        <View style={styles.chatHeaderText}>
          <Text style={styles.chatName} numberOfLines={1}>
            {activeThread ? threadName(activeThread) : "…"}
          </Text>
          <Text style={styles.chatStatus}>{direction === "out" ? t.messageAsMe : t.messageAsThem}</Text>
        </View>
        <Pressable onPress={() => setMenuOpen(true)} hitSlop={10} style={styles.iconBtn}>
          <MoreHorizontal size={22} color={zalo.name} strokeWidth={2.25} />
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {messages.isLoading ? (
          <View style={styles.centerFlex}>
            <ActivityIndicator color={zalo.blue} />
          </View>
        ) : messages.isError ? (
          <View style={styles.centerFlex}>
            <Text style={styles.emptyHint}>Không tải được tin nhắn.</Text>
            <Pressable style={styles.retryBtn} onPress={() => void messages.refetch()}>
              <Text style={styles.retryText}>{t.messageRetry}</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            inverted
            data={chatRows}
            keyExtractor={(item) => item.id}
            style={styles.chatList}
            contentContainerStyle={styles.chatListContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.emptyChat}>
                <Text style={styles.emptyHint}>Gửi tin nhắn đầu tiên</Text>
              </View>
            }
            renderItem={({ item }) => {
              const mine = item.direction !== "in";
              return (
                <View style={[styles.bubbleRow, mine ? styles.bubbleRowOut : styles.bubbleRowIn]}>
                  <View style={[styles.bubble, mine ? styles.bubbleOut : styles.bubbleIn]}>
                    <Text style={[styles.bubbleText, mine && styles.bubbleTextOut]}>{item.body}</Text>
                    <Text style={[styles.bubbleTime, mine && styles.bubbleTimeOut]}>
                      {formatBubbleTime(item.createdAt)}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        <View style={styles.composerWrap}>
          <View style={styles.dirToggle}>
            <Pressable
              onPress={() => setDirection("out")}
              style={[styles.dirPill, direction === "out" && styles.dirPillOn]}
            >
              <Text style={[styles.dirPillText, direction === "out" && styles.dirPillTextOn]}>{t.messageAsMe}</Text>
            </Pressable>
            <Pressable
              onPress={() => setDirection("in")}
              style={[styles.dirPill, direction === "in" && styles.dirPillOn]}
            >
              <Text style={[styles.dirPillText, direction === "in" && styles.dirPillTextOn]}>{t.messageAsThem}</Text>
            </Pressable>
          </View>
          <View style={styles.composer}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={t.messagePlaceholder}
              placeholderTextColor={zalo.time}
              style={styles.input}
              multiline
              maxLength={4000}
            />
            <Pressable
              style={[styles.sendBtn, (!draft.trim() || send.isPending) && styles.sendBtnOff]}
              disabled={!draft.trim() || send.isPending}
              onPress={() => send.mutate()}
              accessibilityLabel={t.messageSend}
            >
              <SendHorizontal size={18} color="#fff" strokeWidth={2.4} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <View style={styles.menuCard}>
            <Pressable style={styles.menuRow} onPress={() => remove.mutate()} disabled={remove.isPending}>
              <Trash2 size={18} color={color.danger} />
              <Text style={styles.menuDanger}>{t.messageDeleteThread}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={[styles.root, ipad && styles.rootSplit]}>
        {showList ? listPane : null}
        {showChat ? chatPane : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff" },
  root: { flex: 1 },
  rootSplit: { flexDirection: "row" },

  listPane: { flex: 1, backgroundColor: "#fff" },
  listPaneTablet: {
    width: 320,
    maxWidth: 360,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: zalo.headerBorder,
  },
  listHeader: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8 },
  listTitle: { fontSize: 22, fontWeight: "800", color: zalo.name, letterSpacing: -0.3 },
  listHint: { marginTop: 2, fontSize: 12, color: zalo.preview, lineHeight: 16 },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 10 : 6,
    borderRadius: 12,
    backgroundColor: zalo.searchBg,
  },
  searchInput: { flex: 1, fontSize: 15, color: zalo.name, paddingVertical: 2 },

  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#EEF0F3",
  },
  rowActive: { backgroundColor: "#E8F1FF" },
  rowPressed: { backgroundColor: "#F5F7FA" },
  rowBody: { flex: 1, minWidth: 0 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowName: { flex: 1, fontSize: 15, fontWeight: "700", color: zalo.name },
  rowTime: { fontSize: 11, color: zalo.time },
  rowPreview: { marginTop: 3, fontSize: 13, color: zalo.preview },
  startHint: { marginTop: 3, fontSize: 12, fontWeight: "600", color: zalo.blue },

  avatar: { alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "700" },

  center: { padding: 28, alignItems: "center", gap: 8 },
  centerFlex: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  listEmptyPad: { flexGrow: 1, justifyContent: "center" },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: zalo.name, textAlign: "center" },
  emptyHint: { fontSize: 13, color: zalo.preview, textAlign: "center", lineHeight: 18 },
  retryBtn: {
    marginTop: 4,
    backgroundColor: zalo.blue,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  retryText: { color: "#fff", fontWeight: "700", fontSize: 13 },

  chatPane: { flex: 1, backgroundColor: zalo.chatBg },
  chatEmpty: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: zalo.chatBg },
  chatHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: "#fff",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: zalo.headerBorder,
  },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  chatHeaderText: { flex: 1, minWidth: 0 },
  chatName: { fontSize: 16, fontWeight: "700", color: zalo.name },
  chatStatus: { fontSize: 12, color: zalo.blue, marginTop: 1 },

  chatList: { flex: 1 },
  chatListContent: { paddingHorizontal: 10, paddingVertical: 12 },
  emptyChat: { padding: 24, alignItems: "center", transform: [{ scaleY: -1 }] },

  bubbleRow: { marginVertical: 3, maxWidth: "82%" },
  bubbleRowOut: { alignSelf: "flex-end" },
  bubbleRowIn: { alignSelf: "flex-start" },
  bubble: { borderRadius: 16, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 },
  bubbleOut: { backgroundColor: zalo.blue, borderBottomRightRadius: 4 },
  bubbleIn: {
    backgroundColor: "#fff",
    borderBottomLeftRadius: 4,
    ...Platform.select({
      ios: {
        shadowColor: "#0A1628",
        shadowOpacity: 0.06,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 1 },
      },
      android: { elevation: 1 },
    }),
  },
  bubbleText: { fontSize: 15, lineHeight: 20, color: zalo.name },
  bubbleTextOut: { color: "#fff" },
  bubbleTime: { marginTop: 4, fontSize: 10, color: zalo.time, alignSelf: "flex-end" },
  bubbleTimeOut: { color: "rgba(255,255,255,0.75)" },

  composerWrap: {
    backgroundColor: "#fff",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: zalo.headerBorder,
    paddingBottom: 4,
  },
  dirToggle: { flexDirection: "row", gap: 6, paddingHorizontal: 12, paddingTop: 8 },
  dirPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: zalo.searchBg,
  },
  dirPillOn: { backgroundColor: "#E8F1FF" },
  dirPillText: { fontSize: 11, fontWeight: "600", color: zalo.preview },
  dirPillTextOn: { color: zalo.blue },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  input: {
    flex: 1,
    maxHeight: 110,
    minHeight: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingTop: Platform.OS === "ios" ? 8 : 6,
    paddingBottom: Platform.OS === "ios" ? 8 : 6,
    backgroundColor: zalo.searchBg,
    fontSize: 15,
    color: zalo.name,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: zalo.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnOff: { backgroundColor: "#A8C7F5" },

  menuBackdrop: {
    flex: 1,
    backgroundColor: "rgba(10,22,40,0.28)",
    justifyContent: "flex-start",
    paddingTop: 56,
    paddingHorizontal: 16,
  },
  menuCard: {
    alignSelf: "flex-end",
    backgroundColor: "#fff",
    borderRadius: 12,
    minWidth: 200,
    paddingVertical: 6,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 6 },
    }),
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  menuDanger: { color: color.danger, fontWeight: "600", fontSize: 15 },
});
