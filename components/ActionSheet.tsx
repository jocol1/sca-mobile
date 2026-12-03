import type { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { t } from "../lib/strings";
import { color } from "../lib/theme";

/** Bottom sheet styled like web ScaSheet: handle, title+X, scroll body. */
export function ActionSheet({
  visible,
  title,
  hint,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  hint?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t.close} />
        <View style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>{title}</Text>
              {hint ? <Text style={styles.hint}>{hint}</Text> : null}
            </View>
            <Pressable onPress={onClose} style={styles.close} accessibilityLabel={t.close}>
              <X size={20} color={color.slate700} />
            </Pressable>
          </View>
          <View style={styles.body}>{children}</View>
        </View>
      </View>
    </Modal>
  );
}

export function ActionItem({
  label,
  onPress,
  danger,
  icon,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
  icon?: ReactNode;
}) {
  return (
    <Pressable onPress={onPress} style={styles.item}>
      {icon ? <View style={styles.itemIcon}>{icon}</View> : null}
      <Text style={[styles.itemText, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(2,6,23,0.4)" },
  sheet: {
    backgroundColor: color.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
    maxHeight: "85%",
    shadowColor: "#0f172a",
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 16,
  },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 999, backgroundColor: color.slate200, marginBottom: 8 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingBottom: 12 },
  headerText: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontSize: 18, fontWeight: "600", color: color.text, letterSpacing: -0.2 },
  hint: { fontSize: 14, lineHeight: 20, color: color.muted },
  close: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: color.slate100,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { gap: 2 },
  item: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.slate200,
  },
  itemIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: color.slate50,
    alignItems: "center",
    justifyContent: "center",
  },
  itemText: { flex: 1, fontSize: 16, fontWeight: "500", color: color.text },
  danger: { color: color.danger },
});
