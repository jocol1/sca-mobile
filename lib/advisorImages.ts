import type { ImageSourcePropType } from "react-native";
import type { ScaAdvisorId } from "./sca/core/advisors";

/** Ảnh chân dung Quân sư (copy từ CRM /images/sca/advisors). */
export const ADVISOR_IMAGES: Record<ScaAdvisorId, ImageSourcePropType> = {
  gia_hu: require("../assets/advisors/gia_hu.jpg"),
  quach_gia: require("../assets/advisors/quach_gia.jpg"),
  truong_luong: require("../assets/advisors/truong_luong.jpg"),
  gia_cat_luong: require("../assets/advisors/gia_cat_luong.jpg"),
  tuan_uc: require("../assets/advisors/tuan_uc.jpg"),
  tu_ma_y: require("../assets/advisors/tu_ma_y.jpg"),
  tao_thao: require("../assets/advisors/tao_thao.jpg"),
  luu_bi: require("../assets/advisors/luu_bi.jpg"),
  ton_quyen: require("../assets/advisors/ton_quyen.jpg"),
  ly_the_dan: require("../assets/advisors/ly_the_dan.jpg"),
  chu_nguyen_chuong: require("../assets/advisors/chu_nguyen_chuong.jpg"),
  han_tin: require("../assets/advisors/han_tin.jpg"),
};
