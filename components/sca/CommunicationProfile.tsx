import { Info } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { SCA_VALUE_MAX } from "@/lib/sca/constants";
import { DISC_GUIDE, VAKAD_GUIDE, topCommGuides, type CommGuideEntry } from "@/lib/sca/core/commGuide";
import { commGuideText } from "@/lib/sca/core/commGuideEn";
import { DISC_CODES, formatCommProfile, parseCommProfile, VAKAD_CODES, type CommProfile, type DiscCode, type VakadCode } from "@/lib/sca/core/commProfile";
import { useScaTr } from "@/lib/sca/i18n/useScaTr";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaSheet } from "./ScaSheet";
import { ScaTextInput } from "./ScaTextInput";
import { ScoreSlider } from "./ScoreSlider";

/** Same colours as the web DISC card. */
const DISC_COLOR: Record<DiscCode, string> = { D: "#E15B4F", I: "#F2A33D", C: "#3A7BD5", S: "#2FA76F" };
const VAKAD_COLOR = "#2E933C";
const LINE = "#E6E8F0";
const INK = "#12172B";

type Model = "disc" | "vakad";

/** "i" next to DISC / VAKAD: what each letter means and how to talk to someone strong in it. */
function ModelTitle({ model }: { model: Model }) {
  const { t } = useTranslation();
  const scaTr = useScaTr();
  const [open, setOpen] = useState(false);
  const codes: readonly string[] = model === "disc" ? DISC_CODES : VAKAD_CODES;
  const guide: Record<string, CommGuideEntry> = model === "disc" ? DISC_GUIDE : VAKAD_GUIDE;
  const help = t("sca", model === "disc" ? "commDiscHelp" : "commVakadHelp");
  return (
    <View style={styles.titleRow}>
      <Text accessibilityRole="header" style={styles.modelName}>
        {model === "disc" ? "DISC" : "VAKAD"}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={help} onPress={() => setOpen(true)} hitSlop={10} style={styles.info}>
        <Info size={16} color={tw.slate400} />
      </Pressable>
      {open ? (
        <ScaSheet open closeOnOutside onClose={() => setOpen(false)} title={help}>
          <Text style={styles.intro}>{t("sca", model === "disc" ? "commDiscIntro" : "commVakadIntro")}</Text>
          <View style={styles.guides}>
            {codes.map((code) => {
              const entry = commGuideText(model, code, guide[code]!, scaTr);
              return (
                <View key={code} style={styles.guide}>
                  <Text style={[styles.guideName, { color: model === "disc" ? DISC_COLOR[code as DiscCode] : VAKAD_COLOR }]}>
                    {code} — {entry.name}
                  </Text>
                  <Text style={styles.guideText}>{entry.what}</Text>
                  <Text style={styles.guideText}>
                    <Text style={styles.strong}>{t("sca", "commGuideDo")}</Text> {entry.approach}
                  </Text>
                  <Text style={styles.guideText}>
                    <Text style={styles.strong}>{t("sca", "commGuideAvoid")}</Text> {entry.avoid}
                  </Text>
                </View>
              );
            })}
          </View>
        </ScaSheet>
      ) : null}
    </View>
  );
}

function DiscCard({ profile }: { profile: CommProfile }) {
  const { t } = useTranslation();
  return (
    <View style={styles.card}>
      <ModelTitle model="disc" />
      <View style={styles.disc}>
        <View style={styles.discGrid}>
          {DISC_CODES.map((code) => {
            const score = profile.disc[code];
            return (
              <View key={code} style={[styles.discCell, score == null && styles.discCellEmpty]}>
                <Text style={[styles.discCode, { color: DISC_COLOR[code] }]}>{code}</Text>
                <Text style={styles.discScore}>{score ?? " "}</Text>
              </View>
            );
          })}
        </View>
        <View importantForAccessibility="no-hide-descendants" style={styles.bars}>
          {DISC_CODES.map((code) => (
            <View key={code} style={styles.barColumn}>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { height: `${profile.disc[code] ?? 0}%`, backgroundColor: DISC_COLOR[code] }]} />
              </View>
              <Text style={styles.barLabel}>{code}</Text>
            </View>
          ))}
        </View>
      </View>
      <Text style={styles.legend}>{t("sca", "commDiscLegend")}</Text>
    </View>
  );
}

