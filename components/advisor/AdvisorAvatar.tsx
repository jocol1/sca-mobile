import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { ADVISOR_IMAGES } from "../../lib/advisorImages";
import type { ScaAdvisor } from "../../lib/sca/core/advisors";

const SIZE = { sm: 36, md: 44, lg: 72, xl: 112 } as const;

export function AdvisorAvatar({
  advisor,
  size = "md",
  round = false,
  style,
}: {
  advisor: ScaAdvisor;
  size?: keyof typeof SIZE;
  round?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const dim = SIZE[size];
  const radius = round ? dim / 2 : size === "lg" || size === "xl" ? 16 : 10;

  return (
    <View
      style={[
        styles.ring,
        {
          width: dim,
          height: dim,
          borderRadius: radius,
          backgroundColor: advisor.tone,
        },
        style,
      ]}
    >
      <Image
        source={ADVISOR_IMAGES[advisor.id]}
        style={{ width: dim, height: dim, borderRadius: radius }}
        accessibilityLabel={advisor.name}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#C8A96E",
    overflow: "hidden",
  },
});
