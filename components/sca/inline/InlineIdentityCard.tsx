import { Award, Briefcase, Building2, Cake, Check, Contact, Crown, Lightbulb, MapPin, Phone, Signature, Tag, User, UserPlus, X, type LucideIcon } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { SCA_VALUE_MAX } from "@/lib/sca/constants";
import { readSourceKey } from "@/lib/sca/core/fromDirectory";
import { SCA_QUICK_SECTORS } from "@/lib/sca/core/quickAdd";
import { suggestionText } from "@/lib/sca/fieldSuggestionsEn";
import { useScaTr } from "@/lib/sca/i18n/useScaTr";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaDossier, ScaFieldKey } from "@/lib/sca/types";
import { IconAction } from "../IconAction";
import { ScaTextInput } from "../ScaTextInput";
import { PhoneFromSource } from "./PhoneFromSource";

type InlineIdentityCardProps = {
  dossier: ScaDossier;
  saving: boolean;
  onSave: (values: Partial<Record<ScaFieldKey, string>>) => Promise<boolean>;
};

const valueOf = (dossier: ScaDossier, key: ScaFieldKey) => dossier.fields.find((field) => field.key === key)?.value ?? "";
const splitSectors = (value: string) => value.split(/\s*[,;]\s*/).map((item) => item.trim()).filter(Boolean);
const LONG_KEYS: ScaFieldKey[] = ["experience", "capability", "achievement"];

const LABEL: Partial<Record<ScaFieldKey, string>> = {
  full_name: "profileRealName",
  company: "quickAddCompany",
  introducer: "quickAddIntroducer",
  sector: "profileSector",
};

type FactDef = { key: ScaFieldKey; Icon: LucideIcon; wide?: boolean };

const FACTS: FactDef[] = [
  { key: "alias", Icon: Signature },
  { key: "full_name", Icon: User },
  { key: "phone", Icon: Phone },
  { key: "birth_date", Icon: Cake },
  { key: "company", Icon: Building2 },
  { key: "title", Icon: Briefcase },
  { key: "introducer", Icon: UserPlus },
  { key: "sector", Icon: Tag },
  { key: "hometown", Icon: MapPin },
  { key: "position", Icon: Crown },
  { key: "experience", Icon: Award, wide: true },
  { key: "capability", Icon: Lightbulb, wide: true },
  { key: "achievement", Icon: Award, wide: true },
];

/**
 * "Thông tin cơ bản", edited in place. The web also saves when the user clicks outside the editor; here a changed
 * value is saved when another row is opened or the screen is left.
 */
