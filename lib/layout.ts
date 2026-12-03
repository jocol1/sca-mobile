import { useWindowDimensions } from "react-native";

/** Same as web `min-[540px]`: section list instead of "Mục 1/8". */
export const TABLET_MIN = 540;
/** iPad: people list stays on the left. */
export const IPAD_MIN = 768;

export function useScaLayout() {
  const { width, height } = useWindowDimensions();
  return {
    width,
    height,
    tablet: width >= TABLET_MIN,
    ipad: width >= IPAD_MIN,
  };
}
