import { useQuery } from "@tanstack/react-query";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ModuleScreen } from "../../components/ModuleScreen";
import { getDashboardStats } from "../../lib/api";
import { t } from "../../lib/strings";
import { color } from "../../lib/theme";

export default function DashboardScreen() {
  const router = useRouter();
  const q = useQuery({ queryKey: ["sca-dashboard"], queryFn: getDashboardStats });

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
            <View style={styles.grid}>
              <StatCard label={t.dashSmart} value={q.data?.totalSmart ?? 0} onPress={() => router.navigate("/(app)/smart")} />
              <StatCard label={t.dashSource} value={q.data?.totalSource ?? 0} onPress={() => router.navigate("/(app)/sources")} />
              <StatCard label={t.dashNew7d} value={q.data?.new7d ?? 0} />
              <StatCard label={t.dashMissingPhone} value={q.data?.missingPhone ?? 0} />
              <StatCard
                label={t.dashMeetingsToday}
                value={q.data?.meetingsToday ?? 0}
                onPress={() => router.navigate("/(app)/meetings")}
              />
              <StatCard label={t.dashThreads} value={q.data?.openThreads ?? 0} onPress={() => router.navigate("/(app)/messages")} />
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>{t.dashUpcoming}</Text>
                <Pressable onPress={() => router.navigate("/(app)/meetings")}>
                  <Text style={styles.link}>{t.navMeetings}</Text>
                </Pressable>
              </View>
              {(q.data?.upcomingMeetings ?? []).length === 0 ? (
                <Text style={styles.empty}>{t.dashNoUpcoming}</Text>
              ) : (
                (q.data?.upcomingMeetings ?? []).map((item) => (
                  <Pressable key={item.id} style={styles.row} onPress={() => router.navigate("/(app)/meetings")}>
                    <Text style={styles.rowTitle}>{item.title || "Cuộc hẹn"}</Text>
                    <Text style={styles.rowMeta}>{new Date(item.startsAt).toLocaleString("vi-VN")}</Text>
                    {item.dossierName ? <Text style={styles.rowPerson}>{item.dossierName}</Text> : null}
                  </Pressable>
                ))
              )}
            </View>
          </ScrollView>
        )}
      </ModuleScreen>
    </SafeAreaView>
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
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 24 },
  err: { color: color.danger, textAlign: "center" },
  retry: { backgroundColor: color.leaf, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12 },
  retryText: { color: color.white, fontWeight: "700" },
  body: { paddingBottom: 24 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, padding: 16 },
  card: {
    width: "47%",
    flexGrow: 1,
    minWidth: 140,
    backgroundColor: color.leafSoft,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: color.leafBorder,
    padding: 16,
  },
  value: { fontSize: 28, fontWeight: "800", color: color.leafText },
  label: { marginTop: 6, fontSize: 13, fontWeight: "600", color: color.muted },
  section: { paddingHorizontal: 16, gap: 8 },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: color.leafText },
  link: { fontSize: 13, fontWeight: "700", color: color.leaf },
  empty: { color: color.muted, fontSize: 13, paddingVertical: 8 },
  row: {
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 14,
    padding: 12,
    backgroundColor: color.white,
  },
  rowTitle: { fontSize: 15, fontWeight: "700", color: color.text },
  rowMeta: { marginTop: 4, fontSize: 12, color: color.muted },
  rowPerson: { marginTop: 4, fontSize: 12, fontWeight: "700", color: color.leafText },
});
