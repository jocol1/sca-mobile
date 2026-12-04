import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { HistoryBoard } from "./HistoryBoard";
import { UpcomingMeetings } from "./UpcomingMeetings";

/** Under the relationship chart: upcoming meetings first, then our contact history. */
export function HistoryPane({
  values,
  saving,
  dossierId,
  strategyValue,
  onAddMilestone,
  onReplace,
  onAppend,
  onRemove,
  onMoveToEvent,
}: {
  values: string[];
  saving?: boolean;
  dossierId: string;
  strategyValue?: string;
  onAddMilestone: () => void;
  onReplace: (index: number, value: string) => void;
  onAppend: (value: string) => void;
  onRemove: (index: number) => void;
  onMoveToEvent?: (index: number) => void;
}) {
  const { t } = useTranslation();
  const [pane, setPane] = useState<"upcoming" | "history">("upcoming");

  return (
    <View style={styles.pane}>
      <View accessibilityRole="tablist" accessibilityLabel={t("sca", "historyBoardTitle")} style={styles.switch}>
        {(["upcoming", "history"] as const).map((id) => (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: pane === id }} aria-selected={pane === id} onPress={() => setPane(id)} style={[styles.option, pane === id && styles.optionOn]}>
            <Text style={[styles.optionText, pane === id && styles.optionTextOn]}>{t("sca", id === "upcoming" ? "historyUpcoming" : "historyBoardTitle")}</Text>
          </Pressable>
        ))}
      </View>
      {pane === "upcoming" ? (
        <UpcomingMeetings dossierId={dossierId} strategyValue={strategyValue} />
      ) : (
        <HistoryBoard values={values} saving={saving} onAddMilestone={onAddMilestone} onReplace={onReplace} onAppend={onAppend} onRemove={onRemove} onMoveToEvent={onMoveToEvent} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pane: { gap: 12 },
  switch: { alignSelf: "flex-start", flexDirection: "row", borderRadius: radius.full, backgroundColor: tw.slate100, padding: 2 },
  option: { minHeight: 40, justifyContent: "center", borderRadius: radius.full, paddingHorizontal: 16 },
  optionOn: { backgroundColor: tw.white },
  optionText: { fontFamily: font.semibold, fontSize: 14, color: tw.slate500 },
  optionTextOn: { color: tw.blue800 },
});
