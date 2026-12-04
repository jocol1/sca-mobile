import { X } from "lucide-react-native";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, parchment, radius, tw } from "@/lib/sca/theme";

type ScaSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Sits beside the title — e.g. an info button. */
  titleAside?: ReactNode;
  /** "wide" for forms (desktop ~760px); default fits pickers and short lists. */
  size?: "default" | "wide";
  /** Tap the dimmed area (or Back) to close. Off by default so forms are not dismissed by accident. */
  closeOnOutside?: boolean;
  /** The Quân sư sheets sit on parchment, like the tab they belong to. */
  tone?: "parchment";
  children: ReactNode;
};

/** Modal sheet: from the bottom on a phone, centred from 640px. Closes with X unless `closeOnOutside`. */
export function ScaSheet({ open, onClose, title, description, titleAside, size = "default", closeOnOutside, tone, children }: ScaSheetProps) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = size === "wide";
  const centred = width >= 640;
  const maxHeight = height * (wide ? 0.92 : 0.85);
  const pad = wide && centred ? 32 : 20;

  return (
    <Modal visible={open} transparent animationType={centred ? "fade" : "slide"} onRequestClose={closeOnOutside ? onClose : () => undefined}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={[styles.root, centred ? styles.rootCentred : styles.rootBottom]}>
        <Pressable accessible={false} style={styles.backdrop} onPress={closeOnOutside ? onClose : undefined} />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            centred ? { width: Math.min(wide ? 760 : 480, width - 32), borderRadius: radius.x3 } : styles.sheetBottom,
            { maxHeight, paddingBottom: centred ? 0 : insets.bottom },
            tone === "parchment" && styles.parchment,
          ]}
        >
          {centred ? null : <View style={styles.grip} />}
          <View style={[styles.head, { paddingHorizontal: pad }]}>
            <View style={styles.headText}>
              <View style={styles.titleRow}>
                <Text accessibilityRole="header" style={styles.title}>
                  {title}
                </Text>
                {titleAside}
              </View>
              {description ? <Text style={styles.description}>{description}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "close")} onPress={onClose} style={styles.close}>
              <X size={20} color={tw.slate700} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: wide && centred ? 32 : 20 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  rootBottom: { justifyContent: "flex-end" },
  rootCentred: { justifyContent: "center", alignItems: "center" },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(2,6,23,0.4)" },
  sheet: { backgroundColor: tw.white, overflow: "hidden" },
  parchment: { backgroundColor: parchment.bg },
  sheetBottom: { width: "100%", borderTopLeftRadius: radius.x3, borderTopRightRadius: radius.x3 },
  grip: { alignSelf: "center", marginTop: 8, height: 4, width: 40, borderRadius: radius.full, backgroundColor: tw.slate200 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 16 },
  headText: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  title: { fontFamily: font.semibold, fontSize: 18, color: tw.slate900, flexShrink: 1 },
  description: { marginTop: 4, fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: tw.slate500 },
  close: { height: 44, width: 44, borderRadius: radius.full, backgroundColor: tw.slate100, alignItems: "center", justifyContent: "center" },
});
