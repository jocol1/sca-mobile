import { ArrowDown, ArrowUp, Check, ChevronLeft, Ellipsis, Heart, Shield, Sparkles, Target, Trophy, Users, type LucideIcon } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Polygon, Stop } from "react-native-svg";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { SCA_VALUE_MAX } from "@/lib/sca/constants";
import { formatMotiveFields, MOTIVE_LEVELS, MOTIVE_SHOWN, parseMotiveFields, type MotiveLevelDef, type MotiveLevelId, type MotiveTagId } from "@/lib/sca/core/motiveNeeds";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaButton } from "./ScaButton";
import { ScaTextInput } from "./ScaTextInput";

const LEVEL_LOOK: Record<MotiveLevelId, { from: string; to: string; check: string; Icon: LucideIcon }> = {
  transcend: { from: "#7C6BF6", to: "#9B6CFF", check: "#7C5CE0", Icon: Sparkles },
  actualize: { from: "#3B82F6", to: "#5B9DEF", check: "#3B82F6", Icon: Target },
  esteem: { from: "#14B8A6", to: "#2DD4BF", check: "#0D9488", Icon: Trophy },
  belong: { from: "#4ADE80", to: "#86EFAC", check: "#22C55E", Icon: Users },
  safety: { from: "#F5C14D", to: "#FBBF24", check: "#D97706", Icon: Shield },
  material: { from: "#F07167", to: "#FB7185", check: "#EF4444", Icon: Heart },
};

/** Narrow tiers keep the pyramid silhouette but start wide enough to hold the label: width, then the top slant. */
const NARROW: Record<MotiveLevelId, { width: `${number}%`; inset: number }> = {
  transcend: { width: "80%", inset: 9 },
  actualize: { width: "84%", inset: 7 },
  esteem: { width: "88%", inset: 6 },
  belong: { width: "92%", inset: 5 },
  safety: { width: "96%", inset: 4 },
  material: { width: "100%", inset: 3 },
};

/** Wide pyramid: one truncated triangle cut into 6 bands whose slanted edges line up. */
const APEX = 0.12;
function wideBand(index: number, rows: number) {
  const bottom = APEX + ((1 - APEX) * (index + 1)) / rows;
  const top = APEX + ((1 - APEX) * index) / rows;
  return { width: `${bottom * 100}%` as const, inset: ((bottom - top) / 2 / bottom) * 100 };
}

/** The coloured trapezoid behind a tier's label (`clip-path: polygon(...)` on the web). */
function Band({ id, inset }: { id: MotiveLevelId; inset: number }) {
  const look = LEVEL_LOOK[id];
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`motive-${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={look.from} />
          <Stop offset="1" stopColor={look.to} />
        </LinearGradient>
      </Defs>
      <Polygon points={`${inset},0 ${100 - inset},0 100,100 0,100`} fill={`url(#motive-${id})`} />
    </Svg>
  );
}

type MotiveNeedsPyramidProps = {
  motive: string;
  benefit: string;
  saving?: boolean;
  aiTags?: MotiveTagId[];
  aiNote?: string;
  onApplyAi?: () => void;
  onChange: (next: { motive: string; benefit: string }) => void;
};

