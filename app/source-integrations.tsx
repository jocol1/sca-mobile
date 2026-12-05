import { Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronRight, FileSpreadsheet, Globe } from "lucide-react-native";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { t } from "../lib/strings";
import { color } from "../lib/theme";

/** Giống trang Tích hợp (/smart-contact/integrations) trên web SCA. */
export default function SourceIntegrationsScreen() {
  const { session, ready } = useAuth();
  if (!ready) return null;
  if (!session) return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={t.sourceIntegrationsTitle} onBack={() => router.back()} />
      <View style={styles.body}>
        <Text style={styles.hint}>{t.sourceIntegrationsHint}</Text>

        <Pressable
          style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
          onPress={() => router.push("/source-google")}
        >
          <View style={styles.tileIcon}>
            <Globe size={22} color="#0f766e" />
          </View>
          <View style={styles.tileBody}>
            <Text style={styles.tileTitle}>{t.sourceGoogle}</Text>
            <Text style={styles.tileSub}>{t.sourceGoogleHint}</Text>
          </View>
          <ChevronRight size={20} color={color.faint} />
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
          onPress={() => router.push({ pathname: "/source-import", params: { kind: "csv" } })}
        >
          <View style={styles.tileIcon}>
            <FileSpreadsheet size={22} color="#0f766e" />
          </View>
          <View style={styles.tileBody}>
            <Text style={styles.tileTitle}>{t.sourceImportFile}</Text>
            <Text style={styles.tileSub}>{t.sourceImportFileHint}</Text>
          </View>
          <ChevronRight size={20} color={color.faint} />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { padding: 16, gap: 12 },
  hint: { fontSize: 14, color: color.muted, lineHeight: 20, marginBottom: 4 },
  tile: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    backgroundColor: color.white,
    padding: 16,
  },
  tilePressed: { borderColor: "#5eead4" },
  tileIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#f0fdfa",
    alignItems: "center",
    justifyContent: "center",
  },
  tileBody: { flex: 1, minWidth: 0 },
  tileTitle: { fontSize: 15, fontWeight: "700", color: "#111827" },
  tileSub: { marginTop: 4, fontSize: 13, color: "#6b7280", lineHeight: 18 },
});
