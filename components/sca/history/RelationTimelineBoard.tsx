import { Plus, Sparkles, TrendingUp } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { previousRelationStatus, readRelationTimeline, relationChartPoints, trendItemsFromContacts, writeRelationTimeline, type RelationMilestone } from "@/lib/sca/core/relationTimeline";
import { scaErrorText } from "@/lib/sca/i18n/scaText";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { scaRequest } from "@/lib/sca/http";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaButton } from "../ScaButton";
import { RelationMilestoneSheet } from "./RelationMilestoneSheet";
import { RelationTrendChart } from "./RelationTrendChart";

/**
 * Chart + AI comment for "Xu hướng quan hệ". Dates come from our contacts; closeness is stamped in the sheet.
 */
export function RelationTimelineBoard({
  dossierId,
  value,
  history = [],
  saving,
  onChange,
  children,
}: {
  dossierId: string;
  value: string;
  /** Dated contact rows (`interaction`): the chart's time axis. */
  history?: string[];
  saving: boolean;
  onChange: (next: string) => void;
  children?: (api: { add: () => void }) => ReactNode;
}) {
  const { t } = useTranslation();
  const [onLayout, width] = useContainerWidth();
  /** A new key remounts the form each opening. */
  const [sheet, setSheet] = useState({ open: false, key: 0 });
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const { items, comment } = readRelationTimeline(value);
  const trendItems = trendItemsFromContacts(history, items);
  const points = relationChartPoints(trendItems);
  const wide = width >= 640;

  // The AI answer takes a while: write it over whatever the dossier holds by then, not what it held at the tap.
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });

  function save(item: RelationMilestone) {
    onChange(writeRelationTimeline([...items, item], comment));
    setSheet((current) => ({ ...current, open: false }));
  }

  async function analyze() {
    if (trendItems.length === 0) {
      setAiError(t("sca", "relAiNeedItems"));
      return;
    }
    setAnalyzing(true);
    setAiError(null);
    try {
      const response = await scaRequest("/api/sca/relation-trend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: dossierId }),
      });
      const body = (await response.json().catch(() => null)) as { comment?: string; error?: string } | null;
      if (!response.ok || !body?.comment) throw new Error(scaErrorText(body?.error, "relAiFail"));
      latest.current.onChange(writeRelationTimeline(readRelationTimeline(latest.current.value).items, body.comment));
    } catch (err) {
      setAiError(scaErrorText(err, "relAiFail"));
    } finally {
      setAnalyzing(false);
    }
  }

  const add = () => setSheet((current) => ({ open: true, key: current.key + 1 }));
  const aiOff = analyzing || saving;

  return (
    <View onLayout={onLayout} accessibilityState={{ busy: saving || analyzing }} style={styles.board}>
      <View style={styles.card}>
        <View style={styles.head}>
          <View style={styles.badge}>
            <TrendingUp size={20} color={tw.blue700} />
          </View>
          <View style={styles.titles}>
            <Text accessibilityRole="header" style={styles.title}>
              {t("sca", "field_psych_shift")}
            </Text>
            <Text style={styles.subtitle}>{t("sca", "relSubtitle")}</Text>
          </View>
          <View style={styles.actions}>
            {/* A small "AI" button; what it does is in its label, not written on the page. */}
            <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "relAiAnalyze")} accessibilityState={{ disabled: aiOff }} disabled={aiOff} onPress={() => void analyze()} style={[styles.ai, aiOff && styles.off]}>
              {analyzing ? <ActivityIndicator size="small" color={tw.violet800} /> : <Sparkles size={16} color={tw.violet800} />}
              <Text style={styles.aiText}>AI</Text>
            </Pressable>
            <ScaButton Icon={Plus} label={t("sca", "relAdd")} disabled={saving} onPress={add} />
          </View>
        </View>

        {/* "AI nhận xét" shows only once there is a comment (or an error); until then the chart has the whole width. */}
        <View style={[styles.body, wide && (comment || aiError) ? styles.bodyWide : null]}>
          {comment || aiError ? (
            <View style={[styles.comment, wide && styles.commentWide]}>
              <View style={styles.commentHead}>
                <Sparkles size={16} color={tw.violet900} />
                <Text style={styles.commentTitle}>{t("sca", "relAiTitle")}</Text>
              </View>
              {aiError ? (
                <Text accessibilityRole="alert" style={styles.commentError}>
                  {aiError}
                </Text>
              ) : null}
              {comment ? <Text style={styles.commentText}>{comment}</Text> : null}
            </View>
          ) : null}
          <View style={wide ? styles.chartWide : null}>
            {points.length > 0 ? <RelationTrendChart points={points} /> : <Text style={styles.empty}>{t("sca", "relChartEmpty")}</Text>}
          </View>
        </View>
      </View>

      {children?.({ add })}

      <RelationMilestoneSheet
        key={sheet.key}
        open={sheet.open}
        onClose={() => setSheet((current) => ({ ...current, open: false }))}
        fallback={previousRelationStatus(items)}
        saving={saving}
        onSave={save}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  board: { gap: 12 },
  card: { borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, padding: 14 },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  badge: { height: 44, width: 44, borderRadius: radius.full, backgroundColor: tw.blue50, alignItems: "center", justifyContent: "center" },
  titles: { flexGrow: 1, flexBasis: 190, minWidth: 0 },
  title: { fontFamily: font.bold, fontSize: 16, color: tw.slate900 },
  subtitle: { fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: tw.slate500 },
  actions: { flexDirection: "row", gap: 8 },
  ai: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.violet200, backgroundColor: tw.violet50, paddingHorizontal: 12 },
  aiText: { fontFamily: font.semibold, fontSize: 14, color: tw.violet800 },
  off: { opacity: 0.5 },
  body: { marginTop: 16, gap: 16 },
  bodyWide: { flexDirection: "row", alignItems: "flex-start" },
  chartWide: { flex: 1, minWidth: 0 },
  comment: { borderRadius: radius.x2, backgroundColor: tw.violet50, paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  commentWide: { width: 220 },
  commentHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  commentTitle: { fontFamily: font.bold, fontSize: 14, color: tw.violet900 },
  commentError: { fontFamily: font.regular, fontSize: 14, color: tw.rose700 },
  commentText: { fontFamily: font.body, fontSize: 14, lineHeight: 22, color: tw.slate800 },
  empty: { minHeight: 128, borderRadius: radius.x2, borderWidth: 1, borderStyle: "dashed", borderColor: tw.slate200, padding: 16, paddingTop: 52, textAlign: "center", fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
});
