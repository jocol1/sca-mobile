import { Pressable, StyleSheet, Text, View } from "react-native";
import { Check } from "lucide-react-native";
import { TAB_ICONS } from "../lib/chrome";
import { useScaLayout } from "../lib/layout";
import { SCA_TAB_IDS, type ScaTabId } from "../lib/types";
import { t, tabLabel } from "../lib/strings";
import { color } from "../lib/theme";

export function SectionRail({
  active,
  onChange,
  done,
}: {
  active: ScaTabId;
  onChange: (id: ScaTabId) => void;
  done?: Partial<Record<ScaTabId, number>>;
}) {
  const { width } = useScaLayout();
  const started = SCA_TAB_IDS.filter((id) => (done?.[id] ?? 0) > 0).length;
  const percent = Math.round((started / SCA_TAB_IDS.length) * 100);

  return (
    <View style={[styles.rail, { width: width >= 768 ? 256 : 192 }]}>
      {SCA_TAB_IDS.map((id) => {
        const Icon = TAB_ICONS[id];
        const on = id === active;
        const count = done?.[id] ?? 0;
        return (
          <Pressable key={id} onPress={() => onChange(id)} style={[styles.item, on && styles.itemOn]}>
            <View style={[styles.icon, on && styles.iconOn]}>
              <Icon size={18} color={on ? color.white : color.slate600} />
            </View>
            <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
              {tabLabel(id)}
            </Text>
            {count > 0 ? (
              <View style={[styles.badge, on && styles.badgeOn]}>
                {count >= 1 ? <Check size={10} color={on ? color.white : color.emerald} /> : null}
                <Text style={[styles.badgeText, on && styles.badgeTextOn]}>{count}</Text>
              </View>
            ) : (
              <View style={[styles.dot, on && styles.dotOn]} />
            )}
          </Pressable>
        );
      })}
      <View style={styles.meter}>
        <View style={styles.meterRow}>
          <Text style={styles.meterLabel}>{t.completeness}</Text>
          <Text style={styles.meterPct}>{percent}%</Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${percent}%` }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    flex: 1,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: "rgba(226,232,240,0.8)",
    backgroundColor: "rgba(255,255,255,0.92)",
    padding: 12,
    gap: 4,
  },
  item: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  itemOn: { backgroundColor: "#1e4a78" },
  icon: { width: 32, height: 32, borderRadius: 8, backgroundColor: color.slate100, alignItems: "center", justifyContent: "center" },
  iconOn: { backgroundColor: "rgba(255,255,255,0.2)" },
  label: { flex: 1, fontSize: 14, color: color.slate600 },
  labelOn: { fontWeight: "700", color: color.white },
  badge: { flexDirection: "row", alignItems: "center", gap: 2, borderRadius: 999, backgroundColor: color.blue50, paddingHorizontal: 8, paddingVertical: 2 },
  badgeOn: { backgroundColor: "rgba(255,255,255,0.2)" },
  badgeText: { fontSize: 11, fontWeight: "700", color: "#1e40af" },
  badgeTextOn: { color: color.white },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: color.slate200 },
  dotOn: { backgroundColor: "rgba(255,255,255,0.5)" },
  meter: { marginTop: "auto", borderRadius: 16, backgroundColor: "#0f172a", padding: 16 },
  meterRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  meterLabel: { fontSize: 14, color: "#cbd5e1" },
  meterPct: { fontSize: 22, fontWeight: "800", color: color.white, fontVariant: ["tabular-nums"] },
  track: { marginTop: 12, height: 8, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.15)", overflow: "hidden" },
  fill: { height: 8, borderRadius: 999, backgroundColor: "#60a5fa" },
});
