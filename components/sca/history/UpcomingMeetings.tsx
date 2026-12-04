import { CalendarClock, ClipboardList, MapPin } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useDossierUpcoming } from "@/hooks/sca/useDossierUpcoming";
import { readStrategyPlan } from "@/lib/sca/core/strategyPlan";
import { upcomingPlanActions } from "@/lib/sca/core/upcomingMeetings";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";

const whenFmt = new Intl.DateTimeFormat("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Calendar events already booked with this person, plus open tasks from Chiến lược.
 * The web also creates and edits events here; that waits for the meeting screen (T6.16).
 */
export function UpcomingMeetings({ dossierId, strategyValue }: { dossierId: string; strategyValue?: string }) {
  const { t } = useTranslation();
  const { events, isLoading } = useDossierUpcoming(dossierId);
  const planItems = upcomingPlanActions(readStrategyPlan(strategyValue ?? "").actions);
  const total = events.length + planItems.length;

  return (
    <View style={styles.box}>
      <View style={styles.header}>
        <CalendarClock size={20} color={tw.sky600} />
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
          {t("sca", "historyUpcoming")}
        </Text>
        {total > 0 ? <Text style={styles.count}>{total}</Text> : null}
      </View>
      <View style={styles.body}>
        {isLoading && planItems.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="small" color={tw.slate500} />
            <Text style={styles.muted}>{t("sca", "historyUpcomingLoading")}</Text>
          </View>
        ) : total === 0 ? (
          <View style={styles.center}>
            <Text style={styles.muted}>{t("sca", "historyUpcomingEmptyNoCreate")}</Text>
          </View>
        ) : (
          <>
            {events.map((event) => (
              <View key={event.id} style={styles.item}>
                <Text style={styles.itemTitle}>{event.title || t("sca", "historyKind_meet")}</Text>
                <Text style={styles.itemWhen}>{whenFmt.format(new Date(event.start_time))}</Text>
                {event.location ? (
                  <View style={styles.row}>
                    <MapPin size={14} color={tw.slate500} />
                    <Text style={styles.itemWhen}>{event.location}</Text>
                  </View>
                ) : null}
              </View>
            ))}
            {planItems.map((item) => {
              const Icon = item.kind === "event" ? CalendarClock : ClipboardList;
              return (
                <View key={item.id} style={styles.item}>
                  <View style={styles.row}>
                    <Icon size={16} color={tw.sky600} />
                    <Text style={[styles.itemTitle, styles.flex]}>{item.title}</Text>
                    <Text style={styles.tag}>{t("sca", item.kind === "event" ? "strategyKindEvent" : "historyUpcomingTask")}</Text>
                  </View>
                  <Text style={styles.itemWhen}>{item.date || t("sca", "historyUpcomingNoDate")}</Text>
                </View>
              );
            })}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  header: { flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: tw.slate100, padding: 14 },
  title: { flexShrink: 1, fontFamily: font.semibold, fontSize: 16, color: tw.slate900 },
  count: { overflow: "hidden", borderRadius: radius.full, backgroundColor: tw.sky100, paddingHorizontal: 8, paddingVertical: 2, fontFamily: font.semibold, fontSize: 12, color: tw.sky800 },
  body: { padding: 14, gap: 8 },
  center: { minHeight: 140, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16 },
  muted: { maxWidth: 360, textAlign: "center", fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: tw.slate500 },
  item: { borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate100, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  flex: { flex: 1, minWidth: 0 },
  itemTitle: { fontFamily: font.semibold, fontSize: 15, color: tw.slate900 },
  itemWhen: { fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  tag: { overflow: "hidden", borderRadius: radius.full, backgroundColor: tw.slate100, paddingHorizontal: 8, paddingVertical: 2, fontFamily: font.semibold, fontSize: 11, color: tw.slate600 },
});
