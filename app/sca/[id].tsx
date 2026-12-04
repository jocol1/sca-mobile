import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { ModuleRail } from "@/components/ModuleRail";
import { SavedDossier } from "@/components/sca/SavedDossier";
import { ScaButton } from "@/components/sca/ScaButton";
import { ScaScreenHeader } from "@/components/sca/ScaScreenHeader";
import { useScaDossierList } from "@/hooks/sca/useScaDossierList";
import { useAuth } from "@/lib/auth";
import { useScaLayout } from "@/lib/layout";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { tw } from "@/lib/sca/theme";

/** Web `/sca?id=`, the saved phase of `ScaWorkspace`. */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready } = useAuth();
  const { ipad } = useScaLayout();
  if (!ready) return <View style={styles.screen} />;
  if (!session) return <Redirect href="/login" />;
  return (
    <View style={styles.split}>
      {ipad ? <ModuleRail /> : null}
      <View style={styles.screen}>
        <Person key={id} id={id} />
      </View>
    </View>
  );
}

function Person({ id }: { id: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const list = useScaDossierList();
  const dossier = list.data?.find((item) => item.id === id);
  const goList = () => (router.canGoBack() ? router.back() : router.replace("/smart"));

  if (dossier) return <SavedDossier dossier={dossier} onBack={goList} />;
  // Gone (demoted, deleted) or never there: the list is where the web lands too.
  if (list.data) return <Redirect href="/smart" />;
  return (
    <View style={styles.screen}>
      <ScaScreenHeader title="" onBack={goList} />
      <View style={styles.state}>
        {list.isError ? <ScaButton kind="ghost" label={t("sca", "retry")} onPress={() => void list.refetch()} /> : <ActivityIndicator color={tw.blue700} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  split: { flex: 1, flexDirection: "row", backgroundColor: tw.white },
  screen: { flex: 1, backgroundColor: tw.pane },
  state: { flex: 1, alignItems: "center", justifyContent: "center" },
});
