import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { askChatAi, extractFields, listDossiers, saveDossier } from "../lib/api";
import {
  buildCounselAnswer,
  draftsToProposals,
  looksLikeCounselAsk,
  summarizeDossier,
  type ChatProposal,
} from "../lib/chatAi";
import { mergeDraftIntoFields } from "../lib/mergeFields";
import { fieldLabel } from "../lib/strings";
import { color } from "../lib/theme";
import { SCA_SOURCE_MAX, type ScaDossier } from "../lib/types";

type Bubble =
  | { id: string; role: "user" | "assistant"; text: string }
  | { id: string; role: "proposals"; items: ChatProposal[] };

const QUICK = [
  "Chuẩn bị buổi gặp — nên hỏi gì?",
  "Tóm tắt hồ sơ này",
  "Gợi ý chiến lược tiếp cận",
];

export default function ChatAiScreen() {
  const { session } = useAuth();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ id?: string }>();
  const people = useQuery({ queryKey: ["sca-people"], queryFn: () => listDossiers("smart") });
  const [focusId, setFocusId] = useState<string | null>(
    typeof params.id === "string" && params.id ? params.id : null,
  );
  const [input, setInput] = useState("");
  const [bubbles, setBubbles] = useState<Bubble[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Chat AI — hỏi về Smart Contact, dán ghi chú để nhận proposal card (xác nhận mới ghi hồ sơ). Không phải Tin nhắn DM.",
    },
  ]);
  const listRef = useRef<FlatList<Bubble>>(null);

  const focus = useMemo(
    () => (people.data ?? []).find((p) => p.id === focusId) ?? null,
    [people.data, focusId],
  );

  const ask = useMutation({
    mutationFn: async (raw: string) => {
      const text = raw.trim();
      if (!text) throw new Error("Nhập câu hỏi hoặc dán ghi chú.");
      if (!focus) {
        return {
          answer:
            "Chọn một Smart Contact bên trên trước. Sau đó hỏi chuẩn bị gặp, hoặc dán ghi chú để AI tách field.",
          proposals: [] as ChatProposal[],
        };
      }

      try {
        const remote = await askChatAi({
          question: text,
          context: summarizeDossier(focus),
          dossierName: focus.displayName,
        });
        return {
          answer: remote.answer,
          proposals: draftsToProposals(focus, remote.fields),
        };
      } catch {
        // fallback local / ai-extract nếu edge ai-chat chưa deploy
      }

      const wantsExtract =
        text.length > 80 ||
        /[:\n]/.test(text) ||
        /(SĐT|email|công ty|chức vụ|họ tên)/i.test(text);

      if (wantsExtract) {
        const prompt = `${summarizeDossier(focus)}\n\nGhi chú mới từ user:\n${text}\n\nHãy tách các trường CRM hữu ích.`;
        const drafts = await extractFields(prompt);
        const proposals = draftsToProposals(focus, drafts);
        return {
          answer: proposals.length
            ? `Đã tách ${proposals.length} field đề xuất cho ${focus.displayName}. Xác nhận từng card bên dưới.`
            : "AI chưa tách được field. Viết rõ hơn (tên, SĐT, công ty, gợi ý gặp…) rồi thử lại.",
          proposals,
        };
      }

      if (looksLikeCounselAsk(text) || /tóm tắt|chiến lược/i.test(text)) {
        return {
          answer: buildCounselAnswer(focus, text),
          proposals: [] as ChatProposal[],
        };
      }

      try {
        const drafts = await extractFields(`${summarizeDossier(focus)}\n\nCâu hỏi: ${text}`);
        const proposals = draftsToProposals(focus, drafts);
        return {
          answer: proposals.length
            ? `Gợi ý cập nhật hồ sơ ${focus.displayName}:`
            : buildCounselAnswer(focus, text),
          proposals,
        };
      } catch {
        return { answer: buildCounselAnswer(focus, text), proposals: [] as ChatProposal[] };
      }
    },
    onSuccess: (result) => {
      setBubbles((cur) => {
        const next: Bubble[] = [...cur, { id: `a-${Date.now()}`, role: "assistant", text: result.answer }];
        if (result.proposals.length) {
          next.push({ id: `p-${Date.now()}`, role: "proposals", items: result.proposals });
        }
        return next;
      });
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    },
  });

  const apply = useMutation({
    mutationFn: async (proposal: ChatProposal) => {
      const dossier = (people.data ?? []).find((p) => p.id === proposal.dossierId);
      if (!dossier) throw new Error("Không tìm thấy hồ sơ.");
      const merged = mergeDraftIntoFields(dossier.fields, [proposal.field]);
      return saveDossier({
        id: dossier.id,
        sourceText: dossier.sourceText.slice(0, SCA_SOURCE_MAX),
        fields: merged,
        stage: dossier.stage ?? "smart",
      });
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-people"] }),
        qc.invalidateQueries({ queryKey: ["sca-people-all"] }),
        qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
    },
  });

  if (!session) return <Redirect href="/login" />;

  function send(text: string) {
    const value = text.trim();
    if (!value || ask.isPending) return;
    setBubbles((cur) => [...cur, { id: `u-${Date.now()}`, role: "user", text: value }]);
    setInput("");
    ask.mutate(value);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Chat AI" onBack={() => router.back()} />
      <View style={styles.peerBar}>
        <Text style={styles.peerLabel}>Ngữ cảnh</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.peerRow}>
          {(people.data ?? []).slice(0, 24).map((p: ScaDossier) => {
            const on = focus?.id === p.id;
            return (
              <Pressable key={p.id} style={[styles.peer, on && styles.peerOn]} onPress={() => setFocusId(p.id)}>
                <Text style={[styles.peerText, on && styles.peerTextOn]} numberOfLines={1}>
                  {p.displayName}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        ref={listRef}
        data={bubbles}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.thread}
        renderItem={({ item }) => {
          if (item.role === "proposals") {
            return (
              <View style={styles.proposalWrap}>
                {item.items.map((p) => (
                  <View key={p.id} style={styles.proposal}>
                    <Text style={styles.proposalMeta}>
                      {p.dossierName} · {fieldLabel(p.field.key)}
                    </Text>
                    <Text style={styles.proposalValue}>{p.field.value}</Text>
                    <View style={styles.proposalActions}>
                      <Pressable
                        style={styles.accept}
                        disabled={apply.isPending}
                        onPress={() => apply.mutate(p)}
                      >
                        <Text style={styles.acceptText}>Xác nhận</Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          setBubbles((cur) =>
                            cur.map((b) =>
                              b.id === item.id && b.role === "proposals"
                                ? { ...b, items: b.items.filter((x) => x.id !== p.id) }
                                : b,
                            ),
                          )
                        }
                      >
                        <Text style={styles.reject}>Từ chối</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            );
          }
          return (
            <View style={[styles.bubble, item.role === "user" ? styles.user : styles.bot]}>
              <Text style={[styles.bubbleText, item.role === "user" && styles.userText]}>{item.text}</Text>
            </View>
          );
        }}
        ListFooterComponent={
          ask.isPending ? (
            <View style={styles.pending}>
              <ActivityIndicator color={color.leaf} />
              <Text style={styles.pendingText}>Đang nghĩ…</Text>
            </View>
          ) : undefined
        }
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
        {QUICK.map((q) => (
          <Pressable key={q} style={styles.quick} onPress={() => send(q)} disabled={ask.isPending || !focus}>
            <Text style={styles.quickText}>{q}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.composer}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={focus ? `Hỏi về ${focus.displayName}…` : "Chọn người rồi hỏi…"}
          placeholderTextColor={color.faint}
          style={styles.input}
          multiline
        />
        <Pressable
          style={[styles.send, (!input.trim() || ask.isPending) && styles.sendOff]}
          disabled={!input.trim() || ask.isPending}
          onPress={() => send(input)}
        >
          <Text style={styles.sendText}>Gửi</Text>
        </Pressable>
      </View>
      {ask.error instanceof Error ? <Text style={styles.err}>{ask.error.message}</Text> : null}
      {apply.isSuccess ? <Text style={styles.ok}>Đã ghi field vào hồ sơ.</Text> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  peerBar: { paddingHorizontal: 12, paddingTop: 4, gap: 6 },
  peerLabel: { fontSize: 11, fontWeight: "700", color: color.muted, textTransform: "uppercase" },
  peerRow: { gap: 8, paddingBottom: 8 },
  peer: {
    maxWidth: 140,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: color.slate50,
  },
  peerOn: { borderColor: color.leafBorderStrong, backgroundColor: color.leafSofter },
  peerText: { fontSize: 13, fontWeight: "600", color: color.slate700 },
  peerTextOn: { color: color.leafText },
  thread: { padding: 12, gap: 10, paddingBottom: 24 },
  bubble: { maxWidth: "92%", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  user: { alignSelf: "flex-end", backgroundColor: color.leaf },
  bot: { alignSelf: "flex-start", backgroundColor: color.slate100 },
  bubbleText: { fontSize: 14, lineHeight: 20, color: color.text },
  userText: { color: color.white },
  proposalWrap: { gap: 8 },
  proposal: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: color.leafBorder,
    backgroundColor: color.leafSofter,
    padding: 12,
    gap: 6,
  },
  proposalMeta: { fontSize: 11, fontWeight: "700", color: color.leafText },
  proposalValue: { fontSize: 14, color: color.text, lineHeight: 20 },
  proposalActions: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 4 },
  accept: {
    backgroundColor: color.leaf,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  acceptText: { color: color.white, fontWeight: "800", fontSize: 12 },
  reject: { color: color.danger, fontWeight: "700", fontSize: 12 },
  pending: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 },
  pendingText: { color: color.muted, fontSize: 13 },
  quickRow: { gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  quick: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: color.white,
  },
  quickText: { fontSize: 12, color: color.slate700, fontWeight: "600" },
  composer: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
    alignItems: "flex-end",
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: color.text,
  },
  send: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  sendOff: { backgroundColor: color.slate200 },
  sendText: { color: color.white, fontWeight: "700" },
  err: { color: color.danger, paddingHorizontal: 12, paddingBottom: 8 },
  ok: { color: color.leafText, paddingHorizontal: 12, paddingBottom: 8, fontWeight: "600" },
});
