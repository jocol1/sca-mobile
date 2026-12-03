import { StyleSheet, Text, View } from "react-native";
import { CounselPane } from "./tabs/CounselPane";
import { HistoryPane } from "./tabs/HistoryPane";
import { LibraryPane } from "./tabs/LibraryPane";
import { MotivePane } from "./tabs/MotivePane";
import { PersonalityPane } from "./tabs/PersonalityPane";
import { ProfilePane } from "./tabs/ProfilePane";
import { RelationsPane } from "./tabs/RelationsPane";
import { StrategyPane } from "./tabs/StrategyPane";
import { t } from "../lib/strings";
import { color } from "../lib/theme";
import type { ScaDossier, ScaTabId } from "../lib/types";

export function TabPane({ tab, dossier }: { tab: ScaTabId; dossier: ScaDossier }) {
  switch (tab) {
    case "profile":
      return <ProfilePane dossier={dossier} />;
    case "personality":
      return <PersonalityPane dossier={dossier} />;
    case "motive":
      return <MotivePane dossier={dossier} />;
    case "relations":
      return <RelationsPane dossier={dossier} />;
    case "history":
      return <HistoryPane dossier={dossier} />;
    case "strategy":
      return <StrategyPane dossier={dossier} />;
    case "counsel":
      return <CounselPane dossier={dossier} />;
    case "library":
      return <LibraryPane dossier={dossier} />;
    default:
      return (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{t.emptyTab}</Text>
        </View>
      );
  }
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  emptyTitle: { fontSize: 14, color: color.muted, textAlign: "center" },
});
