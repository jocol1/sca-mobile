import AsyncStorage from "@react-native-async-storage/async-storage";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMdUp } from "@/hooks/sca/useMdUp";
import { SCA_TAB_ICONS, scaTabEdgeToEdge, scaTabFillsPane } from "@/lib/sca/chrome";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaTabId } from "@/lib/sca/types";
import { ScaScreenHeader } from "./ScaScreenHeader";
import { ScaSwipeTabs, type ScaSwipeTab } from "./ScaSwipeTabs";

const NAV_HIDDEN_KEY = "sca-nav-hidden";

type ScaDossierShellProps = {
  tabs: ScaSwipeTab[];
  tab: ScaTabId;
  onTab: (id: ScaTabId) => void;
  /** 0–100, "Mức hoàn thiện" under the side list. */
  percent: number;
  title: string;
  subtitle?: string;
  onBack: () => void;
  actions?: ReactNode;
  /** Portrait chips in the top bar on tabs other than the profile board. */
  banner?: ReactNode;
  /** Content of the active section. */
  children: ReactNode;
};

/** One frame for a person: header, section nav, content. */
export function ScaDossierShell({ tabs, tab, onTab, percent, title, subtitle, onBack, actions, banner, children }: ScaDossierShellProps) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const mdUp = useMdUp();
  const insets = useSafeAreaInsets();
  // From 540 the sections are a side list; below it, the "Mục n/m" swiper.
  const roomy = width >= 540;
  // The list can be folded away so the work area uses the whole width; it stays folded on this device.
  const [navHidden, setNavHidden] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(NAV_HIDDEN_KEY).then(
      (value) => setNavHidden(value === "1"),
      () => undefined,
    );
  }, []);
  function setNav(hidden: boolean) {
    setNavHidden(hidden);
    AsyncStorage.setItem(NAV_HIDDEN_KEY, hidden ? "1" : "0").catch(() => undefined);
  }

  const pad = { paddingBottom: insets.bottom + 16 };
  const content = scaTabFillsPane(tab) ? (
    <View style={[styles.fill, !scaTabEdgeToEdge(tab) && [styles.pane, mdUp && styles.paneWide, pad]]}>{children}</View>
  ) : (
    <ScrollView key={tab} style={styles.fill} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.pane, mdUp && styles.paneWide, styles.column, pad]}>
      {children}
    </ScrollView>
  );

  return (
    <View style={styles.fill}>
      <ScaScreenHeader onBack={onBack} title={title} subtitle={subtitle} identity={banner} identityInBar={tab !== "profile"}>
        {actions}
      </ScaScreenHeader>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        {roomy ? (
          <View style={styles.split}>
            {navHidden ? (
              <View style={styles.strip}>
                <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "navShow")} onPress={() => setNav(false)} hitSlop={6} style={styles.fold}>
                  <PanelLeftOpen size={18} color={tw.slate500} />
                </Pressable>
              </View>
            ) : (
              <View style={[styles.nav, { width: width >= 1024 ? 288 : mdUp ? 256 : 192 }, mdUp && styles.navWide]}>
                <View style={styles.foldRow}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "navHide")} onPress={() => setNav(true)} hitSlop={8} style={styles.fold}>
                    <PanelLeftClose size={16} color={tw.slate400} />
                  </Pressable>
                </View>
                <ScrollView accessibilityRole="tablist" accessibilityLabel={t("sca", "sections")} contentContainerStyle={styles.items}>
                  {tabs.map((row) => {
                    const Icon = SCA_TAB_ICONS[row.id];
                    const active = tab === row.id;
                    const done = row.done ?? 0;
                    return (
                      <Pressable key={row.id} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => onTab(row.id)} style={[styles.item, active && styles.itemOn]}>
                        <View style={[styles.itemIcon, active && styles.itemIconOn]}>
                          <Icon size={18} color={active ? tw.white : tw.slate500} />
                        </View>
                        <Text numberOfLines={1} style={[styles.itemText, active && styles.itemTextOn]}>
                          {t("sca", `tab_${row.id}`)}
                        </Text>
                        {done > 0 ? (
                          <Text style={[styles.badge, active && styles.badgeOn]}>{done}</Text>
                        ) : (
                          <View style={[styles.dot, active && styles.dotOn]} />
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
                {mdUp ? (
                  <View accessible accessibilityLabel={`${t("sca", "completeness")} ${percent}%`} style={[styles.complete, { marginBottom: insets.bottom }]}>
                    <View style={styles.completeRow}>
                      <Text numberOfLines={1} style={styles.completeLabel}>
                        {t("sca", "completeness")}
                      </Text>
                      <Text style={styles.completeValue}>{percent}%</Text>
                    </View>
                    <View style={styles.bar}>
                      <View style={[styles.barFill, { width: `${percent}%` }]} />
                    </View>
                  </View>
                ) : null}
              </View>
            )}
            <View style={styles.fill}>{content}</View>
          </View>
        ) : (
          <ScaSwipeTabs tabs={tabs} active={tab} onChange={onTab}>
            {content}
          </ScaSwipeTabs>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0, minWidth: 0 },
  split: { flex: 1, flexDirection: "row", minHeight: 0 },
  pane: { gap: 10, padding: 8 },
  paneWide: { paddingHorizontal: 20, paddingTop: 16 },
  column: { width: "100%", maxWidth: 1152, alignSelf: "center" },
  strip: { width: 40, alignItems: "center", paddingTop: 8, borderRightWidth: 1, borderRightColor: tw.slate200, backgroundColor: tw.white },
  nav: { borderRightWidth: 1, borderRightColor: tw.slate200, backgroundColor: tw.white, padding: 8 },
  navWide: { padding: 12 },
  foldRow: { alignItems: "flex-end" },
  fold: { height: 32, width: 32, alignItems: "center", justifyContent: "center", borderRadius: radius.lg },
  items: { gap: 4 },
  item: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radius.xl, paddingHorizontal: 8 },
  itemOn: { backgroundColor: tw.blue700 },
  itemIcon: { height: 34, width: 34, alignItems: "center", justifyContent: "center", borderRadius: radius.lg, backgroundColor: tw.slate100 },
  itemIconOn: { backgroundColor: "rgba(255,255,255,0.2)" },
  itemText: { flex: 1, minWidth: 0, fontFamily: font.regular, fontSize: 14, color: tw.slate600 },
  itemTextOn: { fontFamily: font.semibold, color: tw.white },
  badge: { overflow: "hidden", borderRadius: radius.full, backgroundColor: tw.blue100, paddingHorizontal: 8, paddingVertical: 2, fontFamily: font.semibold, fontSize: 12, color: tw.blue800 },
  badgeOn: { backgroundColor: "rgba(255,255,255,0.2)", color: tw.white },
  dot: { height: 6, width: 6, borderRadius: radius.full, backgroundColor: tw.slate200 },
  dotOn: { backgroundColor: "rgba(255,255,255,0.5)" },
  complete: { marginTop: 8, borderRadius: radius.x2, backgroundColor: tw.slate900, padding: 16 },
  completeRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  completeLabel: { flexShrink: 1, fontFamily: font.regular, fontSize: 15, color: tw.slate300 },
  completeValue: { fontFamily: font.bold, fontSize: 22, color: tw.white },
  bar: { marginTop: 12, height: 8, borderRadius: radius.full, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.15)" },
  barFill: { height: 8, borderRadius: radius.full, backgroundColor: "#60a5fa" },
});
