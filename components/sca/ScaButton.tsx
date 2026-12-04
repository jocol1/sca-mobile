import type { LucideIcon } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { font, radius, tw } from "@/lib/sca/theme";

/** `scaPrimaryButtonClass` / `scaGhostButtonClass` of the web. */
export function ScaButton({
  label,
  onPress,
  kind = "primary",
  Icon,
  busy,
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "ghost" | "danger";
  Icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
}) {
  const off = disabled || busy;
  const ink = kind === "primary" ? (off ? tw.slate500 : tw.white) : kind === "danger" ? tw.rose700 : tw.slate700;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.base, styles[kind], off && (kind === "primary" ? styles.offPrimary : styles.off), pressed && styles.pressed]}
    >
      {busy ? <ActivityIndicator size="small" color={ink} /> : Icon ? <Icon size={16} color={ink} /> : null}
      <Text style={[styles.text, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.xl, paddingHorizontal: 16 },
  primary: { backgroundColor: tw.blue700 },
  ghost: { borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  danger: { borderWidth: 1, borderColor: tw.rose200, backgroundColor: tw.rose50 },
  offPrimary: { backgroundColor: tw.slate200 },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.8 },
  text: { fontFamily: font.semibold, fontSize: 14 },
});