function VakadCard({ profile }: { profile: CommProfile }) {
  const { t } = useTranslation();
  return (
    <View style={styles.card}>
      <ModelTitle model="vakad" />
      <View style={styles.vakad}>
        {VAKAD_CODES.map((code) => {
          const score = profile.vakad[code];
          return (
            <View key={code} style={styles.vakadRow}>
              <View style={styles.vakadHead}>
                <Text numberOfLines={1} style={styles.vakadName}>
                  {t("sca", `vakad_${code}`)}
                </Text>
                <Text style={styles.vakadScore}>{score ?? "–"}</Text>
              </View>
              <View style={styles.vakadTrack}>
                <View style={[styles.vakadFill, { width: `${score ?? 0}%` }]} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function HowToTalk({ profile }: { profile: CommProfile }) {
  const { t } = useTranslation();
  const scaTr = useScaTr();
  const guides = topCommGuides(profile).map((guide) => ({ ...guide, entry: commGuideText(guide.model, guide.code, guide.entry, scaTr) }));
  if (!guides.length) return null;
  return (
    <View style={styles.how}>
      <Text style={styles.howTitle}>{t("sca", "meetPrepHow")}</Text>
      {guides.map((guide) => (
        <View key={guide.code}>
          <Text style={styles.howName}>
            {guide.code} · {guide.entry.name}
          </Text>
          <Text style={styles.howText}>
            <Text style={styles.howDo}>{t("sca", "commGuideDo")}</Text> {guide.entry.approach}
          </Text>
          <Text style={styles.howText}>
            <Text style={styles.howAvoid}>{t("sca", "commGuideAvoid")}</Text> {guide.entry.avoid}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** View: DISC + VAKAD cards, the analysis note, then how to talk from the strongest letters. */
export function CommunicationProfileView({ value }: { value: string }) {
  const profile = parseCommProfile(value);
  const [onLayout, width] = useContainerWidth();
  const side = width >= 520;
  return (
    <View onLayout={onLayout} style={styles.view}>
      <View style={[styles.pair, side && styles.pairSide]}>
        <View style={side && styles.half}>
          <DiscCard profile={profile} />
        </View>
        <View style={side && styles.half}>
          <VakadCard profile={profile} />
        </View>
      </View>
      {profile.note.trim() ? <Text style={styles.analysisNote}>{profile.note.trim()}</Text> : null}
      <HowToTalk profile={profile} />
    </View>
  );
}

/** Edit: a 0–100 slider per DISC and VAKAD letter, plus a free note. */
export function CommunicationProfileEditor({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const { t } = useTranslation();
  const profile = parseCommProfile(value);
  const [onLayout, width] = useContainerWidth();
  const side = width >= 520;
  const update = (patch: Partial<CommProfile>) => onChange(formatCommProfile({ ...profile, ...patch }, SCA_VALUE_MAX));
  const setScore = <T extends string>(scores: Partial<Record<T, number>>, code: T, next: number | undefined) => {
    const copy = { ...scores };
    if (next == null) delete copy[code];
    else copy[code] = next;
    return copy;
  };

  return (
    <View onLayout={onLayout} style={styles.view}>
      <View style={[styles.pair, side && styles.pairSide]}>
        <View style={[styles.card, side && styles.half]}>
          <ModelTitle model="disc" />
          {DISC_CODES.map((code) => (
            <ScoreSlider
              key={code}
              code={code}
              label={t("sca", `disc_${code}`)}
              score={profile.disc[code]}
              color={DISC_COLOR[code]}
              onChange={(next) => update({ disc: setScore(profile.disc, code as DiscCode, next) })}
            />
          ))}
        </View>
        <View style={[styles.card, side && styles.half]}>
          <ModelTitle model="vakad" />
          {VAKAD_CODES.map((code) => (
            <ScoreSlider
              key={code}
              code={code}
              label={t("sca", `vakad_${code}`)}
              score={profile.vakad[code]}
              color={VAKAD_COLOR}
              onChange={(next) => update({ vakad: setScore(profile.vakad, code as VakadCode, next) })}
            />
          ))}
        </View>
      </View>
      <Text style={styles.noteLabel}>{t("sca", "commNote")}</Text>
      <ScaTextInput
        accessibilityLabel={t("sca", "commNote")}
        value={profile.note}
        onChangeText={(note) => update({ note })}
        minRows={4}
        maxLength={SCA_VALUE_MAX}
        placeholder={t("sca", "commNotePh")}
      />
      <Text style={styles.hint}>{t("sca", "commHint")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  view: { marginTop: 8, gap: 8 },
  pair: { gap: 8 },
  pairSide: { flexDirection: "row", alignItems: "flex-start" },
  half: { flex: 1, minWidth: 0 },
  card: { borderRadius: radius.x2, borderWidth: 1, borderColor: LINE, backgroundColor: tw.white, padding: 12, gap: 4 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  modelName: { fontFamily: font.bold, fontSize: 16, color: tw.slate900 },
  info: { height: 24, width: 24, alignItems: "center", justifyContent: "center" },
  intro: { fontFamily: font.regular, fontSize: 14, lineHeight: 24, color: tw.slate600 },
  guides: { marginTop: 12, gap: 8 },
  guide: { borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, padding: 12, gap: 6 },
  guideName: { fontFamily: font.bold, fontSize: 14 },
  guideText: { fontFamily: font.regular, fontSize: 12, lineHeight: 20, color: tw.slate700 },
  strong: { fontFamily: font.semibold },
  disc: { flexDirection: "row", gap: 12, marginTop: 4 },
  discGrid: { width: "44%", minWidth: 112, height: 96, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  discCell: { width: "46%", height: 45, alignItems: "center", justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: LINE, backgroundColor: tw.white },
  discCellEmpty: { borderStyle: "dashed", backgroundColor: "#F8F9FC" },
  discCode: { fontFamily: font.bold, fontSize: 15, lineHeight: 18 },
  discScore: { fontFamily: font.bold, fontSize: 12, lineHeight: 16, color: INK },
  bars: { flex: 1, minWidth: 0, height: 96, flexDirection: "row", gap: 6 },
  barColumn: { flex: 1, alignItems: "center", gap: 4 },
  barTrack: { flex: 1, width: "100%", justifyContent: "flex-end", overflow: "hidden", borderRadius: 4, backgroundColor: "#F3F4F6" },
  barFill: { width: "100%", borderRadius: 4 },
  barLabel: { fontFamily: font.bold, fontSize: 10, color: "#6B7280" },
  legend: { marginTop: 4, fontFamily: font.regular, fontSize: 11, lineHeight: 16, color: tw.slate500 },
  vakad: { gap: 8, marginTop: 4 },
  vakadRow: { gap: 4 },
  vakadHead: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  vakadName: { flexShrink: 1, fontFamily: font.medium, fontSize: 12, color: INK },
  vakadScore: { fontFamily: font.semibold, fontSize: 12, color: INK },
  vakadTrack: { height: 6, borderRadius: radius.full, overflow: "hidden", backgroundColor: LINE },
  vakadFill: { height: 6, borderRadius: radius.full, backgroundColor: VAKAD_COLOR },
  analysisNote: { fontFamily: font.regular, fontSize: 15, lineHeight: 24, color: tw.slate700 },
  how: { borderRadius: radius.x2, borderWidth: 1, borderColor: "#d1fae5", backgroundColor: tw.emerald50, padding: 12, gap: 8 },
  howTitle: { fontFamily: font.semibold, fontSize: 14, color: "#064e3b" },
  howName: { fontFamily: font.semibold, fontSize: 14, lineHeight: 24, color: tw.slate900 },
  howText: { fontFamily: font.regular, fontSize: 14, lineHeight: 24, color: tw.slate700 },
  howDo: { fontFamily: font.semibold, color: "#065f46" },
  howAvoid: { fontFamily: font.semibold, color: "#9f1239" },
  noteLabel: { fontFamily: font.semibold, fontSize: 12, color: tw.slate600 },
  hint: { fontFamily: font.regular, fontSize: 11, color: tw.slate400 },
});
