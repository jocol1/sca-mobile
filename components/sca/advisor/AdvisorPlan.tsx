import { Bookmark, BookmarkCheck, Sparkles } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import type { ScaAdvisorPlanBody } from "@/lib/sca/core/advisorCounsel";
import type { ScaAdvisor } from "@/lib/sca/core/advisors";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { parchment } from "@/lib/sca/theme";
import { AdvisorButton, AdvisorSeal, AdvisorUnfurl, advisorStyles } from "./theme";

function PlanList({ title, items, mark }: { title: string; items: string[]; mark: string }) {
  if (items.length === 0) return null;
  return (
    <View style={advisorStyles.box}>
      <View style={styles.listHead}>
        <AdvisorSeal mark={mark} size={24} textSize={9} />
        <Text accessibilityRole="header" style={advisorStyles.heading}>
          {title}
        </Text>
      </View>
      {items.map((item) => (
        <View key={item} style={styles.item}>
          <View style={styles.dot} />
          <Text style={[advisorStyles.text, styles.grow]}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

/** "Gợi ý hành động từ X": write the final plan from the 5 steps + notes, then show it. */
export function AdvisorPlan({
  advisor,
  titleName,
  plan,
  onWrite,
  writing,
  canWrite,
  onSave,
  saving,
  saved,
}: {
  advisor: ScaAdvisor;
  titleName?: string;
  plan: ScaAdvisorPlanBody | null;
  onWrite: () => void;
  writing: boolean;
  canWrite: boolean;
  onSave?: () => void;
  saving?: boolean;
  saved?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.scroll}>
      <View style={styles.head}>
        <AdvisorSeal mark="Kế" size={44} textSize={14} />
        <View style={styles.grow}>
          <Text accessibilityRole="header" style={advisorStyles.title}>
            {t("sca", "advisorActionTitle").replace("{name}", titleName ?? advisor.name)}
          </Text>
          <Text style={advisorStyles.muted}>{t("sca", "advisorActionHint")}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <AdvisorButton kind="bronze" Icon={Sparkles} busy={writing} disabled={!canWrite} label={t("sca", writing ? "advisorWriting" : "advisorWrite")} onPress={onWrite} />
        {onSave ? <AdvisorButton Icon={saved ? BookmarkCheck : Bookmark} busy={saving} disabled={!plan || saved} label={t("sca", saved ? "advisorSaved" : "advisorSave")} onPress={onSave} /> : null}
      </View>
      {plan ? (
        <AdvisorUnfurl watch={plan.summary} style={styles.plan}>
          {plan.summary ? (
            <View style={advisorStyles.box}>
              <Text accessibilityRole="header" style={advisorStyles.heading}>
                {t("sca", "advisorPlanSummary")}
              </Text>
              <Text style={advisorStyles.text}>{plan.summary}</Text>
            </View>
          ) : null}
          <PlanList title={t("sca", "advisorPlanApproach")} items={plan.approach} mark="Thế" />
          <PlanList title={t("sca", "advisorPlanTalk")} items={plan.talkPoints} mark="Nói" />
          <PlanList title={t("sca", "advisorPlanAvoid")} items={plan.avoid} mark="Kỵ" />
          <PlanList title={t("sca", "advisorPlanNext")} items={plan.nextQuestions} mark="Hỏi" />
        </AdvisorUnfurl>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  /** `scrollFrame`: the two rods of a hanging scroll. */
  scroll: { borderRadius: 4, borderTopWidth: 7, borderBottomWidth: 7, borderColor: parchment.bronze, backgroundColor: parchment.panel, paddingHorizontal: 12, paddingVertical: 16, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  actions: { gap: 8 },
  plan: { gap: 8 },
  listHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  item: { flexDirection: "row", gap: 8 },
  dot: { marginTop: 10, height: 6, width: 6, borderRadius: 3, backgroundColor: parchment.seal },
});
