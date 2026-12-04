import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react-native";
import { useMemo, useState, type ReactNode } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { SCA_TAB_ICONS } from "@/lib/sca/chrome";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaTabId } from "@/lib/sca/types";
import { ScaSheet } from "./ScaSheet";

export type ScaSwipeTab = { id: ScaTabId; done?: number };

type ScaSwipeTabsProps = {
  tabs: ScaSwipeTab[];
  active: ScaTabId;
  onChange: (id: ScaTabId) => void;
  children: ReactNode;
};

/** The phone section nav: "Mục n/m" picker, previous / next, and a sideways swipe over the content. */
export function ScaSwipeTabs({ tabs, active, onChange, children }: ScaSwipeTabsProps) {
  const { t } = useTranslation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const index = Math.max(0, tabs.findIndex((tab) => tab.id === active));
  const previous = tabs[index - 1]?.id;
  const next = tabs[index + 1]?.id;
  const Icon = SCA_TAB_ICONS[active];

  // Claims only a clearly sideways drag, and only if nothing under the finger (a slider) already holds it.
  const swipe = useMemo(
    () =>
      PanResponder.create({
        // The relationship map is dragged sideways itself (`data-sca-no-swipe` on the web).
        onMoveShouldSetPanResponder: (_, gesture) => active !== "relations" && Math.abs(gesture.dx) > 24 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 2,
        onPanResponderRelease: (_, gesture) => {
          if (Math.abs(gesture.dx) <= 80) return;
          const target = gesture.dx < 0 ? next : previous;
          if (target) onChange(target);
        },
      }),
    [active, next, previous, onChange],
  );

  const arrow = (Arrow: typeof ChevronLeft, label: string, target: ScaTabId | undefined) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !target }} disabled={!target} onPress={() => target && onChange(target)} style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}>
      <Arrow size={20} color={target ? tw.slate600 : tw.slate200} />
    </Pressable>
  );

  return (
    <View style={styles.root}>
      <View style={styles.nav}>
        <Pressable accessibilityRole="button" onPress={() => setPickerOpen(true)} style={styles.current}>
          <View style={styles.currentIcon}>
            <Icon size={18} color={tw.blue700} />
          </View>
          <View style={styles.currentText}>
            <Text style={styles.count}>
              {t("sca", "section")} {index + 1}/{tabs.length}
            </Text>
            <Text style={styles.name}>{t("sca", `tab_${active}`)}</Text>
          </View>
          <ChevronDown size={16} color={tw.slate400} />
        </Pressable>
        <View style={styles.arrows}>
          {arrow(ChevronLeft, t("sca", "previousSection"), previous)}
          {arrow(ChevronRight, t("sca", "nextSection"), next)}
        </View>
      </View>
      <View key={active} style={styles.root} {...swipe.panHandlers}>
        {children}
      </View>
      <ScaSheet open={pickerOpen} onClose={() => setPickerOpen(false)} closeOnOutside title={t("sca", "sections")} description={t("sca", "sectionsHint")}>
        <View style={styles.grid}>
          {tabs.map((tab, position) => {
            const TabIcon = SCA_TAB_ICONS[tab.id];
            const selected = tab.id === active;
            const ink = selected ? tw.blue800 : tw.slate700;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  onChange(tab.id);
                  setPickerOpen(false);
                }}
                style={[styles.card, selected && styles.cardOn]}
              >
                <View style={styles.cardTop}>
                  <TabIcon size={18} color={ink} />
                  <Text style={[styles.cardNumber, { color: ink }]}>{String(position + 1).padStart(2, "0")}</Text>
                  {(tab.done ?? 0) > 0 ? <Check size={14} color={tw.emerald600} accessibilityLabel={t("sca", "sectionStarted")} style={styles.cardCheck} /> : null}
                </View>
                <Text style={[styles.cardName, { color: ink }]}>{t("sca", `tab_${tab.id}`)}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScaSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  nav: { flexDirection: "row", alignItems: "center", gap: 4, borderBottomWidth: 1, borderBottomColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 12, paddingVertical: 8 },
  current: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 8, borderRadius: radius.xl },
  currentIcon: { height: 36, width: 36, alignItems: "center", justifyContent: "center", borderRadius: radius.xl, backgroundColor: tw.blue50 },
  currentText: { flex: 1, minWidth: 0 },
  count: { fontFamily: font.medium, fontSize: 10, letterSpacing: 0.6, textTransform: "uppercase", color: tw.slate400 },
  name: { fontFamily: font.semibold, fontSize: 13, lineHeight: 18, color: tw.slate900 },
  arrows: { flexDirection: "row", gap: 2, borderLeftWidth: 1, borderLeftColor: tw.slate100, paddingLeft: 4 },
  arrow: { height: 44, width: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.xl },
  pressed: { backgroundColor: tw.slate100 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { flexGrow: 1, flexBasis: "45%", minHeight: 88, gap: 8, borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, padding: 12 },
  cardOn: { borderColor: tw.blue200, backgroundColor: tw.blue50 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardNumber: { fontFamily: font.regular, fontSize: 10, opacity: 0.5 },
  cardCheck: { marginLeft: "auto" },
  cardName: { fontFamily: font.semibold, fontSize: 13, lineHeight: 20 },
});
