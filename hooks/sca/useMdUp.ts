import { useWindowDimensions } from "react-native";

/** Viewport is `md` (768) and up — the web's two-column breakpoint. */
export function useMdUp(): boolean {
  return useWindowDimensions().width >= 768;
}
