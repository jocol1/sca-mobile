import { Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SCA_VALUE_MAX } from "@/lib/sca/constants";
import { dossierHeadline, dossierMatchesQuery, dossierMeta, dossierSubtitle, findDossierByName } from "@/lib/sca/core/person";
import type { PowerSlotKey } from "@/lib/sca/core/powerMap";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaDossier } from "@/lib/sca/types";
import { ScaTextInput } from "../ScaTextInput";
import { Initials, SLOT_FILL, type PowerMapContacts } from "./shared";

const SUGGEST_MAX = 8;

function nameForMap(dossier: ScaDossier): string {
  return (dossier.fields.find((field) => field.key === "full_name")?.value?.trim() || dossier.displayName).trim();
}

/** One person in the group list: a linked dossier opens read-only; anyone else is an editable name. */
export function PersonRow({
  name,
  index,
  slot,
  draft,
  contacts,
  personLabel,
  onDraft,
  onOpenBasic,
}: {
  name: string;
  index: number;
  slot: PowerSlotKey;
  draft: string[];
  contacts?: PowerMapContacts;
  personLabel: string;
  onDraft: (names: string[]) => void;
  onOpenBasic: (dossier: ScaDossier) => void;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const trimmed = name.trim();
  const dossier = trimmed ? contacts?.find(trimmed) : undefined;
  const tone = SLOT_FILL[slot];
  const headline = dossier ? dossierHeadline(dossier) : trimmed;
  const subtitle = dossier ? dossierSubtitle(dossierMeta(dossier)) : "";
  const setName = (next: string) => onDraft(draft.map((row, rowIndex) => (rowIndex === index ? next : row)));
  const suggestions =
    contacts && picking
      ? (trimmed ? contacts.dossiers.filter((item) => dossierMatchesQuery(item, trimmed)) : contacts.dossiers)
          .filter((item) => !findDossierByName([item], personLabel) && !draft.some((row, rowIndex) => rowIndex !== index && findDossierByName([item], row)))
          .slice(0, SUGGEST_MAX)
      : [];

  const remove = (
    <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "powerRemove")} onPress={() => onDraft(draft.filter((_, rowIndex) => rowIndex !== index))} style={styles.remove}>
      <Trash2 size={16} color={tw.slate400} />
    </Pressable>
  );

  if (dossier) {
    return (
      <View style={styles.known}>
        <Pressable accessibilityRole="button" onPress={() => onOpenBasic(dossier)} style={styles.knownBody}>
          <Initials name={headline} fill="#ecfdf5" color="#065f46" />
          <View style={styles.grow}>
            <Text style={styles.name}>{headline}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            <Text style={[styles.chip, styles.chipKnown]}>{t("sca", "powerFilterKnown")}</Text>
          </View>
        </Pressable>
        {remove}
      </View>
    );
  }

  return (
    <View style={styles.unknown}>
      <View style={styles.row}>
        <Initials name={headline} fill={tone.fill} color={tone.text} />
        <View style={styles.grow}>
          <ScaTextInput
            value={name}
            maxLength={SCA_VALUE_MAX}
            minRows={1}
            accessibilityLabel={`${t("sca", `powerAsk_${slot}`)} ${index + 1}`}
            placeholder={t("sca", "powerPersonPlaceholder")}
            autoComplete="off"
            onFocus={() => setPicking(true)}
            // A tap on a suggestion blurs the box first; wait so the tap still lands.
            onBlur={() => setTimeout(() => setPicking(false), 200)}
            onChangeText={setName}
          />
          {suggestions.length > 0 ? (
            <View style={styles.suggestions}>
              {suggestions.map((item) => {
                const detail = dossierSubtitle(dossierMeta(item));
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => {
                      setName(nameForMap(item));
                      setPicking(false);
                    }}
                    style={styles.suggestion}
                  >
                    <View style={styles.grow}>
                      <Text numberOfLines={1} style={styles.suggestionName}>
                        {dossierHeadline(item)}
                      </Text>
                      {detail ? (
                        <Text numberOfLines={1} style={styles.subtitle}>
                          {detail}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[styles.chip, styles.chipSmart]}>{t("sca", "powerPickSmart")}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      </View>
      <View style={styles.foot}>
        {trimmed ? <Text style={[styles.chip, styles.chipUnknown]}>{t("sca", "powerFilterUnknown")}</Text> : <View />}
        {remove}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  known: { flexDirection: "row", alignItems: "flex-start", gap: 4, borderRadius: radius.x2, borderWidth: 1, borderColor: "#d1fae5", backgroundColor: "#f0fdf9", padding: 4 },
  knownBody: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 6 },
  name: { fontFamily: font.semibold, fontSize: 14, color: tw.slate900 },
  subtitle: { fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  chip: { alignSelf: "flex-start", overflow: "hidden", borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 2, fontFamily: font.semibold, fontSize: 10 },
  chipKnown: { marginTop: 4, backgroundColor: "#ecfdf5", color: "#065f46" },
  chipUnknown: { backgroundColor: tw.amber50, color: "#92400e" },
  chipSmart: { backgroundColor: tw.blue50, color: tw.blue800 },
  unknown: { borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate100, backgroundColor: tw.white, paddingHorizontal: 10, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  suggestions: { marginTop: 4, overflow: "hidden", borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  suggestion: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 6 },
  suggestionName: { fontFamily: font.medium, fontSize: 14, color: tw.slate900 },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingLeft: 44 },
  remove: { height: 44, width: 44, alignItems: "center", justifyContent: "center" },
});
