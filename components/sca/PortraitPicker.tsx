import { Check, ChevronDown, Info, Sparkles } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  applyPortraitGuess,
  figuresForRole,
  PORTRAIT_GROUPS,
  PORTRAIT_ROLES,
  portraitSourceKey,
  readPortrait,
  writePortrait,
  type PortraitLabelSet,
  type PortraitRoleId,
  type ScaPortrait,
} from "@/lib/sca/core/portrait";
import { roleText } from "@/lib/sca/core/portraitEn";
import { useScaTr } from "@/lib/sca/i18n/useScaTr";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaButton } from "./ScaButton";
import { ScaSheet } from "./ScaSheet";
import { ScaTextInput } from "./ScaTextInput";

type PortraitPickerProps = {
  value: string;
  hintText: string;
  onClose: () => void;
  onSave: (next: string) => void;
};

/** Mounted per opening, so the draft always starts from what is saved. */
export function PortraitPicker({ value, hintText, onClose, onSave }: PortraitPickerProps) {
  const { t } = useTranslation();
  const scaTr = useScaTr();
  const [draft, setDraft] = useState<ScaPortrait>(() => readPortrait(value));
  const [roleCustom, setRoleCustom] = useState(() => {
    const saved = readPortrait(value);
    return !saved.role && Boolean(saved.customRole);
  });
  const [guessNote, setGuessNote] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [tab, setTab] = useState<PortraitLabelSet>(() => (readPortrait(value).labelSet === "business" ? "business" : "history"));
  const [menu, setMenu] = useState<"role" | "figure" | null>(null);

  const figures = figuresForRole(draft.role);
  const usingCustomFigure = draft.figure === "custom" || (!draft.figure && Boolean(draft.customFigure));
  const canSave = Boolean(draft.role || draft.customRole.trim());

  function pickRole(raw: string) {
    setMenu(null);
    if (raw === "custom") {
      setRoleCustom(true);
      setDraft({ ...draft, role: "", figure: "", customFigure: "", source: "self" });
      return;
    }
    setRoleCustom(false);
    const role = raw as PortraitRoleId;
    const first = figuresForRole(role)[0];
    setDraft({
      ...draft,
      role,
      labelSet: tab,
      customRole: "",
      figure: first?.id ?? "",
      customFigure: "",
      trait: draft.trait.trim() || PORTRAIT_ROLES[role].hint,
      source: "self",
    });
  }

  function pickFigure(next: string) {
    setMenu(null);
    setDraft(next === "custom" ? { ...draft, figure: "custom", source: "self" } : { ...draft, figure: next, customFigure: "", source: "self" });
  }

  function chooseTab(next: PortraitLabelSet) {
    setTab(next);
    setDraft((current) => ({ ...current, labelSet: next }));
  }

  function applyGuess() {
    const { portrait, matched } = applyPortraitGuess(draft, hintText);
    setRoleCustom(false);
    setGuessNote(matched ? t("sca", "portraitGuessOk") : t("sca", "portraitGuessFallback"));
    setDraft(portrait);
    onSave(writePortrait(portrait));
  }

  function save(source: ScaPortrait["source"], pinned: boolean) {
    onSave(writePortrait({ ...draft, source, pinned }));
    onClose();
  }

  const picked = !roleCustom && draft.role ? roleText(draft.role, scaTr, tab) : null;
  const figureName = usingCustomFigure ? t("sca", "portraitCustomFigure") : figures.find((item) => item.id === draft.figure)?.name;

  const select = (id: "role" | "figure", label: string, body: ReactNode) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: menu === id }} onPress={() => setMenu(menu === id ? null : id)} style={styles.select}>
      <View style={styles.selectText}>{body}</View>
      <ChevronDown size={16} color={tw.slate400} />
    </Pressable>
  );

  const option = (key: string, on: boolean, label: string, hint: string | null, press: () => void) => (
    <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={press} style={[styles.option, on && styles.optionOn]}>
      <View style={styles.selectText}>
        <Text style={[styles.optionLabel, on && styles.optionLabelOn]}>{label}</Text>
        {hint ? <Text style={styles.optionHint}>{hint}</Text> : null}
      </View>
      {on ? <Check size={16} color={tw.blue700} /> : null}
    </Pressable>
  );

  return (
    <ScaSheet
      open
      onClose={onClose}
      title={t("sca", "portraitPick")}
      titleAside={
        <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "portraitRulesTitle")} accessibilityState={{ expanded: rulesOpen }} onPress={() => setRulesOpen((next) => !next)} style={styles.info}>
          <Info size={16} color={tw.slate400} />
        </Pressable>
      }
    >
      <View style={styles.body}>
        {rulesOpen ? (
          <View style={styles.rules}>
            <Text style={styles.rulesTitle}>{t("sca", "portraitRulesTitle")}</Text>
            {(["portraitRuleSelf", "portraitRuleAi", "portraitRuleConfirmed"] as const).map((key) => (
              <Text key={key} style={styles.rulesLine}>
                • {t("sca", key)}
              </Text>
            ))}
          </View>
        ) : null}
        {canSave ? <Text style={styles.sourceTag}>{t("sca", portraitSourceKey(draft))}</Text> : null}
        <View style={styles.tabs}>
          {(["history", "business"] as const).map((id) => (
            <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: tab === id }} onPress={() => chooseTab(id)} style={[styles.tab, tab === id && styles.tabOn]}>
              <Text style={[styles.tabText, tab === id && styles.tabTextOn]}>{t("sca", id === "history" ? "portraitTabHistory" : "portraitTabBusiness")}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>{t("sca", "portraitRole")}</Text>
        {select(
          "role",
          t("sca", "portraitRole"),
          picked ? (
            <>
              <Text style={styles.optionLabel}>{picked.label}</Text>
              <Text style={styles.optionHint}>{picked.hint}</Text>
            </>
          ) : (
            <Text style={roleCustom ? styles.optionLabel : styles.placeholder}>{t("sca", roleCustom ? "portraitCustomRole" : "portraitRolePick")}</Text>
          ),
        )}
        {menu === "role" ? (
          <View style={styles.menu}>
            {PORTRAIT_GROUPS.map((group) => (
              <View key={group.id}>
                <Text style={styles.group}>
                  {group.n}. {t("sca", `portraitGroup_${group.id}`)}
                </Text>
                {group.roles.map((role) => {
                  const text = roleText(role.id, scaTr, tab);
                  return option(role.id, !roleCustom && draft.role === role.id, text.label, text.hint, () => pickRole(role.id));
                })}
              </View>
            ))}
            {option("custom", roleCustom, t("sca", "portraitCustomRole"), null, () => pickRole("custom"))}
          </View>
        ) : null}
        {roleCustom ? (
          <ScaTextInput
            accessibilityLabel={t("sca", "portraitCustomRole")}
            value={draft.customRole}
            onChangeText={(next) => setDraft({ ...draft, customRole: next, source: "self" })}
            placeholder={t("sca", "portraitCustomRolePh")}
            maxLength={40}
          />
        ) : null}

        <Text style={styles.label}>{t("sca", "portraitFigure")}</Text>
        {select(
          "figure",
          t("sca", "portraitFigure"),
          <Text style={figureName ? styles.optionLabel : styles.placeholder}>{figureName ?? t("sca", "portraitFigurePick")}</Text>,
        )}
        {menu === "figure" ? (
          <View style={styles.menu}>
            {figures.map((item) => option(item.id, draft.figure === item.id, item.name, null, () => pickFigure(item.id)))}
            {option("custom", usingCustomFigure, t("sca", "portraitCustomFigure"), null, () => pickFigure("custom"))}
          </View>
        ) : null}
        {usingCustomFigure ? (
          <ScaTextInput
            accessibilityLabel={t("sca", "portraitCustomFigure")}
            value={draft.customFigure}
            onChangeText={(next) => setDraft({ ...draft, figure: "custom", customFigure: next, source: "self" })}
            placeholder={t("sca", "portraitCustomFigurePh")}
            maxLength={40}
          />
        ) : null}

        <Text style={styles.label}>{t("sca", "portraitTrait")}</Text>
        <ScaTextInput
          accessibilityLabel={t("sca", "portraitTrait")}
          value={draft.trait}
          onChangeText={(next) => setDraft({ ...draft, trait: next })}
          placeholder={draft.role ? roleText(draft.role, scaTr, tab).hint : t("sca", "portraitTraitPh")}
          maxLength={40}
        />

        <ScaButton kind="ghost" Icon={Sparkles} label={t("sca", "portraitAiSuggest")} onPress={applyGuess} />
        {guessNote ? <Text style={styles.guess}>{guessNote}</Text> : null}

        <View style={styles.actions}>
          {draft.source === "ai" && !draft.pinned ? (
            <ScaButton label={t("sca", "portraitConfirm")} disabled={!canSave} onPress={() => save("confirmed", true)} />
          ) : (
            <ScaButton label={t("sca", "portraitSave")} disabled={!canSave} onPress={() => save("self", true)} />
          )}
        </View>
      </View>
    </ScaSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 10, paddingBottom: 8 },
  info: { height: 32, width: 32, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  rules: { borderRadius: radius.xl, backgroundColor: tw.slate50, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  rulesTitle: { fontFamily: font.semibold, fontSize: 12, color: tw.slate800 },
  rulesLine: { fontFamily: font.regular, fontSize: 12, lineHeight: 20, color: tw.slate600 },
  sourceTag: { fontFamily: font.semibold, fontSize: 12, color: tw.slate600 },
  tabs: { flexDirection: "row", gap: 4, borderRadius: radius.xl, backgroundColor: tw.slate100, padding: 4 },
  tab: { flex: 1, minHeight: 36, alignItems: "center", justifyContent: "center", borderRadius: radius.lg },
  tabOn: { backgroundColor: tw.white },
  tabText: { fontFamily: font.medium, fontSize: 14, color: tw.slate500 },
  tabTextOn: { fontFamily: font.semibold, color: tw.slate900 },
  label: { fontFamily: font.medium, fontSize: 14, color: tw.slate700 },
  select: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, paddingHorizontal: 14, paddingVertical: 8 },
  selectText: { flex: 1, minWidth: 0 },
  placeholder: { fontFamily: font.regular, fontSize: 14, color: tw.slate400 },
  menu: { borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, paddingVertical: 4 },
  group: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4, fontFamily: font.semibold, fontSize: 11, textTransform: "uppercase", color: tw.slate400 },
  option: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  optionOn: { backgroundColor: tw.blue50 },
  optionLabel: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: tw.slate900 },
  optionLabelOn: { fontFamily: font.semibold, color: tw.blue800 },
  optionHint: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: tw.slate500 },
  guess: { fontFamily: font.regular, fontSize: 14, color: "#3730a3" },
  actions: { flexDirection: "row", justifyContent: "flex-end" },
});
