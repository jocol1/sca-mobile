import { CheckCircle2, Search, Sparkles } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { ScaAdvisorPick } from "@/lib/sca/core/advisorCounsel";
import { SCA_ADVISORS, searchAdvisors, type ScaAdvisorId } from "@/lib/sca/core/advisors";
import { advisorText } from "@/lib/sca/core/advisorsEn";
import { useScaTr } from "@/lib/sca/i18n/useScaTr";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, parchment } from "@/lib/sca/theme";
import { AdvisorAvatar } from "./AdvisorAvatar";
import { AdvisorButton, ink } from "./theme";

type AdvisorPickerProps = {
  /** One id, or the council's several. */
  selected: ScaAdvisorId | ScaAdvisorId[];
  onSelect: (id: ScaAdvisorId) => void;
  picks: ScaAdvisorPick[];
  onSuggest: () => void;
  suggesting: boolean;
  disabled?: boolean;
  /** Shown beside the page rather than in a sheet. */
  sidebar?: boolean;
};

/** Compact name list of all 12 advisors. */
export function AdvisorPicker({ selected, onSelect, picks, onSuggest, suggesting, disabled, sidebar }: AdvisorPickerProps) {
  const { t } = useTranslation();
  const scaTr = useScaTr();
  const [query, setQuery] = useState("");
  const matched = new Set(searchAdvisors(query).map((advisor) => advisor.id));
  const selectedIds = Array.isArray(selected) ? selected : [selected];

  return (
    <View accessibilityLabel={t("sca", "advisorPick")} style={styles.box}>
      <View style={[styles.head, sidebar && styles.headSide]}>
        {sidebar ? <Text style={styles.heading}>{t("sca", "advisorPick")}</Text> : null}
        <AdvisorButton kind="bronze" Icon={Sparkles} busy={suggesting} disabled={disabled} label={t("sca", suggesting ? "advisorSuggesting" : "advisorSuggest")} onPress={onSuggest} />
        <View style={styles.search}>
          <Search size={14} color={parchment.muted} />
          <TextInput value={query} onChangeText={setQuery} placeholder={t("sca", "advisorSearch")} placeholderTextColor={parchment.muted} accessibilityLabel={t("sca", "advisorSearch")} style={styles.input} />
        </View>
      </View>
      <View style={styles.list}>
        {SCA_ADVISORS.map((advisor) => {
          const active = selectedIds.includes(advisor.id);
          const reason = picks.find((pick) => pick.advisorId === advisor.id)?.reason;
          return (
            <Pressable
              key={advisor.id}
              accessibilityRole="button"
              accessibilityLabel={reason ? `${advisor.name} — ${reason}` : advisor.name}
              accessibilityState={{ selected: active, disabled }}
              aria-selected={active}
              disabled={disabled}
              onPress={() => onSelect(advisor.id)}
              style={[styles.row, active && styles.rowOn, !matched.has(advisor.id) && styles.miss, disabled && styles.off]}
            >
              <AdvisorAvatar advisor={advisor} size="sm" round />
              <View style={styles.rowText}>
                <Text numberOfLines={1} style={[styles.name, active && styles.nameOn]}>
                  {advisor.name}
                </Text>
                {/* A suggested advisor says why, since a phone has no hover. */}
                <Text numberOfLines={reason ? 3 : 1} style={styles.lens}>
                  {reason ?? advisorText(advisor, scaTr).lens}
                </Text>
              </View>
              {reason ? <Sparkles size={14} color={parchment.seal} /> : null}
              {active ? <CheckCircle2 size={16} color={parchment.seal} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: parchment.bg, borderRadius: 4 },
  head: { gap: 8, padding: 8 },
  headSide: { borderBottomWidth: 1, borderBottomColor: ink.line, padding: 12 },
  heading: { fontFamily: font.bodyBold, fontSize: 14, color: parchment.ink },
  search: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, borderRadius: 4, borderWidth: 1, borderColor: ink.cardLine, backgroundColor: parchment.card, paddingHorizontal: 10 },
  input: { flex: 1, minWidth: 0, height: 42, padding: 0, fontFamily: font.body, fontSize: 16, color: parchment.ink },
  list: { gap: 2, padding: 4 },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 4, borderLeftWidth: 2, borderLeftColor: "transparent", paddingHorizontal: 8, paddingVertical: 6 },
  rowOn: { borderLeftColor: parchment.seal, backgroundColor: ink.tint },
  miss: { opacity: 0.35 },
  off: { opacity: 0.6 },
  rowText: { flex: 1, minWidth: 0 },
  name: { fontFamily: font.body, fontSize: 14, lineHeight: 20, color: parchment.ink },
  nameOn: { fontFamily: font.bodySemibold, color: parchment.sealDark },
  lens: { fontFamily: font.body, fontSize: 11, lineHeight: 16, color: parchment.muted },
});
