import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MoreHorizontal, Search, SendHorizontal, Trash2, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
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
import { useSmartMessagePeers } from "../../hooks/sca/useSmartMessagePeers";
import { useAuth } from "../../lib/auth";
import {
  CHAT_ROOMS_KEY,
  chatMessagesKey,
  leaveChatRoom,
  listChatMessages,
  listChatRooms,
  openDm,
  sendChatMessage,
  watchChat,
  type ChatRoom,
} from "../../lib/sca/chat";
import type { SmartMessagePeer } from "../../lib/sca/core/smartMessages";
import { useScaLayout } from "../../lib/layout";
import { initialsOf } from "../../lib/sca/core/person";
import { t } from "../../lib/strings";
import { color } from "../../lib/theme";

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
  const { session } = useAuth();
  const me = session?.user.id ?? "";
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const peersQuery = useSmartMessagePeers();
  const rooms = useQuery({ queryKey: CHAT_ROOMS_KEY, queryFn: listChatRooms, enabled: Boolean(me) });
  const messages = useQuery({
    queryKey: chatMessagesKey(activeId),
    queryFn: () => listChatMessages(activeId!),
    enabled: Boolean(activeId),
  });

  // New messages from the other side arrive without a refresh.
  useEffect(() => {
    if (!me) return;
    return watchChat((roomId) => {
      void qc.invalidateQueries({ queryKey: CHAT_ROOMS_KEY });
      void qc.invalidateQueries({ queryKey: chatMessagesKey(roomId) });
    });
  }, [me, qc]);

  const peers = useMemo(() => peersQuery.data ?? [], [peersQuery.data]);
  const nameOf = useMemo(() => new Map(peers.map((peer) => [peer.userId, peer.name])), [peers]);
  // Web `smartDmRooms`: only DMs with someone who is a Smart Contact.
  const smartRooms = useMemo(
    () => (rooms.data ?? []).filter((room) => room.peerUserId && nameOf.has(room.peerUserId)),
    [rooms.data, nameOf],
  );
  const fresh = useMemo(() => {
    const chatting = new Set(smartRooms.map((room) => room.peerUserId));
    return peers.filter((peer) => !chatting.has(peer.userId));
  }, [peers, smartRooms]);
  const roomName = (room: ChatRoom) => (room.peerUserId ? nameOf.get(room.peerUserId) : null) ?? "Hội thoại";

  const listedRooms = useMemo(
    () => smartRooms.filter((room) => matchesQuery(roomName(room), room.preview, query)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [smartRooms, query, nameOf],
  );
  const listedFresh = useMemo(() => fresh.filter((peer) => matchesQuery(peer.name, "", query)), [fresh, query]);
  const activeRoom = smartRooms.find((room) => room.id === activeId) ?? null;
  const chatRows = messages.data ?? [];

  const openPeer = useMutation({
    mutationFn: (peer: SmartMessagePeer) => openDm(peer.userId),
    onSuccess: async (roomId) => {
      setActiveId(roomId);
      await qc.invalidateQueries({ queryKey: CHAT_ROOMS_KEY });
    },
  });

  const send = useMutation({
    mutationFn: () => sendChatMessage(activeId!, draft),
    onSuccess: async () => {
      setDraft("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: chatMessagesKey(activeId) }),
        qc.invalidateQueries({ queryKey: CHAT_ROOMS_KEY }),
      ]);
    },
  });

  const remove = useMutation({
    mutationFn: () => leaveChatRoom(activeId!),
    onSuccess: async () => {
      setMenuOpen(false);
      setActiveId(null);
      setDraft("");
      await qc.invalidateQueries({ queryKey: CHAT_ROOMS_KEY });
    },
  });

  const showList = ipad || !activeId;
  const showChat = Boolean(activeId) || ipad;
  const loading = rooms.isLoading || peersQuery.isLoading;
  const failed = rooms.isError || peersQuery.isError;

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
          <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityLabel="Xóa tìm kiếm">
            <X size={16} color={zalo.time} />
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.centerFlex}>
          <ActivityIndicator color={zalo.blue} />
        </View>
      ) : failed ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>Không tải được tin nhắn</Text>
          <Pressable
            style={styles.retryBtn}
            onPress={() => {
              void rooms.refetch();
              void peersQuery.refetch();
            }}
          >
            <Text style={styles.retryText}>{t.messageRetry}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={[
            ...listedRooms.map((room) => ({ kind: "room" as const, room })),
            ...listedFresh.map((peer) => ({ kind: "peer" as const, peer })),
          ]}
          keyExtractor={(item) => (item.kind === "room" ? `r-${item.room.id}` : `p-${item.peer.userId}`)}
          contentContainerStyle={listedRooms.length === 0 && listedFresh.length === 0 ? styles.listEmptyPad : undefined}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyTitle}>{peers.length === 0 ? t.messagesNoPeers : t.messagesEmpty}</Text>
              <Text style={styles.emptyHint}>
                {peers.length === 0
                  ? "Chỉ nhắn được với Smart Contact có số điện thoại trùng một tài khoản trong app."
                  : t.messagesEmptyHint}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            if (item.kind === "room") {
              const name = roomName(item.room);
              const active = item.room.id === activeId;
              return (
                <Pressable
                  onPress={() => setActiveId(item.room.id)}
                  style={({ pressed }) => [styles.row, active && styles.rowActive, pressed && styles.rowPressed]}
                >
                  <Avatar name={name} />
                  <View style={styles.rowBody}>
                    <View style={styles.rowTop}>
                      <Text style={styles.rowName} numberOfLines={1}>
                        {name}
                      </Text>
                      <Text style={styles.rowTime}>{formatListTime(item.room.lastAt)}</Text>
                    </View>
                    <Text style={styles.rowPreview} numberOfLines={1}>
                      {item.room.preview || "Chưa có tin nhắn"}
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
      {openPeer.error instanceof Error ? <Text style={styles.errorLine}>{openPeer.error.message}</Text> : null}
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
        <Avatar name={activeRoom ? roomName(activeRoom) : "?"} size={36} />
        <View style={styles.chatHeaderText}>
          <Text style={styles.chatName} numberOfLines={1}>
            {activeRoom ? roomName(activeRoom) : "…"}
          </Text>
        </View>
        <Pressable onPress={() => setMenuOpen(true)} hitSlop={10} style={styles.iconBtn} accessibilityLabel="Thêm">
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
              const mine = item.senderId === me;
              return (
                <View style={[styles.bubbleRow, mine ? styles.bubbleRowOut : styles.bubbleRowIn]}>
                  <View style={[styles.bubble, mine ? styles.bubbleOut : styles.bubbleIn]}>
                    <Text style={[styles.bubbleText, mine && styles.bubbleTextOut]}>{item.content}</Text>
                    <Text style={[styles.bubbleTime, mine && styles.bubbleTimeOut]}>{formatBubbleTime(item.createdAt)}</Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        <View style={styles.composerWrap}>
          {send.error instanceof Error ? <Text style={styles.errorLine}>{send.error.message}</Text> : null}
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
    <SafeAreaView style={styles.safe} edges={["top"]}>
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
  errorLine: { color: color.danger, fontSize: 12, paddingHorizontal: 14, paddingTop: 6 },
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
