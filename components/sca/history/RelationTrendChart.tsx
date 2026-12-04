import { useId } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop, Text as SvgText } from "react-native-svg";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { milestoneDateParts, RELATION_SCALE, type RelationMilestone } from "@/lib/sca/core/relationTimeline";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, tw } from "@/lib/sca/theme";

type Point = RelationMilestone & { level: number };

const HEIGHT = 210;
const PAD = { left: 78, right: 22, top: 14, bottom: 46 };
const LINE = tw.blue600;

/**
 * Closeness over time: one point per dated milestone (oldest left), on the scale Mới quen … Gắn bó ("Gián đoạn"
 * below it only when a milestone uses it). The newest point is ringed.
 */
export function RelationTrendChart({ points }: { points: readonly Point[] }) {
  const { t } = useTranslation();
  const gradientId = `trend${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [onLayout, width] = useContainerWidth();
  const hasBroken = points.some((point) => point.level === 0);
  const minLevel = hasBroken ? 0 : 1;
  const maxLevel = RELATION_SCALE.length - 1;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) => PAD.left + (points.length === 1 ? plotW / 2 : (index * plotW) / (points.length - 1));
  const y = (level: number) => PAD.top + ((maxLevel - level) * plotH) / (maxLevel - minLevel);
  const coords = points.map((point, index) => ({ x: x(index), y: y(point.level), point }));

  // Horizontal-tangent curve between points: smooth, and never overshoots a level.
  const line = coords.reduce((path, at, index) => {
    if (index === 0) return `M${at.x},${at.y}`;
    const prev = coords[index - 1]!;
    const mid = (prev.x + at.x) / 2;
    return `${path} C${mid},${prev.y} ${mid},${at.y} ${at.x},${at.y}`;
  }, "");
  const bottom = PAD.top + plotH;
  const area = coords.length > 1 ? `${line} L${coords.at(-1)!.x},${bottom} L${coords[0]!.x},${bottom} Z` : "";
  // Keep x labels about 84px apart; the newest one always shows.
  const step = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotW / 84))));
  const levels = RELATION_SCALE.map((state, level) => ({ state, level })).filter(({ level }) => level >= minLevel);
  const summary = points.map((point) => `${milestoneDateParts(point.date)?.label ?? ""}: ${t("sca", `relS_${point.relation}`)}`).join(", ");

  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={summary} style={{ minHeight: HEIGHT, alignSelf: "stretch" }}>
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={LINE} stopOpacity="0.22" />
              <Stop offset="1" stopColor={LINE} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          {levels.map(({ state, level }) => (
            <G key={state}>
              <Line x1={PAD.left} x2={PAD.left + plotW} y1={y(level)} y2={y(level)} stroke={tw.slate200} strokeDasharray={level === minLevel ? undefined : "3 4"} />
              <SvgText x={PAD.left - 10} y={y(level) + 4} textAnchor="end" fontFamily={font.regular} fontSize={12} fill={tw.slate500}>
                {t("sca", `relS_${state}`)}
              </SvgText>
            </G>
          ))}
          {coords.map((at) => (
            <Line key={`v${at.x}`} x1={at.x} x2={at.x} y1={PAD.top} y2={bottom} stroke={tw.slate100} />
          ))}
          {area ? <Path d={area} fill={`url(#${gradientId})`} /> : null}
          {coords.length > 1 ? <Path d={line} fill="none" stroke={LINE} strokeWidth={2.5} strokeLinecap="round" /> : null}
          {coords.map((at, index) => {
            const last = index === coords.length - 1;
            const date = milestoneDateParts(at.point.date);
            const showLabel = last || index % step === 0;
            // The outer labels stay inside the drawing: the first and last point sit near the edges.
            return (
              <G key={`p${index}`}>
                {last ? <Circle cx={at.x} cy={at.y} r={11} fill={LINE} fillOpacity={0.15} /> : null}
                <Circle cx={at.x} cy={at.y} r={last ? 6.5 : 4.5} fill={last ? tw.white : LINE} stroke={last ? LINE : tw.white} strokeWidth={last ? 3 : 1.5} />
                {showLabel ? (
                  <>
                    <SvgText x={Math.min(at.x, width - 34)} y={bottom + 18} textAnchor="middle" fontFamily={font.medium} fontSize={12} fill={tw.slate600}>
                      {date?.label ?? ""}
                    </SvgText>
                    {at.point.trend ? (
                      <SvgText x={Math.min(at.x, width - 34)} y={bottom + 35} textAnchor="middle" fontFamily={font.regular} fontSize={12} fill={tw.slate500}>
                        {t("sca", `relT_${at.point.trend}`)}
                      </SvgText>
                    ) : null}
                  </>
                ) : null}
              </G>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}
