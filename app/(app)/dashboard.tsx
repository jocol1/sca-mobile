import { useQuery } from "@tanstack/react-query";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ModuleScreen } from "../../components/ModuleScreen";
import { getDashboardStats } from "../../lib/api";
import { useScaLayout } from "../../lib/layout";
import { t } from "../../lib/strings";
import { color } from "../../lib/theme";

export default function DashboardScreen() {
  const router = useRouter();
  const { tablet } = useScaLayout();
  const q = useQuery({ queryKey: ["sca-dashboard"], queryFn: getDashboardStats });

  const total = (q.data?.totalSmart ?? 0) + (q.data?.totalSource ?? 0);
  const today = q.data?.todayMeetings ?? [];
  const upcoming = q.data?.upcomingMeetings ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ModuleScreen title={t.dashTitle} subtitle={t.dashSubtitle}>
        {q.isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={color.leaf} />
          </View>
        ) : q.isError ? (
          <View style={styles.center}>
            <Text style={styles.err}>{q.error.message}</Text>
            <Pressable onPress={() => void q.refetch()} style={styles.retry}>
              <Text style={styles.retryText}>{t.retry}</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <View style={[styles.kpiRow, tablet && styles.kpiRowTablet]}>
              <StatChip
                label={t.dashTotal}
                value={total}
                onPress={() => router.navigate("/(app)/sources")}
                wide={tablet}
              />
              <StatChip
                label={t.dashNew7d}
                value={q.data?.new7d ?? 0}
                onPress={() => router.navigate("/(app)/sources")}
                wide={tablet}
              />
              <StatChip
                label={t.dashMissingPhone}
                value={q.data?.missingPhone ?? 0}
                onPress={() => router.navigate("/(app)/smart")}
                wide={tablet}
              />
            </View>

            <View style={[styles.grid, tablet && styles.gridTablet]}>
              <StatCard label={t.dashSource} value={q.data?.totalSource ?? 0} onPress={() => router.navigate("/(app)/sources")} />
              <StatCard label={t.dashSmart} value={q.data?.totalSmart ?? 0} onPress={() => router.navigate("/(app)/smart")} />
              <StatCard
                label={t.dashMeetingsToday}
                value={q.data?.meetingsToday ?? 0}
                onPress={() => router.navigate("/(app)/meetings")}
              />
              <StatCard label={t.dashThreads} value={q.data?.openThreads ?? 0} onPress={() => router.navigate("/(app)/messages")} />
            </View>

            <View style={[styles.section, tablet && styles.sectionTablet]}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>{t.dashActions}</Text>
                <Pressable onPress={() => router.push("/chat-ai")}>
                  <Text style={styles.link}>Chat AI</Text>
                </Pressable>
              </View>
              <ActionRow
                label={t.dashMissingPhone}
                value={q.data?.missingPhone ?? 0}
                onPress={() => router.navigate("/(app)/smart")}
              />
              <ActionRow
                label={t.dashNeedPrep}
                value={q.data?.needPrep ?? 0}
                onPress={() => router.navigate("/(app)/smart")}
              />
              <ActionRow
                label={t.dashSource}
                value={q.data?.totalSource ?? 0}
                hint="Còn ở danh bạ thô"
                onPress={() => router.navigate("/(app)/sources")}
              />
              <ActionRow
                label={t.dashThreads}
                value={q.data?.openThreads ?? 0}
                onPress={() => router.navigate("/(app)/messages")}
              />
            </View>

            <View style={[styles.section, tablet && styles.sectionTablet]}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>{t.dashToday}</Text>
                <Pressable onPress={() => router.navigate("/(app)/meetings")}>
                  <Text style={styles.link}>{t.navMeetings}</Text>
                </Pressable>
              </View>
              {today.length === 0 ? (
                <Text style={styles.empty}>{t.dashTodayEmpty}</Text>
              ) : (
                today.map((item) => (
                  <View key={item.id} style={styles.row}>
                    <Pressable style={{ flex: 1, gap: 2 }} onPress={() => router.navigate("/(app)/meetings")}>
                      <Text style={styles.rowTitle}>{item.title || "Cuộc hẹn"}</Text>
                      <Text style={styles.rowMeta}>{new Date(item.startsAt).toLocaleString("vi-VN")}</Text>
                      {item.dossierName ? <Text style={styles.rowPerson}>{item.dossierName}</Text> : null}
                    </Pressable>
                    <View style={styles.rowActions}>
                      <Pressable style={styles.miniBtn} onPress={() => router.navigate("/(app)/meetings")}>
                        <Text style={styles.miniBtnText}>{t.dashPrepCta}</Text>
                      </Pressable>
                      {item.dossierId ? (
                        <Pressable style={styles.miniBtnGhost} onPress={() => router.push(`/person/${item.dossierId}`)}>
                          <Text style={styles.miniBtnGhostText}>{t.dashOpenPerson}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                ))
              )}
            </View>

            {upcoming.length > 0 && today.length === 0 ? (
              <View style={[styles.section, tablet && styles.sectionTablet]}>
                <Text style={styles.sectionTitle}>Sắp tới</Text>
                {upcoming.slice(0, 3).map((item) => (
                  <Pressable key={item.id} style={styles.row} onPress={() => router.navigate("/(app)/meetings")}>
                    <Text style={styles.rowTitle}>{item.title || "Cuộc hẹn"}</Text>
                    <Text style={styles.rowMeta}>{new Date(item.startsAt).toLocaleString("vi-VN")}</Text>
                    {item.dossierName ? <Text style={styles.rowPerson}>{item.dossierName}</Text> : null}
                  </Pressable>
                ))}
              </View>
            ) : null}
          </ScrollView>
        )}
      </ModuleScreen>
    </SafeAreaView>
  );
}

