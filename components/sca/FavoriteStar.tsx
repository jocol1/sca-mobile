import { Star } from "lucide-react-native";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { tw } from "@/lib/sca/theme";

/** Star toggle for one person; does not open the row it sits in. */
export function FavoriteStar({ on, onToggle, size = 44, icon = 20, style }: { on: boolean; onToggle: () => void; size?: number; icon?: number; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={t("sca", on ? "favoriteRemove" : "favoriteAdd")}
      onPress={onToggle}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={({ pressed }) => [
        { height: size, width: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" },
        pressed && { backgroundColor: tw.slate200 },
        style,
      ]}
    >
      <Star size={icon} color={on ? tw.amber500 : tw.slate300} fill={on ? tw.amber500 : "none"} strokeWidth={2} />
    </Pressable>
  );
}
