import type { LucideIcon } from "lucide-react-native";
import { useEffect, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { font, parchment } from "@/lib/sca/theme";

/** `advisorTheme` of the web: parchment, seals and the two kinds of button. */
export const ink = {
  line: "rgba(200,169,110,0.7)",
  cardLine: "rgba(200,169,110,0.8)",
  soft: "#EFE0C8",
  tint: "#F9E6E2",
  body: "#3A2A18",
  done: "#1F5E4B",
  doneFill: "#E8F2ED",
} as const;

export const advisorStyles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, borderColor: ink.cardLine, backgroundColor: parchment.card, padding: 12 },
  box: { borderRadius: 4, borderWidth: 1, borderColor: ink.cardLine, backgroundColor: parchment.card, paddingHorizontal: 14, paddingVertical: 12 },
  title: { fontFamily: font.bodyBold, fontSize: 15, lineHeight: 22, color: parchment.ink },
  heading: { fontFamily: font.bodyBold, fontSize: 13, color: parchment.ink },
  muted: { fontFamily: font.body, fontSize: 13, lineHeight: 20, color: parchment.muted },
  text: { fontFamily: font.body, fontSize: 14, lineHeight: 24, color: ink.body },
});

export function AdvisorSeal({ mark, size = 32, textSize = 10 }: { mark: string; size?: number; textSize?: number }) {
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.seal, { height: size, width: size }]}>
      <Text numberOfLines={1} style={[styles.sealText, { fontSize: textSize }]}>
        {mark}
      </Text>
    </View>
  );
}

/** "seal" = the red stamp; "bronze" = the quiet framed one. Presses down like a stamp. */
export function AdvisorButton({
  label,
  onPress,
  kind = "seal",
  Icon,
  busy,
  disabled,
  iconOnly,
  iconColor,
  count,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: "seal" | "bronze";
  Icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  /** Narrow screens show the icon alone; the label still names the button. */
  iconOnly?: boolean;
  iconColor?: string;
  count?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const color = kind === "seal" ? parchment.card : parchment.bronzeInk;
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.button, kind === "seal" ? styles.stamp : styles.bronze, pressed && styles.pressed, off && styles.off, style]}
    >
      {busy ? <ActivityIndicator size="small" color={color} /> : Icon ? <Icon size={16} color={iconColor ?? color} /> : null}
      {iconOnly ? null : <Text style={[styles.buttonText, { color }]}>{label}</Text>}
      {count ? <Text style={styles.count}>{count}</Text> : null}
    </Pressable>
  );
}

/** The scroll unrolls when `watch` changes: another advisor, another mode, a new plan. Content stays mounted. */
export function AdvisorUnfurl({ watch, children, style }: { watch: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const progress = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    progress.set(0);
    progress.set(withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
  }, [watch, still, progress]);
  const motion = useAnimatedStyle(() => ({ opacity: progress.get(), transform: [{ translateY: (1 - progress.get()) * 18 }] }));
  return <Animated.View style={[style, motion]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  seal: { alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: parchment.seal, transform: [{ rotate: "-8deg" }] },
  sealText: { fontFamily: font.bodyBold, color: parchment.seal },
  button: { minHeight: 44, minWidth: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 4, paddingHorizontal: 12 },
  stamp: { backgroundColor: parchment.seal },
  bronze: { borderWidth: 1, borderColor: parchment.gold, backgroundColor: parchment.card },
  pressed: { transform: [{ scale: 0.97 }, { translateY: 1 }] },
  off: { opacity: 0.5 },
  buttonText: { fontFamily: font.bodySemibold, fontSize: 14 },
  count: { overflow: "hidden", borderRadius: 999, backgroundColor: "rgba(158,42,43,0.1)", paddingHorizontal: 6, fontFamily: font.bodySemibold, fontSize: 11, color: parchment.seal },
});
