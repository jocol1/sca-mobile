import { ArrowLeft, Phone, Plus, Search, X } from "lucide-react-native";
import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SCA_FIELD_ICONS } from "@/lib/sca/chrome";
import { SCA_CARD_KEYS } from "@/lib/sca/core/inlineEdit";
import { dossierHeadline, dossierMeta, dossierSubtitle } from "@/lib/sca/core/person";
import { filterPowerGroupRows, powerGroupStats, type PowerGroupFilter } from "@/lib/sca/core/powerGroupPreview";
import type { PowerSlotKey } from "@/lib/sca/core/powerMap";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaDossier } from "@/lib/sca/types";
import { PersonPicker } from "./PersonPicker";
import { PersonRow } from "./PersonRow";
import { Initials, SLOT_FILL, type PowerMapContacts } from "./shared";

const FILTERS: PowerGroupFilter[] = ["all", "known", "unknown"];

/** Read-only "Thông tin cơ bản" of a linked Smart contact, with a way into their dossier. */
function PersonBasic({ dossier, onBack, onOpen }: { dossier: ScaDossier; onBack: () => void; onOpen: () => void }) {
  const { t } = useTranslation();
  const meta = dossierMeta(dossier);
  const headline = dossierHeadline(dossier);
  const subtitle = dossierSubtitle(meta);
  const phone = meta.phone.replace(/[^\d+]/g, "");
  const rows = SCA_CARD_KEYS.map((key) => ({ key, value: dossier.fields.find((field) => field.key === key)?.value?.trim() ?? "" })).filter((row) => row.value);

  return (
    <View style={styles.fill}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "powerBackToList")} onPress={onBack} style={styles.round}>
          <ArrowLeft size={18} color={tw.slate500} />
        </Pressable>
        <View style={styles.grow}>
          <Text numberOfLines={1} style={styles.basicTitle}>
            {t("sca", "quickAddBasic")}
          </Text>
          <Text numberOfLines={1} style={styles.knownText}>
            {t("sca", "powerFilterKnown")}
          </Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.basicBody}>
        <View style={styles.person}>
          <Initials name={headline} size={48} fill="#ecfdf5" color="#065f46" />
          <View style={styles.grow}>
            <Text style={styles.personName}>{headline}</Text>
            {subtitle ? <Text style={styles.personSub}>{subtitle}</Text> : null}
          </View>
        </View>
        {phone ? (
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`tel:${phone}`)} style={styles.call}>
            <Phone size={16} color={tw.blue800} />
            <Text style={styles.callText}>{meta.phone}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onOpen} style={styles.open}>
          <Text style={styles.openText}>{t("sca", "powerOpenContact")}</Text>
        </Pressable>
        {rows.map((row) => (
          <View key={row.key} style={styles.field}>
            <Text style={styles.fieldLabel}>{t("sca", `field_${row.key}`)}</Text>
            <Text style={styles.fieldValue}>{row.value}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/** The people of one role: search, filter, edit names, add one. */
export function SlotPanel({
  slot,
  draft,
  contacts,
  personLabel,
  onDraft,
  onClose,
}: {
  slot: PowerSlotKey;
  draft: string[];
  contacts?: PowerMapContacts;
  personLabel: string;
  onDraft: (names: string[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<PowerGroupFilter>("all");
  const [peek, setPeek] = useState<ScaDossier | null>(null);
  const isKnown = (name: string) => Boolean(contacts?.find(name));
  const stats = powerGroupStats(draft, contacts ? isKnown : undefined);
  const rows = filterPowerGroupRows(draft, query, kind, isKnown);
  const tone = SLOT_FILL[slot];
  const SlotIcon = SCA_FIELD_ICONS[slot];

  if (peek) return <PersonBasic dossier={peek} onBack={() => setPeek(null)} onOpen={() => contacts?.onOpen(peek)} />;

  return (
    <View style={styles.fill}>
      <View style={styles.head}>
        <View style={[styles.slotIcon, { backgroundColor: tone.fill }]}>{SlotIcon ? <SlotIcon size={20} color={tone.text} /> : null}</View>
        <View style={styles.grow}>
          <Text accessibilityRole="header" style={[styles.slotName, { color: tone.text }]}>
            {t("sca", `powerSlot_${slot}`)}
          </Text>
          <Text numberOfLines={1} style={styles.slotDesc}>
            {stats.total} {t("sca", "powerPeople")} · {t("sca", `powerSlotDesc_${slot}`)}
          </Text>
          {contacts && stats.total > 0 ? (
            <Text style={styles.stats}>
              <Text style={styles.knownText}>
                {stats.known} {t("sca", "powerFilterKnown")}
              </Text>
              {" · "}
              <Text style={styles.unknownText}>
                {stats.unknown} {t("sca", "powerFilterUnknown")}
              </Text>
            </Text>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "close")} onPress={onClose} style={[styles.round, styles.roundFill]}>
          <X size={20} color={tw.slate700} />
        </Pressable>
      </View>

      <View style={styles.tools}>
        <View style={styles.search}>
          <Search size={16} color={tw.slate400} />
          <TextInput value={query} onChangeText={setQuery} placeholder={t("sca", "powerSearchGroup")} placeholderTextColor={tw.slate400} accessibilityLabel={t("sca", "powerSearchGroup")} style={styles.input} />
        </View>
        {contacts ? (
          <View style={styles.filters}>
            {FILTERS.map((filter) => {
              const on = kind === filter;
              return (
                <Pressable key={filter} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on} onPress={() => setKind(filter)} style={[styles.filter, on && styles.filterOn]}>
                  <Text style={[styles.filterText, on && styles.filterTextOn]}>{t("sca", filter === "all" ? "powerFilterAll" : filter === "known" ? "powerFilterKnown" : "powerFilterUnknown")}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>

      <ScrollView style={styles.fill} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
        {rows.length === 0 ? <Text style={styles.empty}>{stats.total === 0 ? t("sca", "powerEmpty") : t("sca", "powerNoMatch")}</Text> : null}
        {rows.map((row) => (
          <PersonRow
            key={`${slot}-${row.index}`}
            name={row.name}
            index={row.index}
            slot={slot}
            draft={draft}
            contacts={contacts}
            personLabel={personLabel}
            onDraft={onDraft}
            onOpenBasic={setPeek}
          />
        ))}
      </ScrollView>

      <View style={styles.addBar}>
        <Pressable accessibilityRole="button" onPress={() => onDraft([...draft, ""])} style={styles.add}>
          <Plus size={16} color={tw.blue700} />
          <Text style={styles.addText}>{t("sca", "powerAdd")}</Text>
        </Pressable>
        {contacts ? <PersonPicker dossiers={contacts.dossiers} exclude={personLabel} taken={draft} onPick={(name) => onDraft([...draft.filter((row) => row.trim()), name])} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  grow: { flex: 1, minWidth: 0 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderBottomWidth: 1, borderBottomColor: tw.slate100, paddingHorizontal: 12, paddingVertical: 10 },
  round: { height: 44, width: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  roundFill: { backgroundColor: tw.slate100 },
  slotIcon: { height: 40, width: 40, borderRadius: radius.x2, alignItems: "center", justifyContent: "center" },
  slotName: { fontFamily: font.bold, fontSize: 16, lineHeight: 24 },
  slotDesc: { fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  stats: { fontFamily: font.regular, fontSize: 11, color: tw.slate500 },
  knownText: { fontFamily: font.regular, fontSize: 11, color: "#047857" },
  unknownText: { color: tw.amber700 },
  tools: { gap: 8, borderBottomWidth: 1, borderBottomColor: tw.slate100, paddingHorizontal: 12, paddingVertical: 8 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, paddingHorizontal: 10 },
  input: { flex: 1, minWidth: 0, height: 42, padding: 0, fontFamily: font.regular, fontSize: 16, color: tw.slate800 },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  filter: { minHeight: 40, justifyContent: "center", borderRadius: radius.full, backgroundColor: tw.slate100, paddingHorizontal: 12 },
  filterOn: { backgroundColor: tw.slate900 },
  filterText: { fontFamily: font.semibold, fontSize: 12, color: tw.slate600 },
  filterTextOn: { color: tw.white },
  list: { gap: 8, padding: 12 },
  empty: { fontFamily: font.regular, fontSize: 14, color: tw.slate400 },
  addBar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: tw.slate100, paddingHorizontal: 12, paddingVertical: 8 },
  add: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.xl, paddingHorizontal: 8 },
  addText: { fontFamily: font.semibold, fontSize: 14, color: tw.blue700 },
  basicTitle: { fontFamily: font.semibold, fontSize: 14, color: tw.slate900 },
  basicBody: { gap: 10, padding: 12 },
  person: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  personName: { fontFamily: font.semibold, fontSize: 16, color: tw.slate900 },
  personSub: { marginTop: 4, fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  call: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.xl, backgroundColor: tw.blue50 },
  callText: { fontFamily: font.semibold, fontSize: 14, color: tw.blue800, fontVariant: ["tabular-nums"] },
  open: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200 },
  openText: { fontFamily: font.semibold, fontSize: 14, color: tw.blue700 },
  field: { borderRadius: radius.xl, backgroundColor: tw.slate50, paddingHorizontal: 12, paddingVertical: 8 },
  fieldLabel: { fontFamily: font.semibold, fontSize: 11, color: tw.slate500 },
  fieldValue: { marginTop: 2, fontFamily: font.medium, fontSize: 14, color: tw.slate900 },
});
