import { useRef, useState } from "react";
import { Alert, Pressable, Share, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, Share2, Star } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AnalysisScopeSheet } from "../../components/AnalysisScopeSheet";
import { FloatingChatBot } from "../../components/FloatingChatBot";
import { ScreenHeader } from "../../components/ScreenHeader";
import { SectionRail } from "../../components/SectionRail";
import { TabPane } from "../../components/TabPane";
import { TabStrip } from "../../components/TabStrip";
import { useAuth } from "../../lib/auth";
import { listDossiers, setDossierStage, setFavorite } from "../../lib/api";
import { shareDossierText } from "../../lib/contactActions";
import { useScaLayout } from "../../lib/layout";
import { dossierHeadline } from "../../lib/sca/core/person";
import { fieldLabel, t } from "../../lib/strings";
import { fieldsForTab } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import { asCoreDossier, SCA_TAB_IDS, type ScaTabId } from "../../lib/types";

export default function PersonScreen() {
  const { session } = useAuth();
  const { tablet } = useScaLayout();
  const client = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tab, setTab] = useState<ScaTabId>("profile");
  const [analyzeOpen, setAnalyzeOpen] = useState(false);
  const list = useQuery({
    queryKey: ["sca-people-all"],
    queryFn: async () => {
      const [smart, source] = await Promise.all([listDossiers("smart"), listDossiers("source")]);
      return [...smart, ...source];
    },
    enabled: Boolean(session),
  });
  const star = useMutation({
    mutationFn: ({ favorite }: { favorite: boolean }) => setFavorite(String(id), favorite),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
      void client.invalidateQueries({ queryKey: ["sca-sources"] });
    },
  });
  const demote = useMutation({
    mutationFn: () => setDossierStage(String(id), "source"),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["sca-people"] }),
        client.invalidateQueries({ queryKey: ["sca-people-all"] }),
        client.invalidateQueries({ queryKey: ["sca-sources"] }),
        client.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
      router.replace(`/source-contact/${id}`);
    },
  });
  const dossier = (list.data ?? []).find((row) => row.id === id) ?? null;
  const start = useRef<{ x: number; y: number } | null>(null);
  const favorite = dossier?.isFavorite === true;

  function confirmDemote() {
    Alert.alert(t.demoteSource, "Hồ sơ sẽ về Danh bạ thô (Source). Không xóa dữ liệu đã có.", [
      { text: t.close, style: "cancel" },
      {
        text: t.demoteSource,
        style: "destructive",
        onPress: () => demote.mutate(),
      },
    ]);
  }

  if (!session) return <Redirect href="/login" />;

  // Source = danh bạ thô — không vào hồ sơ 8 tab (Hồ sơ nhân vật…).
  if (dossier?.stage === "source") {
    return <Redirect href={`/source-contact/${id}`} />;
  }

  const title = dossier ? dossierHeadline(asCoreDossier(dossier)) : t.contactsTitle;
  const done = dossier
    ? Object.fromEntries(SCA_TAB_IDS.map((tabId) => [tabId, fieldsForTab(dossier, tabId).length]))
    : undefined;

  function onTouchStart(event: GestureResponderEvent) {
    if (tablet) return;
    const touch = event.nativeEvent.touches[0];
    start.current = touch ? { x: touch.pageX, y: touch.pageY } : null;
  }

  function onTouchEnd(event: GestureResponderEvent) {
    if (tablet) return;
    const from = start.current;
    start.current = null;
    const touch = event.nativeEvent.changedTouches[0];
    if (!from || !touch) return;
    const dx = touch.pageX - from.x;
    const dy = touch.pageY - from.y;
    if (Math.abs(dx) <= 80 || Math.abs(dx) <= Math.abs(dy) * 2) return;
    const index = SCA_TAB_IDS.indexOf(tab);
    const next = SCA_TAB_IDS[index + (dx < 0 ? 1 : -1)];
    if (next) setTab(next);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader
        title={title}
        onBack={() => router.replace(dossier?.stage === "source" ? "/(app)/sources" : "/(app)/smart")}
        right={
          dossier ? (
            <>
              <Pressable
                onPress={() => setAnalyzeOpen(true)}
                accessibilityLabel="AI phân tích"
                style={styles.aiBtn}
              >
                <Sparkles size={14} color={color.leafText} />
                <Text style={styles.aiText}>Phân tích</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push(`/smart-input?id=${dossier.id}`)}
                accessibilityLabel={t.smartInputForPerson}
                style={styles.aiBtn}
              >
                <Text style={styles.aiText}>Input</Text>
              </Pressable>
              <Pressable
                onPress={confirmDemote}
                disabled={demote.isPending}
                accessibilityLabel={t.demoteSource}
                style={styles.demoteBtn}
              >
                <Text style={styles.demoteText}>Sources</Text>
              </Pressable>
              <Pressable
                onPress={() => star.mutate({ favorite: !favorite })}
                accessibilityLabel={favorite ? t.favoriteRemove : t.favoriteAdd}
                style={styles.headBtn}
              >
                <Star size={18} color={favorite ? color.amber : color.slate600} fill={favorite ? color.amber : "transparent"} />
              </Pressable>
              <Pressable
                onPress={() => void Share.share({ message: shareDossierText(dossier, fieldLabel) })}
                accessibilityLabel={t.shareContact}
                style={styles.headBtn}
              >
                <Share2 size={18} color={color.slate600} />
              </Pressable>
            </>
          ) : null
        }
      />
      {tablet ? null : <TabStrip active={tab} onChange={setTab} done={done} />}
      <View style={[styles.body, tablet && styles.bodyTablet]}>
        {tablet ? <SectionRail active={tab} onChange={setTab} done={done} /> : null}
        <View style={[styles.pane, tablet && styles.paneTablet]} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {dossier ? (
            <TabPane key={`${dossier.id}-${tab}`} tab={tab} dossier={dossier} />
          ) : (
            <Text style={styles.hint}>{list.isLoading ? t.saving : t.loadError}</Text>
          )}
        </View>
      </View>
      {dossier ? (
        <AnalysisScopeSheet
          open={analyzeOpen}
          dossier={dossier}
          onClose={() => setAnalyzeOpen(false)}
          onOpenCounsel={() => setTab("counsel")}
        />
      ) : null}
      {dossier ? <FloatingChatBot key={dossier.id} dossier={dossier} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { flex: 1, flexDirection: "row", backgroundColor: color.white },
  bodyTablet: { backgroundColor: color.pane },
  pane: { flex: 1, backgroundColor: color.white },
  paneTablet: { backgroundColor: color.pane },
  hint: { fontSize: 14, color: color.muted, textAlign: "center", padding: 24 },
  headBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  demoteBtn: {
    borderRadius: 999,
    backgroundColor: color.leafSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 2,
  },
  demoteText: { fontSize: 11, fontWeight: "800", color: color.leafText },
  aiBtn: {
    borderRadius: 999,
    backgroundColor: color.leafSofter,
    borderWidth: 1,
    borderColor: color.leafBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  aiText: { fontSize: 11, fontWeight: "800", color: color.leafText },
});
