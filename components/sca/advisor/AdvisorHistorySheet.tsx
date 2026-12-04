import { Trash2 } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ScaAdvisorPlan } from "@/lib/sca/core/advisorCounsel";
import { advisorById } from "@/lib/sca/core/advisors";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, parchment } from "@/lib/sca/theme";
import { ScaSheet } from "../ScaSheet";
import { AdvisorAvatar } from "./AdvisorAvatar";
import { AdvisorButton, advisorStyles, ink } from "./theme";

/** `dateStyle: "short", timeStyle: "short"` of vi-VN, without relying on the phone's Intl data. */
export function advisorTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${date.getDate()}/${date.getMonth() + 1}/${String(date.getFullYear()).slice(2)}`;
}

/** "Lịch sử tham mưu": saved plans of this dossier, newest first; open one back into the tab or delete it. */
export function AdvisorHistorySheet({
  open,
  onClose,
  plans,
  available,
  onOpen,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  plans: ScaAdvisorPlan[];
  available: boolean;
  onOpen: (plan: ScaAdvisorPlan) => void;
  onDelete: (planId: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <ScaSheet open={open} onClose={onClose} title={t("sca", "advisorHistory")} closeOnOutside tone="parchment">
      {!available ? (
        <Text style={styles.missing}>{t("sca", "advisorHistoryMissing")}</Text>
      ) : plans.length === 0 ? (
        <Text style={styles.empty}>{t("sca", "advisorHistoryEmpty")}</Text>
      ) : (
        <View style={styles.list}>
          {plans.map((plan) => {
            const advisor = advisorById(plan.advisorIds[0]);
            if (!advisor) return null;
            const names = plan.mode === "council" ? plan.advisorIds.map((id) => advisorById(id)?.name).filter(Boolean).join(" · ") : advisor.name;
            return (
              <View key={plan.id} style={styles.card}>
                <AdvisorAvatar advisor={advisor} size="sm" />
                <View style={styles.text}>
                  <Text style={styles.name}>
                    {names} <Text style={styles.time}>· {advisorTime(plan.createdAt)}</Text>
                  </Text>
                  <Text numberOfLines={2} style={advisorStyles.muted}>
                    {plan.plan.summary}
                  </Text>
                  <View style={styles.actions}>
                    <AdvisorButton
                      kind="bronze"
                      label={t("sca", "advisorOpen")}
                      onPress={() => {
                        onOpen(plan);
                        onClose();
                      }}
                    />
                    <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "advisorDelete")} onPress={() => onDelete(plan.id)} style={styles.delete}>
                      <Trash2 size={16} color={parchment.bronze} />
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </ScaSheet>
  );
}

const styles = StyleSheet.create({
  missing: { borderRadius: 4, backgroundColor: ink.tint, paddingHorizontal: 12, paddingVertical: 12, fontFamily: font.body, fontSize: 14, color: parchment.sealDark },
  empty: { paddingVertical: 24, textAlign: "center", fontFamily: font.body, fontSize: 14, color: parchment.muted },
  list: { gap: 8 },
  card: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 4, borderWidth: 1, borderColor: ink.cardLine, backgroundColor: parchment.card, padding: 12 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: font.bodySemibold, fontSize: 14, lineHeight: 20, color: parchment.ink },
  time: { fontFamily: font.regular, color: parchment.bronze },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4, marginTop: 6 },
  delete: { height: 44, width: 44, alignItems: "center", justifyContent: "center" },
});
