import { useEffect, useState } from "react";
import { Animated, Image, PanResponder, Pressable, StyleSheet, useWindowDimensions } from "react-native";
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
const FAB = 56;
const EDGE = 12;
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
        <DraggableFab bottom={bottom} top={insets.top} label={t("sca", "assistantName")} onPress={() => setChatbotTakeoverOpen(true)} />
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

type Bounds = { width: number; height: number; top: number; bottom: number };

function clampFab(x: number, y: number, b: Bounds) {
  return {
    x: Math.min(Math.max(EDGE, x), b.width - FAB - EDGE),
    y: Math.min(Math.max(b.top + EDGE, y), b.height - FAB - b.bottom),
  };
}

/** Where the button was dropped; kept while the app runs, so it stays put across screens. */
let dropped: { x: number; y: number } | null = null;

/** Position, drag handling and screen bounds of the button, made once per mount (plain closure, no refs). */
function makeFabDrag(initial: Bounds) {
  let bounds = initial;
  let current = dropped ? clampFab(dropped.x, dropped.y, bounds) : clampFab(bounds.width - FAB - 16, bounds.height - FAB - bounds.bottom, bounds);
  let start = current;
  /** Set once a press turns into a drag, so letting go after a drag does not open the chat. */
  let dragged = false;
  const pos = new Animated.ValueXY(current);
  pos.addListener((value) => {
    current = value;
  });
  const responder = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_event, gesture) => Math.abs(gesture.dx) > 6 || Math.abs(gesture.dy) > 6,
    onPanResponderGrant: () => {
      start = current;
      dragged = true;
    },
    onPanResponderMove: (_event, gesture) => {
      pos.setValue(clampFab(start.x + gesture.dx, start.y + gesture.dy, bounds));
    },
    onPanResponderRelease: (_event, gesture) => {
      const moved = clampFab(start.x + gesture.dx, start.y + gesture.dy, bounds);
      const side = moved.x + FAB / 2 + gesture.vx * 40 < bounds.width / 2 ? EDGE : bounds.width - FAB - EDGE;
      dropped = { x: side, y: moved.y };
      Animated.spring(pos, { toValue: dropped, useNativeDriver: false, friction: 7, tension: 60 }).start();
    },
    onPanResponderTerminationRequest: () => false,
  });
  /** New screen size or tab bar: keep a dropped button on screen; otherwise sit in the corner. */
  function resize(next: Bounds) {
    bounds = next;
    pos.setValue(dropped ? clampFab(dropped.x, dropped.y, next) : clampFab(next.width - FAB - 16, next.height - FAB - next.bottom, next));
  }
  return {
    pos,
    responder,
    resize,
    /** A new press starts clean. */
    pressIn: () => {
      dragged = false;
    },
    /** True when this press was a drag: the web still delivers the click after it. */
    wasDrag: () => dragged,
    dispose: () => pos.removeAllListeners(),
  };
}

/**
 * The floating button: tap opens the assistant, drag moves it anywhere (a few px of movement
 * starts a drag, so taps still work). On release it settles on the nearest side edge.
 */
function DraggableFab({ bottom, top, label, onPress }: { bottom: number; top: number; label: string; onPress: () => void }) {
  const { width, height } = useWindowDimensions();
  const [drag] = useState(() => makeFabDrag({ width, height, top, bottom }));
  const { pos, responder } = drag;

  useEffect(() => {
    drag.resize({ width, height, top, bottom });
  }, [drag, width, height, top, bottom]);
  useEffect(() => drag.dispose, [drag]);

  return (
    <Animated.View {...responder.panHandlers} style={[styles.fab, { transform: pos.getTranslateTransform() }]}>
      <Pressable
        onPressIn={drag.pressIn}
        onPress={() => {
          if (!drag.wasDrag()) onPress();
        }}
        accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.fabInner, pressed && styles.pressed]}>
        <Image source={FAB_IMAGE} style={styles.fabImage} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fabInner: { flex: 1 },
  fab: {
    position: "absolute",
    left: 0,
    top: 0,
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