/** Six tiers of needs with tick boxes; ticks save at once, the note saves when the box loses focus. */
export function MotiveNeedsPyramid({ motive, benefit, saving = false, aiTags = [], aiNote = "", onApplyAi, onChange }: MotiveNeedsPyramidProps) {
  const { t } = useTranslation();
  const [tags, setTags] = useState<MotiveTagId[]>(() => parseMotiveFields(motive, benefit).tags);
  const [note, setNote] = useState(() => parseMotiveFields(motive, benefit).note);
  const [noteDirty, setNoteDirty] = useState(false);
  const [onLayout, width] = useContainerWidth();
  const tier = width >= 720 ? "wide" : width >= 500 ? "duo" : "stack";
  // Each tier shows 3 values; "⋯" opens all 5.
  const [openLevel, setOpenLevel] = useState<MotiveLevelId | null>(null);

  // Take the saved values back in whenever they change (not while a save is running).
  const source = JSON.stringify([motive, benefit]);
  const [seen, setSeen] = useState(source);
  if (!saving && source !== seen) {
    const next = parseMotiveFields(motive, benefit);
    setSeen(source);
    setTags(next.tags);
    if (!noteDirty) setNote(next.note);
  }

  function emit(nextTags: MotiveTagId[], nextNote: string) {
    setTags(nextTags);
    setNote(nextNote);
    setNoteDirty(false);
    onChange(formatMotiveFields(nextTags, nextNote));
  }

  /** Leaving the tab with the note still focused: no blur arrives, so write it here. */
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    pending.current = noteDirty ? () => onChange(formatMotiveFields(tags, note)) : null;
  });
  useEffect(() => () => pending.current?.(), []);

  function toggle(id: MotiveTagId) {
    if (saving) return;
    emit(tags.includes(id) ? tags.filter((tag) => tag !== id) : [...tags, id], note);
  }

  const pendingAi = aiTags.some((id) => !tags.includes(id)) || Boolean(aiNote.trim() && !note.trim());

  const levelTags = (level: MotiveLevelDef) => {
    const expanded = openLevel === level.id;
    // Folded, the ticked values come first among the 3 shown, then the tier's first values fill the rest.
    const ticked = level.tags.filter((id) => tags.includes(id));
    const room = Math.max(MOTIVE_SHOWN - ticked.length, 0);
    const folded = new Set([...ticked, ...level.tags.filter((id) => !tags.includes(id)).slice(0, room)]);
    const shown = expanded ? level.tags : level.tags.filter((id) => folded.has(id));
    const hidden = level.tags.filter((id) => !folded.has(id));
    // A value ticked behind "⋯" would vanish when folded: say how many are there.
    const hiddenOn = hidden.filter((id) => tags.includes(id)).length;
    const hiddenSuggested = hidden.some((id) => aiTags.includes(id) && !tags.includes(id));
    // Phone, folded: the three values and "⋯" share one row.
    const oneRow = tier === "stack" && !expanded && shown.length <= MOTIVE_SHOWN;
    return (
      <>
        {shown.map((id) => {
          const checked = tags.includes(id);
          const suggested = aiTags.includes(id) && !checked;
          const color = LEVEL_LOOK[level.id].check;
          return (
            <Pressable
              key={id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked, disabled: saving }}
              aria-checked={checked}
              disabled={saving}
              onPress={() => toggle(id)}
              style={[styles.check, oneRow && styles.checkShare, checked && { backgroundColor: color, borderColor: color }, suggested && styles.suggested, saving && styles.saving]}
            >
              <View style={[styles.box, checked && styles.boxOn]}>{checked ? <Check size={12} color={color} strokeWidth={3} /> : null}</View>
              <Text style={[styles.checkText, checked && styles.checkTextOn, suggested && styles.checkTextSuggested]}>{t("sca", `motiveTag_${id}`)}</Text>
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${expanded ? t("sca", "motiveLess") : t("sca", "motiveMore")}: ${t("sca", `motiveLevel_${level.id}`)}`}
          accessibilityState={{ expanded }}
          onPress={() => setOpenLevel(expanded ? null : level.id)}
          style={[styles.more, !expanded && (hiddenOn > 0 || hiddenSuggested) && styles.moreOn]}
        >
          {expanded ? <ChevronLeft size={16} color={tw.slate500} /> : <Ellipsis size={16} color={tw.slate500} />}
          {!expanded && hiddenOn > 0 ? <Text style={styles.moreCount}>+{hiddenOn}</Text> : null}
        </Pressable>
      </>
    );
  };

  return (
    <View onLayout={onLayout} accessibilityLabel={t("sca", "tab_motive")} style={styles.card}>
      {pendingAi && onApplyAi ? (
        <View style={styles.ai}>
          <Text style={styles.aiText}>{t("sca", "motiveAiHint")}</Text>
          <ScaButton Icon={Sparkles} label={t("sca", "motiveAiApply")} disabled={saving} onPress={onApplyAi} />
        </View>
      ) : null}
      <View style={styles.axis}>
        <View style={styles.axisEnd}>
          <ArrowUp size={14} color="#8b5cf6" />
          <Text style={[styles.axisText, { color: "#8b5cf6" }]}>{t("sca", "motiveNeedsUp")}</Text>
        </View>
        <View style={styles.axisEnd}>
          <Text style={[styles.axisText, { color: tw.slate400 }]}>{t("sca", "motiveNeedsDown")}</Text>
          <ArrowDown size={14} color={tw.slate400} />
        </View>
      </View>

      {MOTIVE_LEVELS.map((level, index) => {
        const look = LEVEL_LOOK[level.id];
        const Icon = look.Icon;
        const wide = tier === "wide";
        const band = wide ? wideBand(index, MOTIVE_LEVELS.length) : NARROW[level.id];
        const label = (
          <View style={styles.bandHolder}>
            <View style={[{ width: band.width }, wide ? styles.bandWide : styles.bandNarrow]}>
              <Band id={level.id} inset={band.inset} />
              <View style={wide ? styles.bandTop : styles.bandSide}>
                <View style={styles.number}>
                  <Text style={styles.numberText}>{level.n}</Text>
                </View>
                {!wide || index >= 2 ? <Icon size={16} color={tw.white} /> : null}
              </View>
              <Text style={[styles.levelName, wide && styles.center]}>{t("sca", `motiveLevel_${level.id}`)}</Text>
            </View>
          </View>
        );
        return tier === "stack" ? (
          <View key={level.id} style={styles.stackRow}>
            {label}
            <View style={styles.tags}>{levelTags(level)}</View>
          </View>
        ) : (
          <View key={level.id} style={[styles.sideRow, wide && { backgroundColor: `${look.from}12` }]}>
            <View style={styles.sideLabel}>{label}</View>
            <View style={[styles.tags, { width: wide ? "55%" : 272 }]}>{levelTags(level)}</View>
          </View>
        );
      })}

      <Text style={styles.noteLabel}>{t("sca", "motiveNeedsNote")}</Text>
      <ScaTextInput
        accessibilityLabel={t("sca", "motiveNeedsNote")}
        value={note}
        minRows={2}
        maxLength={SCA_VALUE_MAX}
        placeholder={t("sca", "motiveNeedsNoteHint")}
        onChangeText={(next) => {
          setNote(next);
          setNoteDirty(true);
        }}
        onBlur={() => {
          if (noteDirty) emit(tags, note);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.x3, backgroundColor: "#f7f9fc", padding: 12, gap: 6 },
  ai: { gap: 8, borderRadius: radius.x2, borderWidth: 1, borderColor: "#bae6fd", backgroundColor: tw.sky50, padding: 12 },
  aiText: { fontFamily: font.regular, fontSize: 14, color: "#0c4a6e" },
  axis: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 },
  axisEnd: { flexDirection: "row", alignItems: "center", gap: 4 },
  axisText: { fontFamily: font.medium, fontSize: 11 },
  stackRow: { gap: 4, marginBottom: 6 },
  sideRow: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.x2 },
  sideLabel: { flex: 1, minWidth: 0 },
  bandHolder: { width: "100%", maxWidth: 384, alignSelf: "center", alignItems: "center" },
  bandNarrow: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: "10%", paddingVertical: 8 },
  bandWide: { minHeight: 72, alignItems: "center", justifyContent: "center", gap: 2, paddingHorizontal: "6%", paddingVertical: 6 },
  bandSide: { flexDirection: "row", alignItems: "center", gap: 8 },
  bandTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  number: { height: 24, width: 24, alignItems: "center", justifyContent: "center", borderRadius: radius.full, backgroundColor: "rgba(255,255,255,0.2)" },
  numberText: { fontFamily: font.bold, fontSize: 12, color: tw.white },
  levelName: { flexShrink: 1, fontFamily: font.bold, fontSize: 13, lineHeight: 17, color: tw.white },
  center: { textAlign: "center" },
  tags: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 4, paddingVertical: 2 },
  check: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 8, paddingVertical: 4 },
  checkShare: { flex: 1, minWidth: 0, gap: 4, paddingHorizontal: 5 },
  suggested: { borderColor: "#7dd3fc", borderStyle: "dashed", backgroundColor: tw.sky50 },
  saving: { opacity: 0.6 },
  box: { height: 16, width: 16, alignItems: "center", justifyContent: "center", borderRadius: 5, borderWidth: 2, borderColor: tw.slate300, backgroundColor: tw.white },
  boxOn: { borderColor: tw.white },
  checkText: { flexShrink: 1, fontFamily: font.regular, fontSize: 12, color: tw.slate700 },
  checkTextOn: { fontFamily: font.semibold, color: tw.white },
  checkTextSuggested: { fontFamily: font.semibold, color: "#0c4a6e" },
  more: { minHeight: 40, minWidth: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 8 },
  moreOn: { borderColor: "#7dd3fc" },
  moreCount: { marginLeft: 2, fontFamily: font.bold, fontSize: 11, color: tw.slate500 },
  noteLabel: { marginTop: 10, fontFamily: font.bold, fontSize: 14, color: tw.slate900 },
});