function ActionRow({
  label,
  value,
  hint,
  onPress,
}: {
  label: string;
  value: number;
  hint?: string;
  onPress: () => void;
}) {
  if (!value) return null;
  return (
    <Pressable style={styles.action} onPress={onPress}>
      <View style={{ flex: 1 }}>
        <Text style={styles.actionLabel}>{label}</Text>
        {hint ? <Text style={styles.actionHint}>{hint}</Text> : null}
      </View>
      <Text style={styles.actionValue}>{value}</Text>
    </Pressable>
  );
}

function StatChip({
  label,
  value,
  onPress,
  wide,
}: {
  label: string;
  value: number;
  onPress?: () => void;
  wide?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, wide && styles.chipWide]} disabled={!onPress}>
      <Text style={styles.chipValue}>{value}</Text>
      <Text style={styles.chipLabel}>{label}</Text>
    </Pressable>
  );
}

function StatCard({ label, value, onPress }: { label: string; value: number; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.card} disabled={!onPress}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { padding: 16, gap: 16, paddingBottom: 40 },
  center: { padding: 32, alignItems: "center", gap: 10 },
  err: { color: color.danger, textAlign: "center" },
  retry: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: color.leafSoft },
  retryText: { color: color.leafText, fontWeight: "700" },
  kpiRow: { flexDirection: "row", gap: 10 },
  kpiRowTablet: { maxWidth: 720, alignSelf: "center", width: "100%" },
  chip: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.leafBorder,
    backgroundColor: color.leafSofter,
    paddingVertical: 14,
    paddingHorizontal: 12,
    gap: 4,
    minHeight: 78,
  },
  chipWide: { minHeight: 84 },
  chipValue: { fontSize: 24, fontWeight: "800", color: color.leafText },
  chipLabel: { fontSize: 13, color: color.muted, fontWeight: "600", lineHeight: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  gridTablet: { maxWidth: 720, alignSelf: "center", width: "100%" },
  card: {
    width: "47%",
    flexGrow: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    padding: 16,
    gap: 6,
    minHeight: 88,
  },
  value: { fontSize: 26, fontWeight: "800", color: color.text },
  label: { fontSize: 13, color: color.muted, fontWeight: "600", lineHeight: 18 },
  section: { gap: 10 },
  sectionTablet: { maxWidth: 720, alignSelf: "center", width: "100%" },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: color.text },
  link: { fontSize: 14, fontWeight: "700", color: color.leaf },
  empty: { fontSize: 14, color: color.muted, paddingVertical: 10, lineHeight: 20 },
  row: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: color.slate200,
    padding: 14,
    gap: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  rowTitle: { fontSize: 16, fontWeight: "700", color: color.text },
  rowMeta: { fontSize: 13, color: color.muted },
  rowPerson: { fontSize: 13, color: color.leafText, fontWeight: "600" },
  rowActions: { gap: 8 },
  miniBtn: {
    borderRadius: 999,
    backgroundColor: color.leaf,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: "center",
  },
  miniBtnText: { fontSize: 12, fontWeight: "800", color: color.white },
  miniBtnGhost: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.leafBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: "center",
  },
  miniBtnGhostText: { fontSize: 12, fontWeight: "700", color: color.leafText },
  action: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#f1d4a0",
    backgroundColor: "#fff8eb",
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
    minHeight: 56,
  },
  actionLabel: { fontSize: 15, fontWeight: "700", color: color.text },
  actionHint: { fontSize: 13, color: color.muted, marginTop: 2 },
  actionValue: { fontSize: 20, fontWeight: "800", color: color.amber },
});
