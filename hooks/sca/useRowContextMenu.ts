import { useCallback, useState } from "react";

const HOLD_MS = 450;

/**
 * Long press on a row opens its menu (the web's right-click / touch hold). A long press does not also fire
 * `onPress`, and a scroll cancels it, so the web's click suppression and move threshold are built in.
 */
export function useRowContextMenu<T>() {
  const [menu, setMenu] = useState<{ item: T } | null>(null);
  const handlersFor = useCallback((item: T) => ({ onLongPress: () => setMenu({ item }), delayLongPress: HOLD_MS }), []);
  return { menu, close: () => setMenu(null), handlersFor };
}
