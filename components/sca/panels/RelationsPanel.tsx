import { useRouter } from "expo-router";
import { Check, Combine, Ellipsis, Plus, Sparkles, X, type LucideIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { useScaDossierList } from "@/hooks/sca/useScaDossierList";
import { useScaNetworkNotes } from "@/hooks/sca/useScaNetworkNotes";
import { SCA_FIELD_ICONS } from "@/lib/sca/chrome";
import { SCA_FIELD_MAX } from "@/lib/sca/constants";
import { editMentionedAt, mentionedRows } from "@/lib/sca/core/inlineEdit";
import { applyNetworkCleanup, mergeNetworkNotes, mergeNetworkPeople, type NetworkMergeTarget } from "@/lib/sca/core/networkMerge";
import { networkPersonKey, splitMention } from "@/lib/sca/core/networkNotes";
import { matchKnownPerson } from "@/lib/sca/core/person";
import { addNameToPowerSlot, allPowerNames, namesForSlot, POWER_SLOT_EXTRAS, POWER_SLOT_KEYS, writePowerNames, type PowerSlotKey } from "@/lib/sca/core/powerMap";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaFieldKey, ScaSavedField } from "@/lib/sca/types";
import { CleanupSheet, type CleanupCandidate, type CleanupChoice } from "../power/CleanupSheet";
import { MergeSheet, type MergePerson } from "../power/MergeSheet";
import { POWER_VIEW_HOME, PowerCanvas } from "../power/PowerCanvas";
import { PowerResources } from "../power/PowerResources";
import { SLOT_FILL, type PowerMapContacts } from "../power/shared";
import { SlotPanel } from "../power/SlotPanel";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";
import type { PanelProps } from "./types";

/** Slot keys plus the legacy ones they absorb ("above" → approver). */
const MAP_KEYS: ScaFieldKey[] = [...POWER_SLOT_KEYS, ...Object.values(POWER_SLOT_EXTRAS).flat()];

type MapRow = { id: ScaFieldKey; key: ScaFieldKey; value: string };

/** One editable row per map key, valued from the dossier (several saved rows of a key are joined). */
function mapRows(fields: ScaSavedField[]): MapRow[] {
  return MAP_KEYS.map((key) => ({
    id: key,
    key,
    value: fields
      .filter((field) => field.key === key && field.value.trim())
      .map((field) => field.value.trim())
      .join("\n"),
  }));
}

/** Replace every map key in the dossier with the edited rows (blank rows dropped). */
function withMapRows(fields: ScaSavedField[], rows: { key: ScaFieldKey; value: string }[]): ScaSavedField[] {
  const kept = fields.filter((field) => !MAP_KEYS.includes(field.key));
  const added = rows
    .filter((row) => row.value.trim())
    .map((row) => ({ key: row.key, value: row.value.trim(), kind: "fact" as const, excerpt: "" }));
  return [...kept, ...added].slice(0, SCA_FIELD_MAX);
}

/** "Người được nhắc" is every person around this contact, and what they bring. */
const VIEWS = [
  { id: "map", short: "powerViewMapShort", label: "powerViewMap" },
  { id: "people", short: "powerViewPeopleShort", label: "field_mentioned" },
] as const;

/**
 * Tab "Mạng lưới quan hệ": the power map edited in place (tap a role, type names, "Lưu bản đồ") and the list of
 * everyone around this contact.
 */
