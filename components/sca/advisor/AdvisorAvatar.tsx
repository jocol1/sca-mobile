import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import type { ScaAdvisor, ScaAdvisorId } from "@/lib/sca/core/advisors";
import { parchment } from "@/lib/sca/theme";

const PORTRAITS: Record<ScaAdvisorId, ImageSourcePropType> = {
  gia_hu: require("../../../assets/advisors/gia_hu.jpg"),
  gia_cat_luong: require("../../../assets/advisors/gia_cat_luong.jpg"),
  tu_ma_y: require("../../../assets/advisors/tu_ma_y.jpg"),
  tuan_uc: require("../../../assets/advisors/tuan_uc.jpg"),
  quach_gia: require("../../../assets/advisors/quach_gia.jpg"),
  truong_luong: require("../../../assets/advisors/truong_luong.jpg"),
  han_tin: require("../../../assets/advisors/han_tin.jpg"),
  tao_thao: require("../../../assets/advisors/tao_thao.jpg"),
  luu_bi: require("../../../assets/advisors/luu_bi.jpg"),
  ton_quyen: require("../../../assets/advisors/ton_quyen.jpg"),
  ly_the_dan: require("../../../assets/advisors/ly_the_dan.jpg"),
  chu_nguyen_chuong: require("../../../assets/advisors/chu_nguyen_chuong.jpg"),
};

const SIZE = { sm: 36, md: 40, lg: 64 } as const;

/** The advisor's portrait, ringed in gold. */
export function AdvisorAvatar({ advisor, size = "md", round = false }: { advisor: ScaAdvisor; size?: keyof typeof SIZE; round?: boolean }) {
  const side = SIZE[size];
  const corner = round ? side / 2 : 12;
  return (
    <View style={[styles.ring, { borderRadius: corner + 2 }]}>
      <Image accessibilityIgnoresInvertColors accessibilityLabel={advisor.name} source={PORTRAITS[advisor.id]} resizeMode="cover" style={{ height: side, width: side, borderRadius: corner, backgroundColor: advisor.tone }} />
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: 2, borderColor: parchment.gold, backgroundColor: parchment.panel },
});
