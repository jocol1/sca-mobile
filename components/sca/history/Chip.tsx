import type { LucideIcon } from "lucide-react-native";
import { Pressable, StyleSheet, Text } from "react-native";
import { font, radius, tw } from "@/lib/sca/theme";

/** A rounded choice chip: history kinds, milestone states. */
export function Chip({
  active,
  label,
  onPress,
  Icon,
  tone,
  role = "button",
}: {
  active: boolean;
  label: string;
  onPress: () => void;
  Icon?: LucideIcon;
  /** Colours while not chosen. */
  tone?: { background: string; ink: string };
  role?: "button" | "radio";
}) {
  const ink = active ? tw.blue800 : (tone?.ink ?? tw.slate600);
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === "radio" ? { checked: active } : { selected: active }}
      aria-checked={role === "radio" ? active : undefined}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: active ? tw.blue50 : (tone?.background ?? tw.slate100) }, active && styles.on]}
    >
      {Icon ? <Icon size={14} color={ink} /> : null}
      <Text style={[styles.text, active && styles.textOn, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.full, borderWidth: 1, borderColor: "transparent", paddingHorizontal: 14 },
  on: { borderColor: tw.blue200 },
  text: { fontFamily: font.medium, fontSize: 14 },
  textOn: { fontFamily: font.semibold },
});
