import { Image, Pressable, StyleSheet } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { useScaLayout } from "@/lib/layout";
import { setPendingScaDraft } from "@/lib/sca/assistantBridge";
import { setChatbotTakeoverOpen } from "@/lib/sca/chatbotTakeover";
import { chatToNote } from "@/lib/sca/core/chatTranscript";
import { extractScaDraft } from "@/lib/sca/client/extractDraft";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { sourceHref } from "@/lib/sca/sources";
import { useScaDossierList } from "@/hooks/sca/useScaDossierList";
import { useScaAssistant } from "@/hooks/sca/useScaAssistant";
import { saveNote } from "@/lib/sourceHub";
import { tw } from "@/lib/sca/theme";
import { ScaAssistantPanel } from "./ScaAssistantPanel";

const FAB_IMAGE = require("../../../assets/sca/smart-ai-chatbot.jpg");
/** Tab screens: the button sits above the bottom tab bar. */
const TAB_PATHS = ["/dashboard", "/smart", "/sources", "/meetings"];
/** Screens of the SCA section that show the button (forms and the DM chat keep their bottom free). */
function showsButton(path: string): boolean {
  return TAB_PATHS.includes(path) || path.startsWith("/sca/") || path.startsWith("/source-contact/");
}

/**
 * Web `ScaAssistantHost`: one assistant for the whole app, mounted above every screen so the chat
 * survives moving between them. The floating button opens it on the SCA screens.
 */
export function ScaAssistantHost() {
  const { session } = useAuth();
  if (!session) return null;
  return <SignedInAssistant />;
}

function SignedInAssistant() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { ipad } = useScaLayout();
  const pathname = usePathname();
  const list = useScaDossierList();
  const openId = pathname.startsWith("/sca/") ? decodeURIComponent(pathname.slice(5)) : null;
  const open = openId ? (list.data ?? []).find((dossier) => dossier.id === openId) : undefined;

  const assistant = useScaAssistant({
    dossiers: list.data ?? [],
    // Sources screens search Contact Sources first; everything else searches SCA people first.
    searchPlace: pathname.startsWith("/source") ? "source" : "smart",
    openProfile: open ? { id: open.id, name: open.displayName } : null,
    onAddNote: async (note) => {
      const fields = (await extractScaDraft(note, open?.fields ?? null)).filter((field) => field.value.trim());
      if (fields.length === 0) return t("sca", "assistantNothing");
      // "AI thêm nhanh" opens with the split note in its preview, for the open person or a new one.
      setPendingScaDraft({ note, fields, ...(open ? { dossierId: open.id } : {}) });
      setChatbotTakeoverOpen(false);
      router.push(open ? `/smart-input?id=${encodeURIComponent(open.id)}` : "/smart-input");
      return t("sca", "assistantAdded").replace("{n}", String(fields.length));
    },
  });

  function go(href: string) {
    assistant.hide();
    router.push(href as never);
  }

  const bottom = insets.bottom + (TAB_PATHS.includes(pathname) && !ipad ? 76 : 20);

  return (
    <>
      {showsButton(pathname) && !assistant.open ? (
        <Pressable
          onPress={() => setChatbotTakeoverOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t("sca", "assistantName")}
          style={({ pressed }) => [styles.fab, { bottom }, pressed && styles.pressed]}
        >
          <Image source={FAB_IMAGE} style={styles.fabImage} />
        </Pressable>
      ) : null}
      <ScaAssistantPanel
        assistant={assistant}
        onOpenPerson={(dossier) => go(`/sca/${encodeURIComponent(dossier.id)}`)}
        onOpenSmart={(id) => go(`/sca/${encodeURIComponent(id)}`)}
        onOpenSource={(hit) => go(sourceHref(`${hit.source}:${hit.source_ref}`))}
        onOpenNotes={() => go("/source-notes")}
        onSaveChat={async () => {
          const note = chatToNote(assistant.messages);
          await saveNote({ title: note.title, body: note.content });
          return true;
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: tw.white,
    backgroundColor: tw.blue600,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },
  fabImage: { width: "100%", height: "100%" },
});