export function InlineIdentityCard({ dossier, saving, onSave }: InlineIdentityCardProps) {
  const { t } = useTranslation();
  const scaTr = useScaTr();
  const [onLayout, width] = useContainerWidth();
  const [editingKey, setEditingKey] = useState<ScaFieldKey | null>(null);
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const sourceKey = dossier.sourceKey || readSourceKey(dossier.sourceText);
  const label = (key: ScaFieldKey) => t("sca", LABEL[key] ?? `field_${key}`);
  const changed = editingKey !== null && draft.trim() !== valueOf(dossier, editingKey).trim();

  /** A dossier needs an alias or a real name: blanking the only one left is never written. */
  const blanksIdentity = (key: ScaFieldKey) =>
    (key === "alias" || key === "full_name") && !draft.trim() && !valueOf(dossier, key === "alias" ? "full_name" : "alias").trim();

  /** What to write when the screen goes away with an unsaved edit. */
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    pending.current = editingKey && changed && !blanksIdentity(editingKey) ? () => void onSave({ [editingKey]: draft }) : null;
  });
  useEffect(() => () => pending.current?.(), []);

  function open(key: ScaFieldKey) {
    if (editingKey && changed && !saving) void save(editingKey);
    setDraft(valueOf(dossier, key));
    setHint(null);
    setEditingKey(key);
  }

  function cancel() {
    setEditingKey(null);
    setHint(null);
  }

  async function save(key: ScaFieldKey) {
    if (blanksIdentity(key)) {
      setHint(t("sca", "identityRequired"));
      return;
    }
    if (await onSave({ [key]: draft })) {
      // Opening another row while this one is saving: leave that one open.
      setEditingKey((current) => (current === key ? null : current));
      setHint(null);
    }
  }

  function toggleSector(sector: string) {
    const sectors = splitSectors(draft);
    const next = sectors.includes(sector) ? sectors.filter((item) => item !== sector) : [...sectors, sector];
    setDraft(next.join(", ").slice(0, SCA_VALUE_MAX));
  }

  function editor(key: ScaFieldKey) {
    const sectors = splitSectors(draft);
    return (
      <View style={styles.editor}>
        {key === "sector" ? (
          <View style={styles.chips}>
            {[...new Set([...SCA_QUICK_SECTORS, ...sectors])].map((sector) => {
              const on = sectors.includes(sector);
              return (
                <Pressable key={sector} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => toggleSector(sector)} style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{suggestionText(sector, scaTr)}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <ScaTextInput
            autoFocus
            accessibilityLabel={label(key)}
            value={draft}
            onChangeText={setDraft}
            maxLength={SCA_VALUE_MAX}
            keyboardType={key === "phone" ? "phone-pad" : "default"}
            placeholder={key === "phone" ? "09..." : key === "birth_date" ? t("sca", "birthDatePlaceholder") : undefined}
            minRows={LONG_KEYS.includes(key) ? 2 : undefined}
            returnKeyType={LONG_KEYS.includes(key) ? undefined : "done"}
            onSubmitEditing={LONG_KEYS.includes(key) ? undefined : () => void save(key)}
          />
        )}
        {key === "phone" ? (
          <PhoneFromSource sourceKey={sourceKey} lookupName={valueOf(dossier, "full_name") || valueOf(dossier, "alias")} disabled={saving} onPhone={setDraft} />
        ) : null}
        {hint ? (
          <Text accessibilityRole="alert" style={styles.hint}>
            {hint}
          </Text>
        ) : null}
        <View style={styles.editorActions}>
          <IconAction Icon={X} label={t("sca", "inlineCancel")} onPress={cancel} />
          <IconAction Icon={Check} label={t("sca", "inlineSave")} color={tw.blue700} busy={saving} onPress={() => void save(key)} />
        </View>
      </View>
    );
  }

  // Same breakpoints as `.sca-id-card`: label beside value from 520, two columns from 640.
  const beside = width >= 520;
  const twoColumns = width >= 640;

  return (
    <View onLayout={onLayout} style={styles.card}>
      <View style={styles.heading}>
        <Contact size={16} color={tw.slate400} />
        <Text accessibilityRole="header" style={styles.headingText}>
          {t("sca", "profileInfo")}
        </Text>
      </View>
      <View style={styles.list}>
        {FACTS.map(({ key, Icon, wide }) => {
          const raw = valueOf(dossier, key).trim();
          const display = key === "sector" ? raw.replace(/\s*[,;]\s*/g, " · ") : raw;
          const callable = key === "phone" && Boolean(display);
          return (
            <View key={key} style={[styles.row, twoColumns && !wide ? styles.half : styles.full]}>
              {callable ? (
                <Pressable accessibilityRole="link" accessibilityLabel={`${t("sca", "callPhone")} ${display}`} onPress={() => void Linking.openURL(`tel:${display}`)} hitSlop={14} style={styles.icon}>
                  <Icon size={16} color={tw.blue700} />
                </Pressable>
              ) : (
                <View style={styles.icon}>
                  <Icon size={16} color={tw.slate400} />
                </View>
              )}
              <View style={[styles.cell, beside && styles.cellBeside]}>
                <Text style={[styles.label, beside && styles.labelBeside]}>{label(key)}</Text>
                <View style={beside ? styles.valueBeside : undefined}>
                  {editingKey === key ? (
                    editor(key)
                  ) : (
                    <Pressable accessibilityRole="button" accessibilityLabel={`${label(key)}: ${display || t("sca", "emptyYet")}`} onPress={() => open(key)} hitSlop={6}>
                      <Text style={[styles.value, !display && styles.valueEmpty]}>{display || t("sca", "emptyYet")}</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: tw.slate200, borderRadius: radius.x2, backgroundColor: tw.white, paddingHorizontal: 12, paddingVertical: 10 },
  heading: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  headingText: { fontFamily: font.bold, fontSize: 14, color: tw.slate900 },
  list: { flexDirection: "row", flexWrap: "wrap", columnGap: 24 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8, minHeight: 44, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tw.slate100 },
  full: { width: "100%" },
  half: { flexGrow: 1, flexBasis: "45%" },
  icon: { width: 16, paddingTop: 2 },
  cell: { flex: 1, minWidth: 0, gap: 2 },
  cellBeside: { flexDirection: "row", gap: 8 },
  label: { fontFamily: font.regular, fontSize: 13, lineHeight: 20, color: tw.slate500 },
  labelBeside: { width: 120, fontSize: 14 },
  valueBeside: { flex: 1, minWidth: 0 },
  value: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: tw.slate800 },
  valueEmpty: { fontFamily: font.regular, fontStyle: "italic", color: tw.slate400 },
  editor: { gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { minHeight: 32, justifyContent: "center", borderRadius: radius.full, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 10 },
  chipOn: { borderColor: tw.blue200, backgroundColor: tw.blue50 },
  chipText: { fontFamily: font.medium, fontSize: 12, color: tw.slate700 },
  chipTextOn: { fontFamily: font.semibold, color: tw.blue800 },
  hint: { fontFamily: font.regular, fontSize: 12, color: tw.rose700 },
  editorActions: { flexDirection: "row", justifyContent: "flex-end", gap: 2 },
});
