import { ChevronLeft } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMdUp } from "@/hooks/sca/useMdUp";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";

type ScaScreenHeaderProps = {
  title: string;
  subtitle?: string;
  onBack: () => void;
  backLabel?: string;
  /** Portrait chips: under the name on a phone, beside it from 768. */
  identity?: ReactNode;
  /** False where the page already shows the chips (the profile hero). */
  identityInBar?: boolean;
  /** Action buttons on the right. */
  children?: ReactNode;
};

export function ScaScreenHeader({ title, subtitle, onBack, backLabel, identity, identityInBar = true, children }: ScaScreenHeaderProps) {
  const { t } = useTranslation();
  const mdUp = useMdUp();
  const insets = useSafeAreaInsets();
  const label = backLabel ?? t("sca", "backToList");
  return (
    <View style={[styles.header, { paddingTop: insets.top }]}>
      <View style={[styles.bar, mdUp && styles.barWide]}>
        <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onBack} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
          <ChevronLeft size={mdUp ? 24 : 20} color={tw.slate600} strokeWidth={2.2} />
          {mdUp ? <Text style={styles.backText}>{label}</Text> : null}
        </Pressable>
        <View style={[styles.titles, mdUp && identity && identityInBar ? styles.titlesFixed : null]}>
          <Text accessibilityRole="header" numberOfLines={mdUp ? 2 : 1} style={styles.title}>
            {title}
          </Text>
          {mdUp && subtitle ? (
            <Text numberOfLines={1} style={styles.subtitle}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {mdUp && identity && identityInBar ? <View style={styles.identityWide}>{identity}</View> : null}
        {children ? <View style={styles.actions}>{children}</View> : null}
      </View>
      {!mdUp && identity ? <View style={styles.identity}>{identity}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { borderBottomWidth: 1, borderBottomColor: tw.slate100, backgroundColor: tw.white },
  bar: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 6 },
  barWide: { minHeight: 64, gap: 8, paddingHorizontal: 16 },
  back: { minHeight: 40, minWidth: 36, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: radius.xl, paddingHorizontal: 4 },
  backText: { fontFamily: font.semibold, fontSize: 14, color: tw.slate600 },
  pressed: { backgroundColor: tw.slate100 },
  titles: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: tw.slate900 },
  subtitle: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: tw.slate500 },
  titlesFixed: { flexGrow: 0, flexShrink: 0, flexBasis: "auto", maxWidth: "35%" },
  identityWide: { flex: 1, minWidth: 0, overflow: "hidden" },
  identity: { paddingHorizontal: 12 },
  actions: { flexDirection: "row", alignItems: "center", gap: 4 },
});
