import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import Svg, { Circle, G, Line, Text as SvgText } from "react-native-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { listDossiers } from "../lib/api";
import { matchKnownPerson } from "../lib/sca/core/person";
import { allPowerNames, filledPowerSlotCount } from "../lib/sca/core/powerMap";
import { asCoreDossier } from "../lib/types";
import { fieldLabel, t } from "../lib/strings";
import { color } from "../lib/theme";

type Size = { w: number; h: number };

export default function PowerMapScreen() {
  const { session } = useAuth();
  const { id: focusId } = useLocalSearchParams<{ id?: string }>();
  const list = useQuery({ queryKey: ["sca-people"], queryFn: () => listDossiers("smart") });
  const people = list.data ?? [];
  const nodes = useMemo(
    () =>
      [...people].sort(
        (a, b) =>
          filledPowerSlotCount(asCoreDossier(b).fields) - filledPowerSlotCount(asCoreDossier(a).fields) ||
          a.displayName.localeCompare(b.displayName, "vi"),
      ),
    [people],
  );
  const [centerId, setCenterId] = useState<string | null>(typeof focusId === "string" ? focusId : null);
  const center = people.find((p) => p.id === (centerId ?? focusId ?? nodes[0]?.id)) ?? null;
  const edges = useMemo(() => {
    if (!center) return [];
    const corePeople = people.map(asCoreDossier);
    return allPowerNames(asCoreDossier(center).fields).map((slot) => {
      const hit = matchKnownPerson(
        corePeople.filter((person) => person.id !== center.id),
        slot.name,
      );
      return { roleKey: slot.slot, name: slot.name, targetId: hit?.id ?? null };
    });
  }, [center, people]);

  const [size, setSize] = useState<Size>({ w: 360, h: 420 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinch = useRef<{ dist: number; scale: number } | null>(null);

  if (!session) return <Redirect href="/login" />;

  function onLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) setSize({ w: width, h: height });
  }

  function touchDist(e: GestureResponderEvent): number | null {
    const touches = e.nativeEvent.touches;
    if (touches.length < 2) return null;
    const a = touches[0];
    const b = touches[1];
    return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
  }

  const cx = size.w / 2;
  const cy = size.h / 2;
  const radius = Math.min(size.w, size.h) * 0.32;
  const ring = edges.map((edge, i) => {
    const angle = (Math.PI * 2 * i) / Math.max(edges.length, 1) - Math.PI / 2;
    return {
      ...edge,
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
    };
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Bản đồ quan hệ" onBack={() => router.back()} />
      {list.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={color.leaf} />
        </View>
      ) : people.length === 0 ? (
        <View style={styles.centerBox}>
          <Text style={styles.empty}>Chưa có Smart Contact để vẽ mạng lưới.</Text>
          <Pressable style={styles.cta} onPress={() => router.replace("/(app)/smart")}>
            <Text style={styles.ctaText}>{t.navSmart}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.body}>
          <Text style={styles.hint}>Kéo để pan · chụm hai ngón để zoom · chạm node để mở hồ sơ.</Text>
          <View style={styles.chipRow}>
            {nodes.slice(0, 12).map((n) => {
              const on = center?.id === n.id;
              return (
                <Pressable key={n.id} style={[styles.chip, on && styles.chipOn]} onPress={() => setCenterId(n.id)}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1}>
                    {n.displayName}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={styles.canvas}
            onLayout={onLayout}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={(e) => {
              const dist = touchDist(e);
              if (dist != null) {
                pinch.current = { dist, scale };
                drag.current = null;
                return;
              }
              const t0 = e.nativeEvent.touches[0];
              drag.current = { x: t0.pageX, y: t0.pageY, panX: pan.x, panY: pan.y };
              pinch.current = null;
            }}
            onResponderMove={(e) => {
              const dist = touchDist(e);
              if (dist != null && pinch.current) {
                const next = Math.min(2.4, Math.max(0.6, (pinch.current.scale * dist) / pinch.current.dist));
                setScale(next);
                return;
              }
              if (!drag.current) return;
              const t0 = e.nativeEvent.touches[0];
              setPan({
                x: drag.current.panX + (t0.pageX - drag.current.x),
                y: drag.current.panY + (t0.pageY - drag.current.y),
              });
            }}
            onResponderRelease={() => {
              drag.current = null;
              pinch.current = null;
            }}
          >
            <Svg width={size.w} height={size.h}>
              <G transform={`translate(${pan.x} ${pan.y}) scale(${scale})`}>
                {ring.map((edge) => (
                  <Line
                    key={`l-${edge.roleKey}-${edge.name}`}
                    x1={cx}
                    y1={cy}
                    x2={edge.x}
                    y2={edge.y}
                    stroke={color.leafBorderStrong}
                    strokeWidth={2}
                  />
                ))}
                <Circle cx={cx} cy={cy} r={36} fill={color.leaf} />
                <SvgText
                  x={cx}
                  y={cy + 4}
                  fill={color.white}
                  fontSize="11"
                  fontWeight="700"
                  textAnchor="middle"
                  onPress={() => center && router.push(`/person/${center.id}`)}
                >
                  {(center?.displayName || "?").slice(0, 12)}
                </SvgText>
                {ring.map((edge) => (
                  <G key={`n-${edge.roleKey}-${edge.name}`}>
                    <Circle
                      cx={edge.x}
                      cy={edge.y}
                      r={28}
                      fill={edge.targetId ? color.leafSoft : color.slate100}
                      stroke={color.leafBorder}
                      strokeWidth={1.5}
                      onPress={() => {
                        if (edge.targetId) router.push(`/person/${edge.targetId}`);
                        else if (center) router.push(`/smart-input?id=${center.id}`);
                      }}
                    />
                    <SvgText
                      x={edge.x}
                      y={edge.y - 2}
                      fill={color.leafText}
                      fontSize="9"
                      fontWeight="700"
                      textAnchor="middle"
                    >
                      {fieldLabel(edge.roleKey).slice(0, 10)}
                    </SvgText>
                    <SvgText x={edge.x} y={edge.y + 10} fill={color.slate600} fontSize="8" textAnchor="middle">
                      {edge.name.slice(0, 12)}
                    </SvgText>
                  </G>
                ))}
              </G>
            </Svg>
            {!edges.length ? (
              <View style={styles.overlayEmpty} pointerEvents="none">
                <Text style={styles.empty}>Chưa có vai quan hệ — bổ sung tab Mạng lưới.</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.footer}>
            <Pressable
              onPress={() => {
                setPan({ x: 0, y: 0 });
                setScale(1);
              }}
            >
              <Text style={styles.link}>Reset view</Text>
            </Pressable>
            {center ? (
              <Pressable onPress={() => router.push(`/person/${center.id}`)}>
                <Text style={styles.link}>{t.dashOpenPerson}</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => router.push(center ? `/chat-ai?id=${center.id}` : "/chat-ai")}>
              <Text style={styles.link}>Chat AI</Text>
            </Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { flex: 1, paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  centerBox: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  empty: { fontSize: 14, color: color.muted, textAlign: "center", lineHeight: 20 },
  hint: { fontSize: 12, color: color.muted },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: color.slate50,
    maxWidth: 120,
  },
  chipOn: { borderColor: color.leafBorderStrong, backgroundColor: color.leafSofter },
  chipText: { fontSize: 12, fontWeight: "600", color: color.slate700 },
  chipTextOn: { color: color.leafText },
  canvas: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.leafSofter,
    overflow: "hidden",
  },
  overlayEmpty: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  footer: { flexDirection: "row", justifyContent: "space-between", paddingTop: 4 },
  link: { fontSize: 13, fontWeight: "700", color: color.leaf },
  cta: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { color: color.white, fontWeight: "700" },
});
