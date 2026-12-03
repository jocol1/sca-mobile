import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MessageCircle, Minus, Send, X } from "lucide-react-native";
import { askChatAi, extractFields, saveDossier } from "../lib/api";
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

const QUICK = ["Chuẩn bị buổi gặp", "Tóm tắt hồ sơ", "Gợi ý chiến lược"];
const FAB = 56;
const PANEL_W = Math.min(360, Dimensions.get("window").width - 24);
const PANEL_H = Math.min(520, Dimensions.get("window").height * 0.62);

type Props = {
  dossier: ScaDossier;
  /** Hide header Chat button duplication when fab is present */
  visible?: boolean;
};

export function FloatingChatBot({ dossier, visible = true }: Props) {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const win = Dimensions.get("window");
  const startX = win.width - FAB - 16;
  const startY = win.height - FAB - insets.bottom - 88;

  const x = useSharedValue(startX);
  const y = useSharedValue(startY);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const openProg = useSharedValue(0);

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [bubbles, setBubbles] = useState<Bubble[]>([
    {
      id: "welcome",
      role: "assistant",
      text: `Chat về ${dossier.displayName}. Hỏi chuẩn bị gặp, chiến lược, hoặc dán ghi chú để nhận đề xuất field.`,
    },
  ]);
  const listRef = useRef<FlatList<Bubble>>(null);

  const ask = useMutation({
    mutationFn: async (raw: string) => {
      const text = raw.trim();
      if (!text) throw new Error("Nhập câu hỏi.");
      try {
        const remote = await askChatAi({
          question: text,
          context: summarizeDossier(dossier),
          dossierName: dossier.displayName,
        });
        return { answer: remote.answer, proposals: draftsToProposals(dossier, remote.fields) };
      } catch {
        /* fallback */
      }
      const wantsExtract = text.length > 80 || /[:\n]/.test(text);
      if (wantsExtract) {
        const drafts = await extractFields(`${summarizeDossier(dossier)}\n\n${text}`);
        const proposals = draftsToProposals(dossier, drafts);
        return {
          answer: proposals.length
            ? `Đề xuất ${proposals.length} field — xác nhận bên dưới.`
            : "Chưa tách được field.",
          proposals,
        };
      }
      if (looksLikeCounselAsk(text) || /tóm tắt|chiến lược/i.test(text)) {
        return { answer: buildCounselAnswer(dossier, text), proposals: [] as ChatProposal[] };
      }
      return { answer: buildCounselAnswer(dossier, text), proposals: [] as ChatProposal[] };
    },
    onSuccess: (result) => {
      setBubbles((cur) => {
        const next: Bubble[] = [...cur, { id: `a-${Date.now()}`, role: "assistant", text: result.answer }];
        if (result.proposals.length) next.push({ id: `p-${Date.now()}`, role: "proposals", items: result.proposals });
        return next;
      });
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 40);
    },
  });

  const apply = useMutation({
    mutationFn: async (proposal: ChatProposal) => {
      const merged = mergeDraftIntoFields(dossier.fields, [proposal.field]);
      return saveDossier({
        id: dossier.id,
        sourceText: dossier.sourceText.slice(0, SCA_SOURCE_MAX),
        fields: merged,
        stage: dossier.stage ?? "smart",
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["sca-people"] });
      void qc.invalidateQueries({ queryKey: ["sca-people-all"] });
    },
  });

  function setOpenJS(next: boolean) {
    setOpen(next);
    openProg.set(withSpring(next ? 1 : 0, { duration: 320, dampingRatio: 0.85 }));
  }

  const pan = Gesture.Pan()
    .minDistance(6)
    .onBegin(() => {
      dragX.set(x.get());
      dragY.set(y.get());
    })
    .onUpdate((e) => {
      const nx = Math.min(Math.max(8, dragX.get() + e.translationX), win.width - FAB - 8);
      const ny = Math.min(
        Math.max(insets.top + 8, dragY.get() + e.translationY),
        win.height - FAB - insets.bottom - 8,
      );
      x.set(nx);
      y.set(ny);
    })
    .onEnd(() => {
      const snapLeft = x.get() < win.width / 2;
      const target = snapLeft ? 12 : win.width - FAB - 12;
      x.set(withSpring(target, { duration: 400, dampingRatio: 0.8 }));
    });

  const tap = Gesture.Tap().onEnd(() => {
    runOnJS(setOpenJS)(true);
  });

  const fabGesture = Gesture.Exclusive(pan, tap);

  const fabStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }],
    opacity: openProg.get() > 0.2 ? 0 : 1,
  }));

  const panelStyle = useAnimatedStyle(() => {
    const p = openProg.get();
    return {
      opacity: p,
      transform: [
        { translateX: x.get() + FAB - PANEL_W },
        { translateY: Math.min(y.get() - PANEL_H + FAB, win.height - PANEL_H - insets.bottom - 12) },
        { scale: 0.94 + 0.06 * p },
      ],
    };
  });

  function send(text: string) {
    const value = text.trim();
    if (!value || ask.isPending) return;
    setBubbles((cur) => [...cur, { id: `u-${Date.now()}`, role: "user", text: value }]);
    setInput("");
    ask.mutate(value);
  }

  if (!visible) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View style={[styles.panelWrap, panelStyle]} pointerEvents={open ? "auto" : "none"}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.panel}>
          <View style={styles.panelHead}>
            <MessageCircle size={16} color={color.leafText} />
            <Text style={styles.panelTitle} numberOfLines={1}>
              Chat · {dossier.displayName}
            </Text>
            <Pressable onPress={() => setOpenJS(false)} hitSlop={10} style={styles.headBtn}>
              <Minus size={18} color={color.slate600} />
            </Pressable>
            <Pressable onPress={() => setOpenJS(false)} hitSlop={10} style={styles.headBtn}>
              <X size={18} color={color.slate600} />
            </Pressable>
          </View>

          <FlatList
            ref={listRef}
            data={bubbles}
            keyExtractor={(item) => item.id}
            style={styles.thread}
            contentContainerStyle={{ gap: 8, padding: 10 }}
            renderItem={({ item }) => {
              if (item.role === "proposals") {
                return (
                  <View style={{ gap: 6 }}>
                    {item.items.map((p) => (
                      <View key={p.id} style={styles.proposal}>
                        <Text style={styles.proposalMeta}>{fieldLabel(p.field.key)}</Text>
                        <Text style={styles.proposalVal}>{p.field.value}</Text>
                        <Pressable
                          style={styles.accept}
                          disabled={apply.isPending}
                          onPress={() => apply.mutate(p)}
                        >
                          <Text style={styles.acceptText}>Xác nhận</Text>
                        </Pressable>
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
                  <ActivityIndicator color={color.leaf} size="small" />
                  <Text style={styles.pendingText}>Đang nghĩ…</Text>
                </View>
              ) : (
                <View />
              )
            }
          />

          <View style={styles.quickRow}>
            {QUICK.map((q) => (
              <Pressable key={q} style={styles.quick} onPress={() => send(q)} disabled={ask.isPending}>
                <Text style={styles.quickText}>{q}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.composer}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Hỏi AI…"
              placeholderTextColor={color.faint}
              style={styles.input}
              multiline
            />
            <Pressable
              style={[styles.send, (!input.trim() || ask.isPending) && styles.sendOff]}
              disabled={!input.trim() || ask.isPending}
              onPress={() => send(input)}
            >
              <Send size={16} color={color.white} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Animated.View>

      <GestureDetector gesture={fabGesture}>
        <Animated.View style={[styles.fab, fabStyle]}>
          <MessageCircle size={24} color={color.white} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    left: 0,
    top: 0,
    width: FAB,
    height: FAB,
    borderRadius: FAB / 2,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    zIndex: 50,
  },
  panelWrap: {
    position: "absolute",
    left: 0,
    top: 0,
    width: PANEL_W,
    height: PANEL_H,
    zIndex: 60,
  },
  panel: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: color.white,
    borderWidth: 1,
    borderColor: color.leafBorder,
    overflow: "hidden",
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  panelHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: color.leafSofter,
    borderBottomWidth: 1,
    borderBottomColor: color.leafBorder,
  },
  panelTitle: { flex: 1, fontSize: 14, fontWeight: "800", color: color.leafText },
  headBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  thread: { flex: 1 },
  bubble: { maxWidth: "92%", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  user: { alignSelf: "flex-end", backgroundColor: color.leaf },
  bot: { alignSelf: "flex-start", backgroundColor: color.slate100 },
  bubbleText: { fontSize: 13, lineHeight: 18, color: color.text },
  userText: { color: color.white },
  proposal: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.leafBorder,
    backgroundColor: color.leafSofter,
    padding: 10,
    gap: 4,
  },
  proposalMeta: { fontSize: 11, fontWeight: "800", color: color.leafText },
  proposalVal: { fontSize: 13, color: color.text, lineHeight: 18 },
  accept: {
    alignSelf: "flex-start",
    marginTop: 4,
    backgroundColor: color.leaf,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  acceptText: { color: color.white, fontWeight: "800", fontSize: 12 },
  pending: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 },
  pendingText: { fontSize: 12, color: color.muted },
  quickRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: 10, paddingBottom: 6 },
  quick: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: color.slate50,
  },
  quickText: { fontSize: 11, fontWeight: "600", color: color.slate700 },
  composer: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 10,
    paddingBottom: 10,
    alignItems: "flex-end",
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 90,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: color.text,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  sendOff: { backgroundColor: color.slate200 },
});
