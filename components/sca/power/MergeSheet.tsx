import { Check } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NetworkMergeTarget } from "@/lib/sca/core/networkMerge";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";

export type MergePerson = { id: string; target: NetworkMergeTarget; label: string; group: "network" | "mentioned" };

function PersonPick({ label, people, value, hideId, onPick }: { label: string; people: MergePerson[]; value: string | null; hideId: string | null; onPick: (id: string) => void }) {
  const { t } = useTranslation();
  const groups = [
    { key: "resGroupNetwork", rows: people.filter((person) => person.group === "network") },
    { key: "resGroupMentioned", rows: people.filter((person) => person.group === "mentioned") },
  ] as const;
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.box}>
        {groups.map((group) =>
          group.rows.length === 0 ? null : (
            <View key={group.key}>
              <Text style={styles.group}>{t("sca", group.key).replace("{n}", String(group.rows.length))}</Text>
              {group.rows.map((person) => {
                const on = value === person.id;
                const hidden = hideId === person.id;
                return (
                  <Pressable
                    key={person.id}
                    accessibilityRole="radio"
                    accessibilityLabel={`${label}: ${person.label}`}
                    accessibilityState={{ checked: on, disabled: hidden }}
                    aria-checked={on}
                    disabled={hidden}
                    onPress={() => onPick(person.id)}
                    style={[styles.row, on && styles.rowOn]}
                  >
                    <Text numberOfLines={1} style={[styles.name, on && styles.nameOn, hidden && styles.nameOff]}>
                      {person.label}
                    </Text>
                    {on ? <Check size={16} color={tw.blue700} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ),
        )}
      </ScrollView>
    </View>
  );
}

/** "Gộp trùng": pick who stays and who is merged into them. */
export function MergeSheet({
  open,
  onClose,
  people,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  people: MergePerson[];
  onConfirm: (keep: NetworkMergeTarget, drop: NetworkMergeTarget) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [keepId, setKeepId] = useState<string | null>(null);
  const [dropId, setDropId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const keep = people.find((person) => person.id === keepId);
  const drop = people.find((person) => person.id === dropId && person.id !== keepId);

  async function confirm() {
    if (!keep || !drop || busy) return;
    setBusy(true);
    const ok = await onConfirm(keep.target, drop.target);
    setBusy(false);
    if (ok) {
      setKeepId(null);
      setDropId(null);
    }
  }

  return (
    <ScaSheet open={open} onClose={onClose} title={t("sca", "resMerge")} description={t("sca", "resMergeHint")}>
      <View style={styles.sheet}>
        <PersonPick label={t("sca", "resMergeKeep")} people={people} value={keepId} hideId={dropId} onPick={setKeepId} />
        <PersonPick label={t("sca", "resMergeDrop")} people={people} value={dropId} hideId={keepId} onPick={setDropId} />
        <View style={styles.actions}>
          <ScaButton kind="ghost" label={t("sca", "inlineCancel")} onPress={onClose} />
          <ScaButton busy={busy} disabled={!keep || !drop} label={t("sca", "resMergeGo")} onPress={() => void confirm()} />
        </View>
      </View>
    </ScaSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: 16 },
  label: { marginBottom: 6, fontFamily: font.semibold, fontSize: 14, color: tw.slate800 },
  box: { maxHeight: 192, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200 },
  group: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4, fontFamily: font.semibold, fontSize: 11, textTransform: "uppercase", color: tw.slate400 },
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 },
  rowOn: { backgroundColor: tw.blue50 },
  name: { flex: 1, minWidth: 0, fontFamily: font.medium, fontSize: 14, color: tw.slate900 },
  nameOn: { fontFamily: font.semibold, color: tw.blue800 },
  nameOff: { color: tw.slate200 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
