import { ArrowLeft, Check, Handshake, MessageSquareText, RefreshCw, ShieldAlert, Sparkles, Target, TrendingUp, User, Users, type LucideIcon } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { SCA_FIELD_ICONS } from "@/lib/sca/chrome";
import { SCA_QUIET_KEYS, startsQuietBlock } from "@/lib/sca/constants";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaFieldKey } from "@/lib/sca/types";

const PSYCH_ICONS: Partial<Record<ScaFieldKey, LucideIcon>> = {
  communication: MessageSquareText,
  personality: User,
  decision_style: Target,
  on_opportunity: TrendingUp,
  on_pressure: ShieldAlert,
  on_conflict: Users,
  relationship_style: Handshake,
  psych_shift: RefreshCw,
};

/** Wide enough for list + detail side by side; narrower shows one of them at a time. */
const SPLIT_MIN_WIDTH = 560;

export type PsychItem = { key: ScaFieldKey; filled: boolean; hasAi?: boolean };

/**
 * "Tâm lý & hành vi": the sections as a list on the left, the chosen one on the right. Older criteria
 * (SCA_QUIET_KEYS) follow under "Thông tin khác" when a dossier has them.
 */
export function PsychInbox({ items, renderDetail }: { items: readonly PsychItem[]; renderDetail: (key: ScaFieldKey) => ReactNode }) {
  const { t } = useTranslation();
  const [onLayout, width] = useContainerWidth();
  const [selected, setSelected] = useState<ScaFieldKey | null>(null);
  const [detailOnly, setDetailOnly] = useState(false);
  const keys = items.map((item) => item.key);
  const current = selected && keys.includes(selected) ? selected : keys[0];

  if (!current) return null;
  const split = width >= SPLIT_MIN_WIDTH;
  const showList = split || !detailOnly;
  const showDetail = split || detailOnly;

  return (
    <View onLayout={onLayout} style={styles.card}>
      {showList ? (
        <ScrollView accessibilityLabel={t("sca", "tab_personality")} style={split ? styles.listSplit : styles.listFull} contentContainerStyle={styles.items}>
          {items.map((item, index) => {
            const active = split && item.key === current;
            const Icon = PSYCH_ICONS[item.key] ?? SCA_FIELD_ICONS[item.key] ?? User;
            return (
              <View key={item.key}>
                {startsQuietBlock(keys, index) ? <Text style={styles.other}>{t("sca", "psychOtherTitle")}</Text> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setSelected(item.key);
                    setDetailOnly(true);
                  }}
                  style={[styles.item, active && styles.itemOn]}
                >
                  <View style={[styles.number, active && styles.numberOn]}>
                    <Text style={[styles.numberText, active && styles.numberTextOn]}>{SCA_QUIET_KEYS.has(item.key) ? "·" : index + 1}</Text>
                  </View>
                  <Icon size={20} color={active ? tw.blue700 : tw.slate500} />
                  <Text style={styles.name}>{t("sca", `field_${item.key}`)}</Text>
                  {item.hasAi ? <Sparkles size={16} color={tw.sky700} accessibilityLabel={t("sca", "psychHasAi")} /> : null}
                  {item.filled ? <Check size={16} color={tw.emerald600} accessibilityLabel={t("sca", "psychFilled")} /> : null}
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
      ) : null}

      {showDetail ? (
        // Keyed by section so a draft never carries over to another one.
        <ScrollView key={current} style={styles.detail} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.detailBody}>
          {split ? null : (
            <Pressable accessibilityRole="button" onPress={() => setDetailOnly(false)} style={styles.back}>
              <ArrowLeft size={16} color={tw.slate600} />
              <Text style={styles.backText}>
                {t("sca", "tab_personality")}{" "}
                <Text style={styles.backCount}>
                  {keys.indexOf(current) + 1}/{keys.length}
                </Text>
              </Text>
            </Pressable>
          )}
          {renderDetail(current)}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minHeight: 0, flexDirection: "row", overflow: "hidden", borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  listFull: { flex: 1 },
  listSplit: { flexGrow: 0, width: "40%", maxWidth: 320, borderRightWidth: 1, borderRightColor: tw.slate200 },
  items: { gap: 6, padding: 8 },
  other: { paddingHorizontal: 8, paddingTop: 12, paddingBottom: 4, fontFamily: font.bold, fontSize: 12, textTransform: "uppercase", color: tw.slate400 },
  item: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.xl, borderWidth: 1, borderColor: "transparent", paddingHorizontal: 12, paddingVertical: 8 },
  itemOn: { borderColor: tw.blue200, backgroundColor: tw.blue50 },
  number: { height: 28, width: 28, alignItems: "center", justifyContent: "center", borderRadius: radius.full, backgroundColor: tw.slate100 },
  numberOn: { backgroundColor: tw.blue600 },
  numberText: { fontFamily: font.bold, fontSize: 12, color: tw.slate600 },
  numberTextOn: { color: tw.white },
  name: { flex: 1, minWidth: 0, fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: tw.slate900 },
  detail: { flex: 1, minWidth: 0 },
  detailBody: { gap: 12, padding: 12 },
  back: { alignSelf: "flex-start", minHeight: 40, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.xl, paddingHorizontal: 8 },
  backText: { fontFamily: font.semibold, fontSize: 14, color: tw.slate600 },
  backCount: { color: tw.slate400 },
});
