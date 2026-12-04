import { ChevronRight, Crosshair, Maximize2, Minimize2, Minus, Plus, type LucideIcon } from "lucide-react-native";
import { useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import Svg, { Circle, Line } from "react-native-svg";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { SCA_FIELD_ICONS } from "@/lib/sca/chrome";
import { initialsOf } from "@/lib/sca/core/person";
import { powerGroupCount } from "@/lib/sca/core/powerGroupPreview";
import { powerMapLayout, uniquePowerNameCount, type PowerSlotKey } from "@/lib/sca/core/powerMap";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { SLOT_FILL } from "./shared";

const NODES = powerMapLayout();
const K_MIN = 0.35;
const K_MAX = 2.5;
const DRAG_PX = 4;
/** From this width the group list sits beside the ring instead of over it. */
const SIDE_MIN = 760;

export type PowerView = { k: number; x: number; y: number };
export const POWER_VIEW_HOME: PowerView = { k: 1, x: 0, y: 0 };

const clampK = (k: number) => Math.min(K_MAX, Math.max(K_MIN, k));
/** Keep at least a third of the map on screen, so it can never be dragged out of reach. */
const clampPan = (value: number, k: number, size: number) => Math.min(size * 0.7, Math.max(size * 0.3 - size * k, value));

/** Zoom about a point (cx, cy in canvas px), keeping that point still. */
function zoomAbout(view: PowerView, nextK: number, cx: number, cy: number, size: number): PowerView {
  const k = clampK(nextK);
  const ratio = k / view.k;
  return { k, x: clampPan(cx - (cx - view.x) * ratio, k, size), y: clampPan(cy - (cy - view.y) * ratio, k, size) };
}

const now = () => Date.now();

/**
 * The power map as a canvas: pinch / buttons zoom, drag moves it.
 * Circles show the group name and count; a tap opens the list panel.
 */
export function PowerCanvas({
  label,
  subtitle,
  namesFor,
  selected,
  onSelect,
  view,
  onView,
  full,
  onToggleFull,
  panel,
}: {
  label: string;
  subtitle?: string;
  namesFor: (slot: PowerSlotKey) => string[];
  selected: PowerSlotKey | null;
  /** null closes the list. Tapping the open group again closes it too. */
  onSelect: (slot: PowerSlotKey | null) => void;
  view: PowerView;
  onView: Dispatch<SetStateAction<PowerView>>;
  full: boolean;
  onToggleFull: () => void;
  panel: ReactNode;
}) {
  const { t } = useTranslation();
  const [onLayout, width] = useContainerWidth();
  const [box, setBox] = useState({ w: 0, h: 0 });
  // What a drag or pinch started from, and when the map last moved: read between renders, never drawn.
  const origin = useSharedValue(POWER_VIEW_HOME);
  const movedAt = useSharedValue(0);
  const side = width >= SIDE_MIN;
  const size = Math.max(0, Math.min(box.w, box.h));
  const offsetX = (box.w - size) / 2;
  const offsetY = (box.h - size) / 2;

  const gesture = useMemo(() => {
    const begin = () =>
      onView((current) => {
        origin.set(current);
        return current;
      });
    const pan = Gesture.Pan()
      .runOnJS(true)
      .maxPointers(1)
      .minDistance(DRAG_PX)
      .onStart(begin)
      .onUpdate((event) => {
        movedAt.set(now());
        const { k, x, y } = origin.get();
        onView({ k, x: clampPan(x + event.translationX, k, size), y: clampPan(y + event.translationY, k, size) });
      });
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onStart(begin)
      .onUpdate((event) => {
        movedAt.set(now());
        onView(zoomAbout(origin.get(), origin.get().k * event.scale, event.focalX - offsetX, event.focalY - offsetY, size));
      });
    return Gesture.Simultaneous(pan, pinch);
  }, [onView, origin, movedAt, size, offsetX, offsetY]);

  /** A drag that ends over a circle must not also open it. */
  const tapped = (action: () => void) => () => {
    if (now() - movedAt.get() > 120) action();
  };
  const zoomBy = (factor: number) => onView((current) => zoomAbout(current, current.k * factor, size / 2, size / 2, size));

  const counts = NODES.map((node) => ({ slot: node.key, count: powerGroupCount(namesFor(node.key)) }));
  const total = uniquePowerNameCount(NODES.map((node) => namesFor(node.key)));
  const topGroups = counts
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  // Text inside the circles is sized from the map, so it grows and shrinks with them.
  const em = Math.min(22, Math.max(9.5, size / 36));
  const diameter = Math.max(60, size * 0.23);
  const centre = Math.max(80, size * 0.27);

  const control = (Icon: LucideIcon, name: string, onPress: () => void, disabled?: boolean, pressed?: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled, selected: pressed }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed: down }) => [styles.control, down && styles.controlDown, disabled && styles.off]}
    >
      <Icon size={16} color={tw.slate700} />
    </Pressable>
  );

  return (
    <View onLayout={onLayout} style={[styles.wrap, side && styles.wrapSide]}>
      <View style={[styles.viewport, side && styles.viewportSide]} onLayout={(event: LayoutChangeEvent) => setBox({ w: event.nativeEvent.layout.width, h: event.nativeEvent.layout.height })}>
        <GestureDetector gesture={gesture}>
          <View collapsable={false} style={styles.surface}>
            <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={tapped(() => selected && onSelect(null))} />
            <View style={[styles.passThrough, { width: size, height: size }]}>
              <View style={[StyleSheet.absoluteFill, styles.passThrough, { transformOrigin: "left top", transform: [{ translateX: view.x }, { translateY: view.y }, { scale: view.k }] }]}>
                <View style={[StyleSheet.absoluteFill, styles.noTouch]}>
                  <Svg width={size} height={size} viewBox="0 0 100 100">
                    {/* Ring and spokes in each group's own colour. */}
                    <Circle cx="50" cy="50" r="36" fill="none" stroke="#94a3b8" strokeWidth="0.5" strokeDasharray="1.2 1.6" />
                    {NODES.map((node) => (
                      <Line key={node.key} x1="50" y1="50" x2={node.x} y2={node.y} stroke={SLOT_FILL[node.key].ring} strokeOpacity={selected === node.key ? 1 : 0.55} strokeWidth={selected === node.key ? 1 : 0.6} />
                    ))}
                  </Svg>
                </View>
                {size > 0 ? (
                  <View style={[styles.centre, { width: centre, height: centre, borderRadius: centre / 2, left: size / 2 - centre / 2, top: size / 2 - centre / 2, paddingHorizontal: centre * 0.08 }]}>
                    <View style={[styles.centreBadge, { width: em * 2.6, height: em * 2.6, borderRadius: em * 1.3 }]}>
                      <Text style={[styles.centreInitials, { fontSize: em }]}>{initialsOf(label)}</Text>
                    </View>
                    <Text numberOfLines={subtitle ? 2 : 3} style={[styles.centreName, { fontSize: em * 1.1, lineHeight: em * 1.35 }]}>
                      {label}
                    </Text>
                    {subtitle ? (
                      <Text numberOfLines={1} style={[styles.centreSub, { fontSize: em * 0.75 }]}>
                        {subtitle}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
                {size > 0
                  ? NODES.map((node) => {
                      const names = namesFor(node.key);
                      const tone = SLOT_FILL[node.key];
                      const active = selected === node.key;
                      const count = powerGroupCount(names);
                      const Icon = SCA_FIELD_ICONS[node.key];
                      return (
                        <Pressable
                          key={node.key}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: active }}
                          aria-expanded={active}
                          accessibilityLabel={`${t("sca", `powerSlot_${node.key}`)} ${count} ${t("sca", "powerPeople")}`}
                          onPress={tapped(() => onSelect(node.key))}
                          style={[
                            styles.node,
                            {
                              left: (size * node.x) / 100 - diameter / 2,
                              top: (size * node.y) / 100 - diameter / 2,
                              width: diameter,
                              height: diameter,
                              borderRadius: diameter / 2,
                              backgroundColor: tone.fill,
                              borderColor: tone.ring,
                              borderWidth: active ? 3 : 2,
                            },
                          ]}
                        >
                          {Icon ? <Icon size={em * 1.5} color={tone.text} /> : null}
                          <Text numberOfLines={2} style={[styles.nodeName, { color: tone.text, fontSize: em, lineHeight: em * 1.2 }]}>
                            {t("sca", `powerSlot_${node.key}`)}
                          </Text>
                          <View style={styles.nodeCount}>
                            <Text numberOfLines={1} style={[styles.nodeCountText, { color: tone.text, fontSize: em * 0.8 }]}>
                              {count === 0 ? t("sca", "powerEmpty") : `${count} ${t("sca", "powerPeople")}`}
                            </Text>
                            {count > 0 ? <ChevronRight size={em * 0.9} color={tone.text} /> : null}
                          </View>
                        </Pressable>
                      );
                    })
                  : null}
              </View>
            </View>
          </View>
        </GestureDetector>

        {/* Zoom controls stay put while the map moves under them. */}
        <View style={styles.controls}>
          {control(Plus, t("sca", "powerZoomIn"), () => zoomBy(1.25), view.k >= K_MAX)}
          {control(Minus, t("sca", "powerZoomOut"), () => zoomBy(0.8), view.k <= K_MIN)}
          {control(Crosshair, t("sca", "powerZoomReset"), () => onView(POWER_VIEW_HOME))}
          {control(full ? Minimize2 : Maximize2, t("sca", full ? "powerExitFull" : "powerFull"), onToggleFull, false, full)}
        </View>

        {/* Hidden while the group sheet covers this edge on a phone. */}
        {selected && !side ? null : (
          <View style={[styles.totals, styles.noTouch]}>
            <Text style={styles.total}>{t("sca", "powerTotal").replace("{n}", String(total))}</Text>
            {width >= 540
              ? topGroups.map(({ slot, count }) => {
                  const Icon = SCA_FIELD_ICONS[slot];
                  const tone = SLOT_FILL[slot];
                  return (
                    <View key={slot} style={[styles.top, { backgroundColor: tone.fill }]}>
                      {Icon ? <Icon size={14} color={tone.text} /> : null}
                      <Text style={[styles.topText, { color: tone.text }]}>
                        {count} {t("sca", `powerSlot_${slot}`)}
                      </Text>
                    </View>
                  );
                })
              : null}
          </View>
        )}
      </View>

      {selected && panel ? (
        side ? (
          <View style={styles.sidePanel}>{panel}</View>
        ) : (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "close")} style={styles.backdrop} onPress={() => onSelect(null)} />
            <View style={styles.bottomPanel}>{panel}</View>
          </>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minHeight: 0 },
  wrapSide: { flexDirection: "row", gap: 12 },
  viewport: { flex: 1, minHeight: 0, minWidth: 0, overflow: "hidden", backgroundColor: "#f6f7fb" },
  viewportSide: { borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200 },
  surface: { flex: 1, alignItems: "center", justifyContent: "center" },
  passThrough: { pointerEvents: "box-none" },
  noTouch: { pointerEvents: "none" },
  centre: { position: "absolute", zIndex: 1, alignItems: "center", justifyContent: "center", borderWidth: 4, borderColor: tw.white, backgroundColor: tw.white, overflow: "hidden", boxShadow: "0 6px 14px rgba(15,23,42,0.1)" },
  centreBadge: { alignItems: "center", justifyContent: "center", backgroundColor: "#1e3a8a" },
  centreInitials: { fontFamily: font.bold, color: tw.white },
  centreName: { marginTop: 2, textAlign: "center", fontFamily: font.bold, color: tw.slate900 },
  centreSub: { textAlign: "center", fontFamily: font.regular, color: tw.slate500 },
  node: { position: "absolute", zIndex: 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 3, boxShadow: "0 3px 8px rgba(15,23,42,0.1)" },
  nodeName: { textAlign: "center", fontFamily: font.bold },
  nodeCount: { flexDirection: "row", alignItems: "center", marginTop: 1 },
  nodeCountText: { fontFamily: font.semibold },
  controls: { position: "absolute", right: 8, top: 8, gap: 4 },
  control: { height: 36, width: 36, alignItems: "center", justifyContent: "center", borderRadius: radius.lg, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  controlDown: { backgroundColor: tw.slate100 },
  off: { opacity: 0.4 },
  totals: { position: "absolute", left: 8, right: 8, bottom: 8, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  total: { overflow: "hidden", borderRadius: radius.full, backgroundColor: tw.white, paddingHorizontal: 12, paddingVertical: 4, fontFamily: font.bold, fontSize: 12, color: tw.slate800 },
  top: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 4 },
  topText: { fontFamily: font.semibold, fontSize: 12 },
  sidePanel: { width: 360, minHeight: 0, overflow: "hidden", borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  backdrop: { ...StyleSheet.absoluteFill, zIndex: 3, backgroundColor: "rgba(15,23,42,0.25)" },
  bottomPanel: { position: "absolute", left: 0, right: 0, bottom: 0, top: 48, zIndex: 4, overflow: "hidden", borderTopLeftRadius: radius.x3, borderTopRightRadius: radius.x3, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, boxShadow: "0 -8px 32px rgba(15,23,42,0.25)" },
});
