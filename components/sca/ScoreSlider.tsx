import { useState } from "react";
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";

const STEP = 5;
const THUMB = 18;
const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value / STEP) * STEP));

/**
 * `<input type="range" min=0 max=100 step=5>`: tap or drag the track; tapping the number clears the score.
 * Built on the responder system so no native slider module is needed.
 */
export function ScoreSlider({
  code,
  label,
  score,
  color,
  onChange,
}: {
  code: string;
  label: string;
  score: number | undefined;
  color: string;
  onChange: (next: number | undefined) => void;
}) {
  const { t } = useTranslation();
  const [width, setWidth] = useState(0);
  const pick = (event: GestureResponderEvent) => {
    if (width > 0) onChange(clamp((event.nativeEvent.locationX / width) * 100));
  };
  const at = score ?? 0;
  return (
    <View style={styles.row}>
      <Text numberOfLines={1} style={styles.code}>
        {code} <Text style={styles.label}>{label}</Text>
      </Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${code} ${label}`}
        accessibilityValue={{ min: 0, max: 100, now: at }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) => onChange(clamp(at + (event.nativeEvent.actionName === "increment" ? STEP : -STEP)))}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        // Once a finger is on the track, neither the scroll view nor the tab swipe may take it away.
        onResponderTerminationRequest={() => false}
        onResponderGrant={pick}
        onResponderMove={pick}
        style={[styles.hit, score == null && styles.unset]}
      >
        {/* Nothing inside takes touches, so locationX is always measured from the track. */}
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.fill, { width: `${at}%`, backgroundColor: color }]} />
        </View>
        <View pointerEvents="none" style={[styles.thumb, { left: (at / 100) * Math.max(0, width - THUMB), backgroundColor: color }]} />
      </View>
      {score != null ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t("sca", "commClear")} ${code}`} onPress={() => onChange(undefined)} hitSlop={8} style={styles.value}>
          <Text style={styles.score}>{score}</Text>
        </Pressable>
      ) : (
        <View style={styles.value}>
          <Text style={styles.none}>–</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  code: { width: 76, fontFamily: font.semibold, fontSize: 12, color: tw.slate700 },
  label: { fontFamily: font.regular, color: tw.slate500 },
  hit: { flex: 1, height: 36, justifyContent: "center" },
  unset: { opacity: 0.4 },
  track: { height: 6, borderRadius: radius.full, backgroundColor: tw.slate200, overflow: "hidden" },
  fill: { height: 6 },
  thumb: { position: "absolute", top: (36 - THUMB) / 2, height: THUMB, width: THUMB, borderRadius: radius.full },
  value: { width: 32, alignItems: "flex-end" },
  score: { fontFamily: font.bold, fontSize: 12, color: tw.slate900 },
  none: { fontFamily: font.regular, fontSize: 12, color: tw.slate400 },
});
