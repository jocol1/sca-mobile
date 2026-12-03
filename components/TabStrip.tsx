import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react-native";
import { TAB_ICONS } from "../lib/chrome";
import { SCA_TAB_IDS, type ScaTabId } from "../lib/types";
import { t, tabLabel } from "../lib/strings";
import { color } from "../lib/theme";

export function TabStrip({
  active,
  onChange,
  done,
}: {
  active: ScaTabId;
  onChange: (id: ScaTabId) => void;
  done?: Partial<Record<ScaTabId, number>>;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const index = Math.max(0, SCA_TAB_IDS.indexOf(active));
  const Icon = TAB_ICONS[active];

  function move(offset: number) {
    const next = SCA_TAB_IDS[index + offset];
    if (next) onChange(next);
  }

  return (
    <View style={styles.row}>
      <Pressable onPress={() => setOpen(true)} style={styles.main} accessibilityRole="button">
        <View style={styles.iconWrap}>
          <Icon size={18} color={color.leafText} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.kicker}>
            {t.section} {index + 1}/{SCA_TAB_IDS.length}
          </Text>
          <Text style={styles.name} numberOfLines={2}>
            {tabLabel(active)}
          </Text>
        </View>
        <ChevronDown size={18} color={color.muted} />
      </Pressable>
      <View style={styles.chevs}>
        <Pressable onPress={() => move(-1)} style={styles.chev} disabled={index === 0}>
          <ChevronLeft size={20} color={index === 0 ? color.slate200 : color.slate600} />
        </Pressable>
        <Pressable onPress={() => move(1)} style={styles.chev} disabled={index === SCA_TAB_IDS.length - 1}>
          <ChevronRight size={20} color={index === SCA_TAB_IDS.length - 1 ? color.slate200 : color.slate600} />
        </Pressable>
      </View>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityLabel={t.close} />
          <View style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom + 12) }]}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>{t.sections}</Text>
                <Text style={styles.sheetHint}>{t.sectionsHint}</Text>
              </View>
              <Pressable onPress={() => setOpen(false)} style={styles.close} accessibilityLabel={t.close}>
                <X size={20} color={color.slate700} />
              </Pressable>
            </View>
            <View style={styles.grid}>
              {SCA_TAB_IDS.map((id, i) => {
                const TabIcon = TAB_ICONS[id];
                const on = id === active;
                const filled = (done?.[id] ?? 0) > 0;
                return (
                  <Pressable
                    key={id}
                    onPress={() => {
                      onChange(id);
                      setOpen(false);
                    }}
                    style={[styles.tile, on && styles.tileOn]}
                  >
                    <View style={styles.tileTop}>
                      <TabIcon size={18} color={on ? color.leafText : color.slate600} />
                      <Text style={styles.num}>{String(i + 1).padStart(2, "0")}</Text>
                      {filled ? <Check size={14} color={color.leaf} style={{ marginLeft: "auto" }} /> : null}
                    </View>
                    <Text style={[styles.tileName, on && styles.tileNameOn]} numberOfLines={3}>
                      {tabLabel(id)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(226,232,240,0.7)",
    backgroundColor: color.white,
  },
  main: {
    flex: 1,
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: color.leafSofter,
    alignItems: "center",
    justifyContent: "center",
  },
  kicker: { fontSize: 11, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase", color: color.faint },
  name: { fontSize: 15, fontWeight: "700", lineHeight: 20, color: color.text },
  chevs: { flexDirection: "row", borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: color.line, paddingLeft: 4, marginLeft: 4 },
  chev: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  backdrop: { flex: 1, backgroundColor: "rgba(2,6,23,0.4)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: color.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 8,
    maxHeight: "88%",
  },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 999, backgroundColor: color.slate200, marginBottom: 8 },
  sheetHeader: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 12 },
  sheetTitle: { fontSize: 18, fontWeight: "700", color: color.text },
  sheetHint: { fontSize: 14, color: color.muted, marginTop: 4, lineHeight: 20 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: color.slate100,
    alignItems: "center",
    justifyContent: "center",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: {
    width: "47%",
    minHeight: 108,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    padding: 14,
    gap: 10,
  },
  tileOn: { borderColor: color.leafBorderStrong, backgroundColor: color.leafSofter },
  tileTop: { flexDirection: "row", alignItems: "center", gap: 8, width: "100%" },
  num: { fontSize: 11, color: color.faint, fontVariant: ["tabular-nums"] },
  tileName: { fontSize: 14, fontWeight: "700", lineHeight: 20, color: color.slate700 },
  tileNameOn: { color: color.leafText },
});
