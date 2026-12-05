import { useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NotebookPen, Search, Send, Sparkles, UserPlus, X, type LucideIcon } from "lucide-react-native";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import type { ScaIntent } from "@/lib/sca/core/intent";
import type { ScaSourceHit } from "@/lib/sca/core/search";
import type { useScaAssistant } from "@/hooks/sca/useScaAssistant";
import type { ScaDossier } from "@/lib/sca/types";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaAssistantMessageItem } from "./ScaAssistantMessageItem";

const INTENT_ICONS: Record<ScaIntent, LucideIcon> = { search: Search, add: UserPlus, opportunity: Sparkles };
const MAX_INPUT = 8000;

type ScaAssistantPanelProps = {
  assistant: ReturnType<typeof useScaAssistant>;
  onOpenPerson: (dossier: ScaDossier) => void;
  onOpenSource: (hit: ScaSourceHit) => void;
  /** Open a dossier by id, e.g. one just added to Smart from a Sources card. */
  onOpenSmart: (dossierId: string) => void;
  /** Save the conversation into Ghi chú; resolves true when saved. */
  onSaveChat: () => Promise<boolean>;
  onOpenNotes: () => void;
};

/**
 * Web `ScaAssistantPanel`: header "Trợ lý SCA", the conversation, and the input.
 * Its own state (draft, save) lives here, outside the Modal, so it survives hiding.
 */
