import AsyncStorage from "@react-native-async-storage/async-storage";
import { ArrowLeft, ListFilter, MessageSquareQuote, Search } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { useMentionSplit } from "@/hooks/sca/useMentionSplit";
import type { useScaNetworkNotes } from "@/hooks/sca/useScaNetworkNotes";
import type { ScaInlineRow } from "@/lib/sca/core/inlineEdit";
import { networkPersonKey } from "@/lib/sca/core/networkNotes";
import { dossierHeadline, dossierMeta } from "@/lib/sca/core/person";
import { allPowerNames, POWER_SLOT_KEYS, splitPersonEntry, type PowerSlotKey } from "@/lib/sca/core/powerMap";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaFieldKey } from "@/lib/sca/types";
import { AddMentionPanel, MentionSourceEditor, PromoteMention } from "./MentionTools";
import { PersonNotes } from "./PersonNotes";
import { Initials, SLOT_FILL, type PowerMapContacts } from "./shared";

/** Wide enough for list + detail side by side; narrower shows one of them at a time. */
const SPLIT_MIN_WIDTH = 680;
const LIST_MIN = 240;
const DETAIL_MIN = 320;
const LIST_DEFAULT = 352;
const WIDTH_KEY = "sca-people-list-width";

/** Selection key of the "add a mentioned person" entry (never a person's key: those are lower-case names). */
const MENTIONED = "__mentioned";

type Current = {
  name: string;
  slot?: PowerSlotKey;
  detail?: string;
  title?: string;
  headline?: string;
  company?: string;
  sector?: string;
  phone?: string;
  full?: string;
  row?: ScaInlineRow;
};

/** Drag the divider to give the list or the detail more room; the width is remembered on this device. */
function useListWidth(boxWidth: number) {
  const [listWidth, setListWidth] = useState(LIST_DEFAULT);
  const from = useSharedValue(LIST_DEFAULT);
  useEffect(() => {
    AsyncStorage.getItem(WIDTH_KEY).then(
      (stored) => {
        const value = Number(stored);
        if (Number.isFinite(value) && value >= LIST_MIN) setListWidth(value);
      },
      () => undefined,
    );
  }, []);
  const shown = Math.max(LIST_MIN, Math.min(listWidth, boxWidth - DETAIL_MIN));
  const handle = useMemo(() => {
    const clamp = (next: number) => Math.round(Math.max(LIST_MIN, Math.min(next, boxWidth - DETAIL_MIN)));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        from.set(shown);
      },
      onPanResponderMove: (_, gesture) => setListWidth(clamp(from.get() + gesture.dx)),
      onPanResponderRelease: (_, gesture) => {
        AsyncStorage.setItem(WIDTH_KEY, String(clamp(from.get() + gesture.dx))).catch(() => undefined);
      },
    });
  }, [boxWidth, from, shown]);
  return { shown, panHandlers: handle.panHandlers };
}

/**
 * "Người được nhắc" (a view inside Mạng lưới quan hệ): the people on this contact's network as a searchable list, the
 * chosen person's details and notes beside it. People only mentioned in notes follow as their own group.
 */