export function RelationsPanel({ dossier, headline, inline }: PanelProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [onLayout, width] = useContainerWidth();
  const narrow = width < 540;
  const notes = useScaNetworkNotes(dossier.id);
  const dossiers = useScaDossierList().data ?? [];
  const fields = dossier.fields;

  // The map is a draft until "Lưu bản đồ". A save elsewhere brings new data; take it while nothing here is unsaved.
  const saved = mapRows(fields);
  const [draftRows, setDraftRows] = useState<MapRow[] | null>(null);
  const rows = draftRows ?? saved;

  const [view, setView] = useState<"map" | "people">("map");
  const [canvas, setCanvas] = useState(POWER_VIEW_HOME);
  const [full, setFull] = useState(false);
  const [selected, setSelected] = useState<PowerSlotKey | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [cleanup, setCleanup] = useState({ open: false, run: 0 });

  const label = headline.trim() || t("sca", "unnamed");
  const subtitle = [fields.find((field) => field.key === "title")?.value.trim(), fields.find((field) => field.key === "company")?.value.trim()].filter(Boolean).join(" · ");
  const contacts: PowerMapContacts = {
    find: (name) => matchKnownPerson(dossiers, name),
    dossiers,
    onOpen: (other) => {
      setFull(false);
      router.push(`/sca/${other.id}`);
    },
  };
  const mentions = mentionedRows(fields);

  const mergePeople: MergePerson[] = [
    ...allPowerNames(rows).map((person) => ({
      id: `n:${networkPersonKey(person.name)}`,
      target: { kind: "network" as const, name: person.name },
      label: person.name,
      group: "network" as const,
    })),
    ...mentions
      .filter((row) => row.value.trim() && row.index !== null)
      .map((row) => {
        const { name } = splitMention(row.value);
        return {
          id: `m:${row.index}:${row.value}`,
          target: { kind: "mentioned" as const, index: row.index!, value: row.value, name: name || row.value },
          label: name || row.value,
          group: "mentioned" as const,
        };
      }),
  ];
  const canMerge = mergePeople.length >= 2;
  const canCleanup = mergePeople.length >= 1;
  // What the AI reads about each person: their role on the network, or the whole mentioned sentence.
  const slotOf = new Map(allPowerNames(rows).map((person) => [person.name, person.slot]));
  const cleanupPeople: CleanupCandidate[] = mergePeople.map((person) => {
    const slot = person.target.kind === "network" ? slotOf.get(person.target.name) : undefined;
    return {
      target: person.target,
      label: person.label,
      group: person.group,
      detail: person.target.kind === "mentioned" ? person.target.value : slot ? t("sca", `powerSlot_${slot}`) : undefined,
    };
  });

  function closeSlot() {
    setSelected(null);
    setDraft([]);
  }

  // Android's back button closes the open group before leaving the screen.
  useEffect(() => {
    if (!selected) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setSelected(null);
      setDraft([]);
      return true;
    });
    return () => subscription.remove();
  }, [selected]);

  function openSlot(slot: PowerSlotKey, toggle = true) {
    if (toggle && selected === slot) return closeSlot();
    const names = namesForSlot(rows, slot);
    setSelected(slot);
    setDraft(names.length > 0 ? names : [""]);
  }

  function commit(slot: PowerSlotKey, names: string[]) {
    setDraft(names);
    const emptied = new Set<ScaFieldKey>(POWER_SLOT_EXTRAS[slot] ?? []);
    setDraftRows((before) => (before ?? saved).map((row) => (row.key === slot ? { ...row, value: writePowerNames(names) } : emptied.has(row.key) ? { ...row, value: "" } : row)));
  }

  /** One save that already holds the unsaved map edits, so the draft is done with once it lands. */
  async function saveAll(next: ScaSavedField[]) {
    const ok = await inline.save(next);
    if (ok) {
      setDraftRows(null);
      closeSlot();
    }
    return ok;
  }

  /** Carry a dropped person's notes (and mentioned sentence) onto the one kept. */
  async function carryNotes(keep: NetworkMergeTarget, drop: NetworkMergeTarget) {
    const extra = drop.kind === "mentioned" ? drop.value : "";
    const merged = mergeNetworkNotes(keep.name, notes.noteFor(keep.name), notes.noteFor(drop.name), extra);
    if (!merged) return;
    await notes.save(merged.keep);
    if (merged.drop) await notes.save(merged.drop);
  }

  async function applyCleanup(choice: CleanupChoice) {
    const ok = await saveAll(applyNetworkCleanup(withMapRows(fields, rows), choice.merges, choice.junk));
    if (!ok) return false;
    // A failed note copy is shown by the notes hook; the map itself is already saved.
    try {
      for (const group of choice.merges) for (const drop of group.drops) await carryNotes(group.keep, drop);
    } catch {
      return true;
    }
    return true;
  }

  async function confirmMerge(keep: NetworkMergeTarget, drop: NetworkMergeTarget) {
    const ok = await saveAll(mergeNetworkPeople(withMapRows(fields, rows), keep, drop));
    if (!ok) return false;
    try {
      await carryNotes(keep, drop);
    } catch {
      /* shown by the notes hook */
    }
    setMergeOpen(false);
    return true;
  }

  function addTo(slot: PowerSlotKey) {
    setAddOpen(false);
    setView("map");
    openSlot(slot, false);
  }

  const openCleanup = () => setCleanup((current) => ({ open: true, run: current.run + 1 }));

  const moreItem = (Icon: LucideIcon, text: string, color: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        setMoreOpen(false);
        onPress();
      }}
      style={styles.menuItem}
    >
      <Icon size={20} color={color} />
      <Text style={[styles.menuText, { color }]}>{text}</Text>
    </Pressable>
  );

  const body = (
    <View style={[styles.body, !narrow && styles.bodyWide]}>
      <View style={[styles.bar, !narrow && styles.barWide]}>
        <View accessibilityRole="tablist" accessibilityLabel={t("sca", "powerMapTitle")} style={[styles.views, narrow && styles.grow]}>
          {VIEWS.map((item) => {
            const on = view === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                aria-selected={on}
                onPress={() => {
                  setView(item.id);
                  if (item.id === "people") closeSlot();
                }}
                style={[styles.viewTab, narrow && styles.grow, on && styles.viewTabOn]}
              >
                <Text numberOfLines={1} style={[styles.viewText, on && styles.viewTextOn]}>
                  {t("sca", narrow ? item.short : item.label)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {narrow ? (
          <>
            {canCleanup || canMerge ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "powerMore")} onPress={() => setMoreOpen(true)} style={styles.more}>
                <Ellipsis size={20} color={tw.slate600} />
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "powerAddRelation")} onPress={() => setAddOpen(true)} style={styles.addCompact}>
              <Plus size={16} color={tw.white} />
            </Pressable>
          </>
        ) : (
          <View style={styles.actions}>
            {canCleanup ? <ScaButton kind="ghost" Icon={Sparkles} label={t("sca", "cleanupOpen")} onPress={openCleanup} /> : null}
            {canMerge ? <ScaButton kind="ghost" Icon={Combine} label={t("sca", "resMerge")} onPress={() => setMergeOpen(true)} /> : null}
            <ScaButton Icon={Plus} label={t("sca", "powerAddRelation")} onPress={() => setAddOpen(true)} />
          </View>
        )}
      </View>

      {view === "people" ? (
        <PowerResources
          notes={notes}
          fields={rows}
          contacts={contacts}
          mentionRows={mentions.filter((row) => row.value.trim())}
          onSaveMention={(row, value) => inline.save(editMentionedAt(fields, row, value))}
          onAddMention={(value) => inline.save(editMentionedAt(fields, { index: null, value: "" }, value))}
          onPromoteMention={(row, slot, entry) => {
            // One save: drop the mention, add the person to the role (keeping unsaved map edits).
            const without = editMentionedAt(fields, row, "");
            return saveAll(withMapRows(without, addNameToPowerSlot(rows, slot, entry)));
          }}
        />
      ) : (
        <PowerCanvas
          label={label}
          subtitle={subtitle}
          namesFor={(slot) => namesForSlot(rows, slot)}
          selected={selected}
          onSelect={(slot) => (slot ? openSlot(slot) : closeSlot())}
          view={canvas}
          onView={setCanvas}
          full={full}
          onToggleFull={() => setFull((value) => !value)}
          panel={
            selected ? <SlotPanel key={selected} slot={selected} draft={draft} contacts={contacts} personLabel={label} onDraft={(names) => commit(selected, names)} onClose={closeSlot} /> : null
          }
        />
      )}

      {draftRows ? (
        <View style={styles.unsaved}>
          <Text style={styles.unsavedText}>{t("sca", "powerUnsaved")}</Text>
          <ScaButton
            kind="ghost"
            Icon={X}
            label={t("sca", "inlineCancel")}
            onPress={() => {
              setDraftRows(null);
              closeSlot();
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: inline.saving, busy: inline.saving }}
            disabled={inline.saving}
            onPress={() => void inline.save(withMapRows(fields, rows)).then((ok) => ok && setDraftRows(null))}
            style={[styles.save, inline.saving && styles.off]}
          >
            {inline.saving ? <ActivityIndicator size="small" color={tw.white} /> : <Check size={16} color={tw.white} />}
            <Text style={styles.saveText}>{t("sca", "powerSaveMap")}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  const sheets = (
    <>
      <ScaSheet open={addOpen} onClose={() => setAddOpen(false)} title={t("sca", "powerAddRelationPick")} closeOnOutside>
        {POWER_SLOT_KEYS.map((slot) => {
          const Icon = SCA_FIELD_ICONS[slot];
          return (
            <Pressable key={slot} accessibilityRole="button" onPress={() => addTo(slot)} style={styles.menuItem}>
              <View style={[styles.slotIcon, { backgroundColor: SLOT_FILL[slot].fill }]}>{Icon ? <Icon size={16} color={SLOT_FILL[slot].text} /> : null}</View>
              <Text style={styles.menuText}>{t("sca", `powerSlot_${slot}`)}</Text>
            </Pressable>
          );
        })}
      </ScaSheet>
      <ScaSheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t("sca", "powerMore")} closeOnOutside>
        {canCleanup ? moreItem(Sparkles, t("sca", "cleanupOpen"), "#5b21b6", openCleanup) : null}
        {canMerge ? moreItem(Combine, t("sca", "resMerge"), tw.slate800, () => setMergeOpen(true)) : null}
      </ScaSheet>
      {canMerge ? <MergeSheet open={mergeOpen} onClose={() => setMergeOpen(false)} people={mergePeople} onConfirm={confirmMerge} /> : null}
      <CleanupSheet key={cleanup.run} run={cleanup.run} open={cleanup.open} onClose={() => setCleanup((current) => ({ ...current, open: false }))} people={cleanupPeople} onApply={applyCleanup} />
    </>
  );

  return (
    <View onLayout={onLayout} style={styles.page}>
      {full ? (
        <Modal visible animationType="fade" onRequestClose={() => (selected ? closeSlot() : setFull(false))}>
          <GestureHandlerRootView style={[styles.page, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            {body}
            {sheets}
          </GestureHandlerRootView>
        </Modal>
      ) : (
        <>
          {body}
          {sheets}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0, backgroundColor: tw.white },
  grow: { flex: 1, minWidth: 0 },
  body: { flex: 1, minHeight: 0 },
  bodyWide: { gap: 12, padding: 12 },
  bar: { flexDirection: "row", alignItems: "center", gap: 4, borderBottomWidth: 1, borderBottomColor: tw.slate100, paddingHorizontal: 8, paddingVertical: 6 },
  barWide: { justifyContent: "space-between", flexWrap: "wrap", gap: 8, borderBottomWidth: 0, paddingHorizontal: 0, paddingVertical: 0 },
  views: { flexDirection: "row", borderRadius: radius.lg, backgroundColor: tw.slate100, padding: 2 },
  viewTab: { minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: radius.lg, paddingHorizontal: 14 },
  viewTabOn: { backgroundColor: tw.white },
  viewText: { fontFamily: font.semibold, fontSize: 13, color: tw.slate500 },
  viewTextOn: { color: tw.blue800 },
  more: { height: 44, width: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.xl },
  addCompact: { height: 44, width: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.xl, backgroundColor: tw.blue700 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 8 },
  unsaved: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 8, borderTopWidth: 1, borderTopColor: tw.slate100, paddingHorizontal: 12, paddingVertical: 8 },
  unsavedText: { marginRight: "auto", fontFamily: font.medium, fontSize: 12, color: tw.amber700 },
  save: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.lg, backgroundColor: tw.blue700, paddingHorizontal: 12 },
  saveText: { fontFamily: font.semibold, fontSize: 14, color: tw.white },
  off: { opacity: 0.5 },
  menuItem: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.xl, paddingHorizontal: 8 },
  menuText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14, color: tw.slate800 },
  slotIcon: { height: 32, width: 32, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
});
