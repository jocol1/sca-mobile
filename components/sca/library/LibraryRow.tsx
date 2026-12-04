import { Star } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatLibraryDate, formatLibrarySize, hostOf, type ScaLibraryItem } from "@/lib/sca/core/library";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { CheckBox } from "../CheckBox";
import { KIND_TONE } from "./kinds";

/** One line of the document table. A wide list gets its own columns for kind, source and date. */
export function LibraryRow({
  item,
  active,
  checked,
  columns,
  onCheck,
  onSelect,
  onPin,
}: {
  item: ScaLibraryItem;
  active: boolean;
  checked: boolean;
  columns: boolean;
  onCheck: () => void;
  onSelect: () => void;
  onPin: () => void;
}) {
  const { t } = useTranslation();
  const source = item.sourceName || hostOf(item.url) || formatLibrarySize(item.sizeBytes);
  const kind = t("sca", `libraryKind_${item.kind}`);
  const tone = KIND_TONE[item.kind];
  return (
    <View style={[styles.row, active && styles.active]}>
      <CheckBox checked={checked} label={item.title} onPress={onCheck} />
      <Pressable accessibilityRole="button" accessibilityLabel={t("sca", item.pinned ? "libraryUnpin" : "libraryPin")} onPress={onPin} style={styles.pin}>
        <Star size={16} color={item.pinned ? tw.amber500 : tw.slate400} fill={item.pinned ? tw.amber500 : "none"} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onSelect} style={styles.open}>
        <View style={styles.main}>
          <Text numberOfLines={2} style={styles.title}>
            {item.title}
          </Text>
          {item.fileName ? (
            <Text numberOfLines={1} style={styles.meta}>
              {item.fileName}
            </Text>
          ) : null}
          {columns ? null : (
            <Text numberOfLines={1} style={styles.meta}>
              {kind}
              {source ? ` · ${source}` : ""}
              {` · ${formatLibraryDate(item.createdAt)}`}
            </Text>
          )}
        </View>
        {columns ? (
          <>
            <View style={styles.kindCell}>
              <Text style={[styles.kind, { backgroundColor: tone.background, color: tone.ink }]}>{kind}</Text>
            </View>
            <Text numberOfLines={1} style={styles.sourceCell}>
              {source}
            </Text>
            <Text style={styles.dateCell}>{formatLibraryDate(item.capturedAt)}</Text>
          </>
        ) : null}
        <Text style={styles.dateCell}>{formatLibraryDate(item.createdAt)}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: tw.slate100 },
  active: { backgroundColor: tw.blue50 },
  pin: { height: 44, width: 36, alignItems: "center", justifyContent: "center" },
  open: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingLeft: 4 },
  main: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: tw.slate900 },
  meta: { marginTop: 2, fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  kindCell: { width: 96 },
  kind: { alignSelf: "flex-start", overflow: "hidden", borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 2, fontFamily: font.semibold, fontSize: 11 },
  sourceCell: { width: 130, fontFamily: font.regular, fontSize: 13, color: tw.slate500 },
  dateCell: { width: 78, fontFamily: font.regular, fontSize: 12, color: tw.slate500, fontVariant: ["tabular-nums"] },
});
