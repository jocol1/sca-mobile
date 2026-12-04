import { MessageCircle, Phone, type LucideIcon } from "lucide-react-native";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useMdUp } from "@/hooks/sca/useMdUp";
import { initialsOf, zaloHref } from "@/lib/sca/core/person";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { FavoriteStar } from "./FavoriteStar";

type MotiveHeaderCardProps = {
  headline: string;
  subtitle: string;
  phone: string;
  /** Comma-separated industries; shown as chips. */
  sector: string;
  favorite: boolean;
  onToggleFavorite: () => void;
};

/** Who this is, on top of the motives tab. Phone skips the name — the screen header already has it. */
export function MotiveHeaderCard({ headline, subtitle, phone, sector, favorite, onToggleFavorite }: MotiveHeaderCardProps) {
  const { t } = useTranslation();
  const mdUp = useMdUp();
  const chips = sector
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 4);
  const tel = phone.replace(/[^\d+]/g, "");
  const zalo = zaloHref(phone);
  if (!mdUp && !tel && !zalo) return null;

  const action = (Icon: LucideIcon, label: string, url: string) => (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={() => void Linking.openURL(url)} style={styles.action}>
      <Icon size={16} color={tw.slate600} />
    </Pressable>
  );

  return (
    <View style={[styles.card, mdUp ? styles.wide : styles.narrow]}>
      {mdUp ? (
        <View style={styles.who}>
          <View style={styles.avatar}>
            <Text style={styles.initials}>{initialsOf(headline)}</Text>
          </View>
          <View style={styles.text}>
            <View style={styles.nameRow}>
              <Text accessibilityRole="header" style={styles.name}>
                {headline}
              </Text>
              <FavoriteStar on={favorite} onToggle={onToggleFavorite} size={36} />
            </View>
            {subtitle ? (
              <Text numberOfLines={1} style={styles.subtitle}>
                {subtitle}
              </Text>
            ) : null}
            {chips.length ? (
              <View style={styles.chips}>
                {chips.map((chip) => (
                  <Text key={chip} style={styles.chip}>
                    {chip}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      {tel || zalo ? (
        <View style={styles.actions}>
          {tel ? action(Phone, t("sca", "callPhone"), `tel:${tel}`) : null}
          {zalo ? action(MessageCircle, t("sca", "openZalo"), zalo) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.x3, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  wide: { justifyContent: "space-between", padding: 16 },
  narrow: { justifyContent: "flex-end", padding: 12 },
  who: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { height: 56, width: 56, alignItems: "center", justifyContent: "center", borderRadius: radius.full, backgroundColor: tw.blue50 },
  initials: { fontFamily: font.bold, fontSize: 18, color: tw.blue700 },
  text: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  name: { flexShrink: 1, fontFamily: font.bold, fontSize: 18, lineHeight: 24, color: tw.slate900 },
  subtitle: { fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  chip: { overflow: "hidden", borderRadius: radius.full, backgroundColor: tw.blue50, paddingHorizontal: 10, paddingVertical: 2, fontFamily: font.medium, fontSize: 11, color: tw.blue700 },
  actions: { flexDirection: "row", gap: 8 },
  action: { height: 44, width: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
});
