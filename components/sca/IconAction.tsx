import type { LucideIcon } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { radius, tw } from "@/lib/sca/theme";

/** The small ✓ / ✕ buttons of an inline editor. */
export function IconAction({ Icon, label, onPress, color = tw.slate400, busy }: { Icon: LucideIcon; label: string; onPress: () => void; color?: string; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      {busy ? <ActivityIndicator size="small" color={color} /> : <Icon size={18} color={color} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { height: 36, width: 36, alignItems: "center", justifyContent: "center", borderRadius: radius.sm },
  pressed: { backgroundColor: tw.slate100 },
});