export function PowerResources({
  notes,
  fields,
  contacts,
  mentionRows,
  onSaveMention,
  onAddMention,
  onPromoteMention,
}: {
  notes: ReturnType<typeof useScaNetworkNotes>;
  fields: { key: ScaFieldKey; value: string }[];
  contacts?: PowerMapContacts;
  /** The people mentioned about this contact; each is a sentence ("Tên: chức vụ, điều đã biết"). */
  mentionRows: ScaInlineRow[];
  /** Change a mentioned person's sentence (an empty value drops it). */
  onSaveMention: (row: ScaInlineRow, value: string) => Promise<boolean>;
  onAddMention: (value: string) => Promise<boolean>;
  /** Move a mentioned person onto the network under a role; entry is "Tên - điều đã biết". */
  onPromoteMention: (row: ScaInlineRow, slot: PowerSlotKey, entry: string) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [onLayout, boxWidth] = useContainerWidth();
  const split = boxWidth >= SPLIT_MIN_WIDTH;
  const { shown: listWidth, panHandlers } = useListWidth(boxWidth);
  const [selected, setSelected] = useState<string | null>(null);
  const [detailOnly, setDetailOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [slotFilter, setSlotFilter] = useState<PowerSlotKey | "">("");

  // "A Cảnh (Nguyễn Thắng Cảnh), quê Đà Nẵng, …": one person; the name is the first piece, the rest is what was said.
  const people = allPowerNames(fields).map((person) => {
    const { name, said } = splitPersonEntry(person.name);
    return { name, slot: person.slot, said, detail: said || undefined };
  });
  const mentionItems = mentionRows.filter((row) => row.value.trim());
  // AI reads each sentence: a short name for the list and heading, the rest as a readable note.
  const splitOf = useMentionSplit(mentionItems.map((row) => row.value.trim()));
  const mentions = mentionItems.map((row) => {
    const text = row.value.trim();
    const parts = splitOf(text);
    return { ...parts, headline: [parts.title, parts.company].filter(Boolean).join(" · "), full: text, row };
  });
  const mentionKey = (name: string) => `m:${networkPersonKey(name)}`;

  const folded = (value: string) => value.normalize("NFC").toLowerCase();
  const needle = folded(query.trim());
  const visible = people.filter((person) => {
    if (slotFilter && person.slot !== slotFilter) return false;
    if (!needle) return true;
    const known = contacts?.find(person.name);
    const meta = known ? dossierMeta(known) : null;
    return folded(`${person.name} ${person.said} ${meta?.company ?? ""} ${meta?.title ?? ""}`).includes(needle);
  });
  const visibleMentions = mentions.filter((item) => !slotFilter && (!needle || folded(item.full).includes(needle)));
  // What the detail shows: the add box, one mentioned person (no role on the map), or someone on the network.
  const onMentions = selected === MENTIONED || (people.length === 0 && mentions.length === 0);
  const pickedMention = mentions.find((item) => mentionKey(item.name) === selected);
  const current: Current | undefined = onMentions ? undefined : (pickedMention ?? people.find((person) => networkPersonKey(person.name) === selected) ?? visible[0] ?? people[0] ?? mentions[0]);

  const choose = (key: string) => {
    setSelected(key);
    setDetailOnly(true);
  };
  const chip = (label: string, on: boolean, onPress: () => void) => (
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );

  const showList = split || !detailOnly;
  const showDetail = split || detailOnly;

  return (
    <View onLayout={onLayout} style={styles.root}>
      {showList ? (
        <View style={[styles.list, split ? { width: listWidth } : styles.listFull]}>
          <View style={styles.tools}>
            <View style={styles.search}>
              <Search size={16} color={tw.slate400} />
              <TextInput value={query} onChangeText={setQuery} placeholder={t("sca", "resSearch")} placeholderTextColor={tw.slate400} accessibilityLabel={t("sca", "resSearch")} style={styles.input} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("sca", "resFilter")}
              accessibilityState={{ selected: filterOpen || Boolean(slotFilter) }}
              aria-pressed={filterOpen || Boolean(slotFilter)}
              onPress={() => setFilterOpen(!filterOpen)}
              style={[styles.filter, (filterOpen || Boolean(slotFilter)) && styles.filterOn]}
            >
              <ListFilter size={16} color={filterOpen || slotFilter ? tw.blue700 : tw.slate500} />
            </Pressable>
          </View>
          {filterOpen ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow} contentContainerStyle={styles.chips}>
              {chip(t("sca", "powerFilterAll"), !slotFilter, () => setSlotFilter(""))}
              {POWER_SLOT_KEYS.map((slot) => chip(t("sca", `powerSlot_${slot}`), slotFilter === slot, () => setSlotFilter(slot)))}
            </ScrollView>
          ) : null}
          <ScrollView accessibilityLabel={t("sca", "field_mentioned")} style={styles.fill} keyboardShouldPersistTaps="handled">
            {people.length > 0 ? <Text style={styles.group}>{t("sca", "resGroupNetwork").replace("{n}", String(people.length))}</Text> : null}
            {people.length > 0 && visible.length === 0 ? <Text style={styles.noMatch}>{t("sca", "resNoMatch")}</Text> : null}
            {visible.map((person) => {
              const key = networkPersonKey(person.name);
              const known = contacts?.find(person.name);
              const active = split && current?.slot !== undefined && key === networkPersonKey(current.name);
              const headline = known ? dossierHeadline(known) : person.name;
              const company = notes.noteFor(person.name)?.company || (known ? dossierMeta(known).company : "") || person.said;
              const tone = SLOT_FILL[person.slot];
              return (
                <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => choose(key)} style={[styles.row, active && styles.rowOn]}>
                  <Initials name={headline} size={40} />
                  <View style={styles.grow}>
                    <Text numberOfLines={1} style={styles.rowName}>
                      {headline}
                    </Text>
                    {company ? (
                      <Text numberOfLines={1} style={styles.rowSub}>
                        {company}
                      </Text>
                    ) : null}
                  </View>
                  <Text numberOfLines={1} style={[styles.role, { backgroundColor: tone.fill, color: tone.text }]}>
                    {t("sca", `powerSlot_${person.slot}`)}
                  </Text>
                </Pressable>
              );
            })}
            <Text style={styles.group}>{t("sca", "resGroupMentioned").replace("{n}", String(mentions.length))}</Text>
            {visibleMentions.map((item, index) => {
              const key = mentionKey(item.name);
              const active = split && current !== undefined && current.slot === undefined && mentionKey(current.name) === key;
              const detail = item.headline || item.detail;
              return (
                <Pressable key={`${key}-${index}`} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => choose(key)} style={[styles.row, active && styles.rowOn]}>
                  <Initials name={item.name} size={40} />
                  <View style={styles.grow}>
                    <Text numberOfLines={1} style={styles.rowName}>
                      {item.name}
                    </Text>
                    {detail ? (
                      <Text numberOfLines={1} style={styles.rowSub}>
                        {detail}
                      </Text>
                    ) : null}
                  </View>
                  <Text numberOfLines={1} style={[styles.role, styles.roleMentioned]}>
                    {t("sca", "resMentionedChip")}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable accessibilityRole="button" accessibilityState={{ selected: split && onMentions }} onPress={() => choose(MENTIONED)} style={[styles.row, split && onMentions && styles.rowOn]}>
              <View style={styles.addIcon}>
                <MessageSquareQuote size={16} color={tw.slate500} />
              </View>
              <Text style={styles.addText}>{t("sca", "resAddMentioned")}</Text>
            </Pressable>
          </ScrollView>
          <Text style={styles.total}>{t("sca", "powerTotal").replace("{n}", String(people.length + mentions.length))}</Text>
        </View>
      ) : null}

      {split ? (
        <View accessibilityLabel={t("sca", "resResize")} {...panHandlers} style={styles.divider}>
          <View style={styles.grip} />
        </View>
      ) : null}

      {showDetail ? (
        <ScrollView style={styles.fill} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.detail}>
          {split ? null : (
            <Pressable accessibilityRole="button" onPress={() => setDetailOnly(false)} style={styles.back}>
              <ArrowLeft size={16} color={tw.slate600} />
              <Text style={styles.backText}>{t("sca", "field_mentioned")}</Text>
            </Pressable>
          )}
          {onMentions ? (
            <AddMentionPanel
              onAdd={async (value) => {
                const ok = await onAddMention(value);
                if (ok) {
                  setSelected(null);
                  setDetailOnly(false);
                }
                return ok;
              }}
            />
          ) : current ? (
            <>
              {notes.available ? null : <Text style={styles.missing}>{t("sca", "resMissing")}</Text>}
              {current.row && current.full ? (
                <View style={styles.mentionTools}>
                  <MentionSourceEditor key={current.full} row={current.row} text={current.full} onSave={onSaveMention} />
                  <PromoteMention
                    key={`promote-${current.full}`}
                    onPromote={async (slot) => {
                      const said = [current.headline, current.detail].filter(Boolean).join(", ");
                      const ok = await onPromoteMention(current.row!, slot, said ? `${current.name} - ${said}` : current.name);
                      if (ok) setSelected(networkPersonKey(current.name));
                      return ok;
                    }}
                  />
                </View>
              ) : null}
              <PersonNotes
                key={networkPersonKey(current.name)}
                name={current.name}
                slot={current.slot}
                detail={current.detail}
                // What the sentence says about them fills the empty "Thông tin" fields (never over what was typed).
                suggest={current.slot ? undefined : { company: current.company ?? "", title: current.title ?? "", sector: current.sector ?? "", phone: current.phone ?? "" }}
                ready={!notes.loading}
                dossier={contacts?.find(current.name)}
                saved={notes.noteFor(current.name)}
                readOnly={!notes.available}
                contacts={contacts}
                onSave={notes.save}
              />
            </>
          ) : null}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, flexDirection: "row", backgroundColor: tw.white },
  fill: { flex: 1, minHeight: 0, minWidth: 0 },
  grow: { flex: 1, minWidth: 0 },
  list: { minHeight: 0 },
  listFull: { flex: 1 },
  tools: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingTop: 8 },
  search: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, height: 44, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, paddingHorizontal: 10 },
  input: { flex: 1, minWidth: 0, height: 42, padding: 0, fontFamily: font.regular, fontSize: 16, color: tw.slate900 },
  filter: { height: 44, width: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white },
  filterOn: { borderColor: tw.blue100, backgroundColor: tw.blue50 },
  chipsRow: { flexGrow: 0 },
  chips: { gap: 6, paddingHorizontal: 12, paddingTop: 8 },
  chip: { minHeight: 40, justifyContent: "center", borderRadius: radius.full, backgroundColor: tw.slate100, paddingHorizontal: 12 },
  chipOn: { backgroundColor: tw.slate800 },
  chipText: { fontFamily: font.semibold, fontSize: 12, color: tw.slate600 },
  chipTextOn: { color: tw.white },
  group: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4, fontFamily: font.bold, fontSize: 11, textTransform: "uppercase", color: tw.slate500 },
  noMatch: { paddingHorizontal: 12, paddingVertical: 24, textAlign: "center", fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: tw.slate100, paddingHorizontal: 12, paddingVertical: 8 },
  rowOn: { backgroundColor: tw.slate50 },
  rowName: { fontFamily: font.bold, fontSize: 15, color: tw.slate900 },
  rowSub: { marginTop: 2, fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  role: { maxWidth: 112, overflow: "hidden", borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 4, fontFamily: font.semibold, fontSize: 11 },
  roleMentioned: { backgroundColor: tw.slate100, color: tw.slate600 },
  addIcon: { height: 40, width: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: tw.slate100 },
  addText: { flex: 1, minWidth: 0, fontFamily: font.semibold, fontSize: 14, color: tw.blue700 },
  total: { paddingHorizontal: 16, paddingVertical: 12, fontFamily: font.medium, fontSize: 12, color: tw.slate500 },
  divider: { width: 16, alignItems: "center", justifyContent: "center", backgroundColor: tw.slate100 },
  grip: { height: 32, width: 4, borderRadius: radius.full, backgroundColor: tw.slate200 },
  detail: { gap: 12, padding: 16 },
  back: { alignSelf: "flex-start", minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.xl, paddingHorizontal: 8 },
  backText: { fontFamily: font.semibold, fontSize: 14, color: tw.slate600 },
  missing: { borderRadius: radius.xl, backgroundColor: tw.amber50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: "#92400e" },
  mentionTools: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 8 },
});
