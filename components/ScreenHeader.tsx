import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronLeft } from "lucide-react-native";
import { useScaLayout } from "../lib/layout";
import { color } from "../lib/theme";
import { t } from "../lib/strings";

export function ScreenHeader({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack: () => void;
  right?: ReactNode;
}) {
  const { tablet } = useScaLayout();
  return (
    <View style={[styles.bar, tablet && styles.barWide]}>
      <Pressable onPress={onBack} accessibilityLabel={t.backToList} style={[styles.back, tablet && styles.backWide]} hitSlop={8}>
        <ChevronLeft size={tablet ? 24 : 22} color={color.slate600} strokeWidth={2.2} />
        {tablet ? <Text style={styles.backText}>{t.backToList}</Text> : null}
      </Pressable>
      <Text style={[styles.title, tablet && styles.titleWide]} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    zIndex: 20,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
    backgroundColor: color.white,
  },
  barWide: { height: 52, paddingHorizontal: 12 },
  back: { width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  backWide: { width: "auto", minWidth: 36, flexDirection: "row", gap: 2, paddingRight: 8 },
  backText: { fontSize: 15, fontWeight: "600", color: color.slate600 },
  title: { flex: 1, fontSize: 15, fontWeight: "600", color: color.text, letterSpacing: -0.2 },
  titleWide: { fontSize: 16 },
  right: { minWidth: 36, flexDirection: "row", alignItems: "center", justifyContent: "flex-end" },
});