export function ScaAssistantPanel({ assistant, onOpenPerson, onOpenSource, onOpenSmart, onSaveChat, onOpenNotes }: ScaAssistantPanelProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { open, messages, busy, pinned } = assistant;
  const [draft, setDraft] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedCount, setSavedCount] = useState(0);
  const listRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const wide = width >= 768;
  // New messages after a save are not in that note yet.
  const shownSave = saveState === "saved" && savedCount !== messages.length ? "idle" : saveState;

  useEffect(() => {
    const timer = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(timer);
  }, [messages.length, busy]);

  async function saveChat() {
    if (messages.length === 0 || saveState === "saving") return;
    setSaveState("saving");
    const ok = await onSaveChat().catch(() => false);
    setSavedCount(messages.length);
    setSaveState(ok ? "saved" : "error");
  }

  function submit(text = draft) {
    if (!text.trim() || busy) return;
    void assistant.send(text);
    setDraft("");
  }

  const PinnedIcon = pinned ? INTENT_ICONS[pinned] : null;

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={assistant.hide}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.root}>
        <Pressable accessible={false} style={styles.backdrop} onPress={assistant.hide} />
        <View
          accessibilityViewIsModal
          accessibilityLabel={t("sca", "assistantName")}
          style={[
            styles.panel,
            wide
              ? { right: 24, top: insets.top + 24, bottom: insets.bottom + 24, width: 440, borderRadius: radius.xl }
              : { left: 8, right: 8, top: insets.top + 16, bottom: insets.bottom + 16 },
          ]}
        >
          <View style={styles.header}>
            <Text numberOfLines={1} style={styles.title}>
              {t("sca", "assistantName")}
            </Text>
            <Pressable
              onPress={() => void saveChat()}
              disabled={messages.length === 0 || saveState === "saving"}
              accessibilityLabel={t("sca", "chatSaveToNotes")}
              style={[styles.saveBtn, (messages.length === 0 || saveState === "saving") && styles.dim]}
            >
              {saveState === "saving" ? <ActivityIndicator size="small" color={tw.white} /> : <NotebookPen size={16} color={tw.white} />}
              <Text style={styles.saveText}>{shownSave === "saved" ? t("sca", "chatSavedShort") : t("sca", "chatSaveToNotes")}</Text>
            </Pressable>
            <Pressable onPress={assistant.hide} accessibilityLabel={t("sca", "close")} hitSlop={6} style={styles.closeBtn}>
              <X size={24} color={tw.white} />
            </Pressable>
          </View>

          <ScrollView ref={listRef} style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
            {messages.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.intro}>{t("sca", "assistantIntro")}</Text>
                <Text style={styles.tryLabel}>{t("sca", "assistantTryLabel")}</Text>
                <View style={styles.chips}>
                  {(["assistantSuggest1", "assistantSuggest2", "assistantSuggest3"] as const).map((key) => (
                    <Pressable key={key} disabled={busy} onPress={() => submit(t("sca", key))} style={[styles.chip, busy && styles.dim]}>
                      <Text style={styles.chipText}>{t("sca", key)}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : (
              messages.map((message) => (
                <ScaAssistantMessageItem
                  key={message.id}
                  message={message}
                  onOpenPerson={onOpenPerson}
                  onOpenSource={onOpenSource}
                  onOpenSmart={onOpenSmart}
                  onAddToSmart={(hit) => void assistant.addToSmart(message.id, hit)}
                  onExpand={busy ? undefined : () => void assistant.expandSearch(message.id)}
                  onRerun={busy ? undefined : (intent) => void assistant.rerun(message.id, intent)}
                />
              ))
            )}
            {busy ? (
              <View style={styles.thinking} accessibilityLabel={t("sca", "assistantThinking")}>
                <ActivityIndicator size="small" color={tw.slate400} />
                <Text style={styles.thinkingText}>{t("sca", "assistantThinking")}</Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            {pinned && PinnedIcon ? (
              <View style={styles.pinned}>
                <PinnedIcon size={14} color={tw.blue800} />
                <Text style={styles.pinnedText}>{t("sca", `intent_${pinned}`)}</Text>
                <Pressable onPress={assistant.unpin} accessibilityLabel={t("sca", "close")} hitSlop={8}>
                  <X size={12} color={tw.blue800} />
                </Pressable>
              </View>
            ) : null}
            <View style={styles.inputRow}>
              <TextInput
                value={draft}
                onChangeText={(text) => setDraft(text.slice(0, MAX_INPUT))}
                placeholder={t("sca", "assistantPlaceholder")}
                placeholderTextColor={tw.slate400}
                accessibilityLabel={t("sca", "assistantPlaceholder")}
                multiline
                maxLength={MAX_INPUT}
                onKeyPress={(event) => {
                  // Web keyboard: Enter sends, Shift+Enter keeps a new line (the hint below says so).
                  const key = event.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
                  if (Platform.OS === "web" && key.key === "Enter" && !key.shiftKey && !key.isComposing) {
                    event.preventDefault();
                    submit();
                  }
                }}
                style={styles.input}
              />
              <Pressable
                onPress={() => submit()}
                disabled={busy || !draft.trim()}
                accessibilityLabel={t("sca", "assistantSend")}
                style={[styles.send, (busy || !draft.trim()) && styles.dim]}
              >
                <Send size={16} color={tw.white} />
              </Pressable>
            </View>
            {shownSave === "saved" ? (
              <Text style={styles.saved}>
                {t("sca", "chatSaved")}{" "}
                <Text onPress={onOpenNotes} style={styles.savedLink}>
                  {t("sca", "chatOpenNotes")}
                </Text>
              </Text>
            ) : shownSave === "error" ? (
              <Text style={styles.saveError}>{t("sca", "chatSaveFailed")}</Text>
            ) : (
              <Text style={styles.hint}>{t("sca", "assistantHint")}</Text>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(15,23,42,0.25)" },
  panel: {
    position: "absolute",
    overflow: "hidden",
    borderRadius: radius.x2,
    borderWidth: 1,
    borderColor: tw.slate200,
    backgroundColor: tw.white,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  header: { height: 54, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: tw.blue600, paddingLeft: 14, paddingRight: 4 },
  title: { flex: 1, minWidth: 0, fontFamily: font.semibold, fontSize: 19, color: tw.white },
  saveBtn: { height: 36, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.lg, backgroundColor: "rgba(255,255,255,0.15)", paddingHorizontal: 10 },
  saveText: { fontFamily: font.semibold, fontSize: 12, color: tw.white },
  closeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.lg },
  dim: { opacity: 0.45 },
  list: { flex: 1, borderBottomWidth: 1, borderBottomColor: tw.slate100 },
  listContent: { padding: 12, gap: 12 },
  empty: { gap: 12, paddingVertical: 16 },
  intro: { fontFamily: font.body, fontSize: 14, lineHeight: 24, color: tw.slate500 },
  tryLabel: { fontFamily: font.semibold, fontSize: 12, color: tw.slate400 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderRadius: radius.full, borderWidth: 1, borderColor: tw.blue200, backgroundColor: tw.blue50, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { fontFamily: font.medium, fontSize: 12, color: tw.blue800 },
  thinking: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.x2, backgroundColor: tw.slate100, paddingHorizontal: 14, paddingVertical: 10 },
  thinkingText: { fontFamily: font.body, fontSize: 13, color: tw.slate500 },
  footer: { backgroundColor: tw.slate50, padding: 12 },
  pinned: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8, borderRadius: radius.full, backgroundColor: tw.blue100, paddingHorizontal: 10, paddingVertical: 4 },
  pinnedText: { fontFamily: font.semibold, fontSize: 12, color: tw.blue800 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: tw.slate300,
    backgroundColor: tw.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: font.body,
    fontSize: 14,
    color: tw.slate900,
  },
  send: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.lg, backgroundColor: tw.blue600 },
  saved: { marginTop: 8, fontFamily: font.body, fontSize: 12, color: tw.emerald700 },
  savedLink: { fontFamily: font.semibold, textDecorationLine: "underline" },
  saveError: { marginTop: 8, fontFamily: font.body, fontSize: 12, color: tw.red600 },
  hint: { marginTop: 8, fontFamily: font.body, fontSize: 12, color: tw.slate400 },
});
