import { useCallback, useState } from "react";
import type { LayoutChangeEvent } from "react-native";

/**
 * Width of the View `onLayout` is put on. 0 until it is measured, so the first paint is the narrow layout.
 * Split layouts follow the room the tab really has, not the screen width.
 */
export function useContainerWidth(): [(event: LayoutChangeEvent) => void, number] {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((event: LayoutChangeEvent) => setWidth(Math.round(event.nativeEvent.layout.width)), []);
  return [onLayout, width];
}
