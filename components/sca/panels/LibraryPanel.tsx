import { Globe, Plus, Search, Sparkles } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { useScaLibrary } from "@/hooks/sca/useScaLibrary";
import { scaConfirm } from "@/lib/sca/confirm";
import { editFieldAt } from "@/lib/sca/core/inlineEdit";
import { LIBRARY_KINDS, matchesLibraryFilter, type LibraryKind, type ScaLibraryItem } from "@/lib/sca/core/library";
import { dossierMeta } from "@/lib/sca/core/person";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { CheckBox } from "../CheckBox";
import { Chip } from "../history/Chip";
import { KIND_ICON } from "../library/kinds";
import { LibraryAddSheet } from "../library/LibraryAddSheet";
import { LibraryDetail } from "../library/LibraryDetail";
import { LibraryEditSheet } from "../library/LibraryEditSheet";
import { LibraryRow } from "../library/LibraryRow";
import { LibraryWebSheet } from "../library/LibraryWebSheet";
import { PersonEventsBoard } from "../library/PersonEventsBoard";
import { ScaSheet } from "../ScaSheet";
import { AiProposalList } from "../tabs/AiProposalList";
import type { PanelProps } from "./types";

/** List and detail sit side by side only when this tab itself is wide enough. */
const SPLIT_MIN = 720;
/** From here the table has its own kind, source and date columns. */
const COLUMNS_MIN = 640;

type LibraryPanelProps = PanelProps & {
  /** Above 0: open on the life-events pane (after applying a document analysis). */
  eventsFocus: number;
  onAnalyze: (itemIds: string[]) => void;
};

/** "Tài liệu": the person's documents, and the dated events of their life. */
export function LibraryPanel({ dossier, ai, inline, eventsFocus, onAnalyze }: LibraryPanelProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [onLayout, width] = useContainerWidth();
  const lib = useScaLibrary(dossier.id);
  const [pane, setPane] = useState<"docs" | "events">(eventsFocus ? "events" : "docs");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<LibraryKind | "">("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  /** A new key remounts the form fresh each opening. */
  const [add, setAdd] = useState<{ open: boolean; preset: LibraryKind | null; key: number }>({ open: false, preset: null, key: 0 });
  const [webOpen, setWebOpen] = useState(false);
  const [editing, setEditing] = useState<ScaLibraryItem | null>(null);

  const rows = lib.items.filter((item) => matchesLibraryFilter(item, query, kind));
  const counts: Record<"all" | LibraryKind, number> = { all: 0, file: 0, image: 0, link: 0, article: 0, note: 0 };
  for (const item of lib.items) {
    if (!matchesLibraryFilter(item, query, "")) continue;
    counts.all += 1;
    counts[item.kind] += 1;
  }
  const selected = selectedId ? (lib.items.find((item) => item.id === selectedId) ?? null) : null;
  const wide = width >= SPLIT_MIN;
  const split = wide && Boolean(selected);
  const columns = !split && width >= COLUMNS_MIN;
  const visibleIds = rows.map((item) => item.id);
  const allChecked = visibleIds.length > 0 && visibleIds.every((id) => checked.has(id));
  // Rows deleted since they were ticked do not count.
  const picked = [...checked].filter((id) => lib.items.some((item) => item.id === id));

  const events = dossier.fields.map((field, index) => ({ field, index })).filter(({ field }) => field.key === "life_event");
  const proposals = ai.analysis?.proposals ?? [];
  const eventProposals = proposals.filter((proposal) => proposal.key === "life_event").length;
  const saveEvent = (index: number | null, value: string) => void inline.save(editFieldAt(dossier.fields, { key: "life_event", index }, value));

  const startAdd = (preset: LibraryKind | null) => setAdd((current) => ({ open: true, preset, key: current.key + 1 }));
  // A failed change is shown through `lib.error`.
  const quietly = (task: Promise<unknown>) => void task.catch(() => undefined);
  const pin = (item: ScaLibraryItem) => quietly(lib.patch({ itemId: item.id, pinned: !item.pinned }));

  async function remove(item: ScaLibraryItem) {
    if (!(await scaConfirm(t("sca", "libraryConfirmDelete"), t("sca", "delete"), t("sca", "cancel"), true))) return;
    quietly(lib.remove(item.id).then(() => setSelectedId(null)));
  }

  const detail = (item: ScaLibraryItem) => (
    <LibraryDetail
      key={item.id}
      item={item}
      dossierId={dossier.id}
      busy={lib.busy}
      summarizing={lib.summarizing}
      error={lib.error}
      onPin={() => pin(item)}
      onEdit={() => setEditing(item)}
      onSummarize={() => quietly(lib.summarize(item.id))}
      onSetAvatar={item.kind === "image" && item.storagePath ? () => quietly(lib.setAvatar({ itemId: item.id })) : undefined}
      onRemove={() => void remove(item)}
    />
  );

  const editSheet = editing ? (
    <LibraryEditSheet key={editing.id} item={editing} onClose={() => setEditing(null)} onSave={(change) => lib.patch({ itemId: editing.id, ...change })} />
  ) : null;

  const empty = lib.loading ? (
    <Text style={[styles.muted, styles.loading]}>{t("sca", "libraryLoading")}</Text>
  ) : (
    <View style={styles.empty}>
      <Text style={styles.muted}>{t("sca", "libraryEmpty")}</Text>
      <View style={styles.kinds}>
        {LIBRARY_KINDS.map((id) => {
          const Icon = KIND_ICON[id];
          return (
            <Pressable key={id} accessibilityRole="button" onPress={() => startAdd(id)} style={styles.kindButton}>
              <Icon size={20} color={tw.slate500} />
              <Text style={styles.kindButtonText}>{t("sca", `libraryKind_${id}`)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const docs = (
    <>
      <View style={styles.header}>
        <View style={styles.searchRow}>
          <View style={styles.search}>
            <Search size={16} color={tw.slate400} />
            <TextInput value={query} onChangeText={setQuery} placeholder={t("sca", "librarySearch")} placeholderTextColor={tw.slate400} accessibilityLabel={t("sca", "librarySearch")} style={styles.searchInput} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "libraryWeb")} onPress={() => setWebOpen(true)} style={styles.web}>
            <Globe size={18} color={tw.slate700} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "libraryAdd")} onPress={() => startAdd(null)} style={styles.plus}>
            <Plus size={18} color={tw.white} />
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip active={!kind} label={`${t("sca", "libraryKindAll")} ${counts.all}`} onPress={() => setKind("")} />
          {LIBRARY_KINDS.map((id) => (
            <Chip key={id} active={kind === id} Icon={KIND_ICON[id]} label={`${t("sca", `libraryKind_${id}`)} ${counts[id]}`} onPress={() => setKind(id)} />
          ))}
        </ScrollView>
      </View>
      <View style={styles.body}>
        <View style={[styles.list, split && styles.listSplit]}>
          <FlatList
            data={rows}
            extraData={{ checked, selectedId, columns }}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={empty}
            ListHeaderComponent={
              rows.length > 0 ? (
                <View style={styles.columnsRow}>
                  <CheckBox checked={allChecked} label={t("sca", "libraryWebSelectAll")} onPress={() => setChecked(allChecked ? new Set() : new Set(visibleIds))} />
                  <View style={styles.pinSpace} />
                  <Text style={[styles.column, styles.columnTitle]}>{t("sca", "historyTitle")}</Text>
                  {columns ? (
                    <>
                      <Text style={[styles.column, styles.columnKind]}>{t("sca", "libraryColKind")}</Text>
                      <Text style={[styles.column, styles.columnSource]}>{t("sca", "librarySource")}</Text>
                      <Text style={[styles.column, styles.columnDate]}>{t("sca", "historyDate")}</Text>
                    </>
                  ) : null}
                  <Text style={[styles.column, styles.columnDate]}>{t("sca", "libraryColAdded")}</Text>
                </View>
              ) : undefined
            }
            renderItem={({ item }) => (
              <LibraryRow
                item={item}
                active={selected?.id === item.id}
                checked={checked.has(item.id)}
                columns={columns}
                onCheck={() =>
                  setChecked((current) => {
                    const next = new Set(current);
                    if (next.has(item.id)) next.delete(item.id);
                    else next.add(item.id);
                    return next;
                  })
                }
                onSelect={() => setSelectedId((current) => (current === item.id ? null : item.id))}
                onPin={() => pin(item)}
              />
            )}
            contentContainerStyle={{ paddingBottom: picked.length > 0 ? 8 : insets.bottom + 16 }}
          />
        </View>
        {split && selected ? (
          <ScrollView style={styles.aside} contentContainerStyle={styles.asideContent}>
            {detail(selected)}
          </ScrollView>
        ) : null}
      </View>
      {picked.length > 0 ? (
        <View style={[styles.analyze, { paddingBottom: insets.bottom + 8 }]}>
          <Text numberOfLines={2} style={[styles.analyzeText, ai.analyzeError ? styles.analyzeError : null]}>
            {ai.analyzeError ?? t("sca", "libraryAnalyzePicked").replace("{n}", String(picked.length))}
          </Text>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: ai.analyzing }} disabled={ai.analyzing} onPress={() => onAnalyze(picked.slice(0, 12))} style={[styles.analyzeButton, ai.analyzing && styles.off]}>
            {ai.analyzing ? <ActivityIndicator size="small" color={tw.white} /> : <Sparkles size={16} color={tw.white} />}
            <Text style={styles.analyzeButtonText}>{t("sca", ai.analyzing ? "aiAnalyzing" : "aiAnalyze")}</Text>
          </Pressable>
        </View>
      ) : null}
      {!wide && selected ? (
        <ScaSheet open onClose={() => setSelectedId(null)} title={selected.title} size="wide" closeOnOutside>
          {detail(selected)}
          {/* Inside the open sheet, so it stacks above it on iOS too. */}
          {editSheet}
        </ScaSheet>
      ) : null}
    </>
  );

  return (
    <View onLayout={onLayout} style={styles.root}>
      <View style={styles.paneBar}>
        <View accessibilityRole="tablist" accessibilityLabel={t("sca", "tab_library")} style={styles.panes}>
          {(["docs", "events"] as const).map((id) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: pane === id }} aria-selected={pane === id} onPress={() => setPane(id)} style={[styles.pane, pane === id && styles.paneOn]}>
              <Text style={[styles.paneText, pane === id && styles.paneTextOn]}>{t("sca", id === "docs" ? "tab_library" : "libraryEvents")}</Text>
              {id === "events" && eventProposals > 0 ? <Text style={styles.paneCount}>{eventProposals}</Text> : null}
            </Pressable>
          ))}
        </View>
      </View>
      {pane === "events" ? (
        <View style={styles.fill}>
          {eventProposals > 0 ? (
            <ScrollView style={styles.banner} contentContainerStyle={styles.bannerContent}>
              <AiProposalList tab="library" fieldKey="life_event" proposals={proposals} busy={ai.deciding} onAccept={ai.accept} onReject={ai.reject} />
            </ScrollView>
          ) : null}
          <PersonEventsBoard
            values={events.map(({ field }) => field.value)}
            saving={inline.saving}
            onAppend={(value) => saveEvent(null, value)}
            onReplace={(at, value) => {
              const real = events[at]?.index;
              if (real != null) saveEvent(real, value);
            }}
            onRemove={(at) => {
              const real = events[at]?.index;
              if (real != null) saveEvent(real, "");
            }}
          />
        </View>
      ) : !lib.available ? (
        <View style={styles.center}>
          <Text style={styles.muted}>{t("sca", "libraryMissing")}</Text>
        </View>
      ) : (
        docs
      )}
      {!wide && selected && pane === "docs" ? null : editSheet}
      <LibraryAddSheet
        key={add.key}
        open={add.open}
        onClose={() => setAdd((current) => ({ ...current, open: false }))}
        preset={add.preset}
        busy={lib.busy}
        // The form shows its own failure; an older one from another action must not follow it here.
        error={null}
        items={lib.items}
        onCreate={lib.create}
        onUpload={lib.upload}
      />
      {webOpen ? <LibraryWebSheet onClose={() => setWebOpen(false)} dossierId={dossier.id} phone={dossierMeta(dossier).phone} items={lib.items} onAdd={lib.create} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: tw.white },
  fill: { flex: 1 },
  paneBar: { borderBottomWidth: 1, borderBottomColor: tw.slate100, paddingHorizontal: 12, paddingVertical: 8 },
  panes: { alignSelf: "flex-start", flexDirection: "row", borderRadius: radius.full, backgroundColor: tw.slate100, padding: 2 },
  pane: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.full, paddingHorizontal: 16 },
  paneOn: { backgroundColor: tw.white },
  paneText: { fontFamily: font.semibold, fontSize: 14, color: tw.slate500 },
  paneTextOn: { color: tw.blue800 },
  paneCount: { overflow: "hidden", borderRadius: radius.full, backgroundColor: tw.sky100, paddingHorizontal: 6, fontFamily: font.semibold, fontSize: 11, color: tw.sky800 },
  banner: { flexGrow: 0, maxHeight: 260 },
  bannerContent: { paddingHorizontal: 12, paddingTop: 12 },
  header: { gap: 8, borderBottomWidth: 1, borderBottomColor: tw.slate100, paddingHorizontal: 12, paddingVertical: 10 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  search: { flex: 1, minWidth: 0, height: 44, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, paddingHorizontal: 12 },
  searchInput: { flex: 1, minWidth: 0, height: 42, padding: 0, fontFamily: font.regular, fontSize: 16, color: tw.slate900 },
  web: { height: 44, width: 44, borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, alignItems: "center", justifyContent: "center" },
  plus: { height: 44, width: 44, borderRadius: radius.xl, backgroundColor: tw.blue700, alignItems: "center", justifyContent: "center" },
  chips: { gap: 6 },
  body: { flex: 1, flexDirection: "row" },
  list: { flex: 1, minWidth: 0 },
  listSplit: { borderRightWidth: 1, borderRightColor: tw.slate100 },
  aside: { width: 352, flexGrow: 0 },
  asideContent: { padding: 20 },
  columnsRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: tw.slate100 },
  pinSpace: { width: 36 },
  column: { fontFamily: font.semibold, fontSize: 11, color: tw.slate400, textTransform: "uppercase" },
  columnTitle: { flex: 1, paddingLeft: 4 },
  columnKind: { width: 96, marginLeft: 8 },
  columnSource: { width: 130, marginLeft: 8 },
  columnDate: { width: 78, marginLeft: 8 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  muted: { textAlign: "center", fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  loading: { paddingHorizontal: 16, paddingVertical: 32 },
  empty: { minHeight: 256, alignItems: "center", justifyContent: "center", gap: 16, paddingHorizontal: 16, paddingVertical: 32 },
  kinds: { width: "100%", maxWidth: 512, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  kindButton: { minHeight: 80, flexBasis: 90, flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 6, borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, paddingHorizontal: 8, paddingVertical: 12 },
  kindButtonText: { fontFamily: font.semibold, fontSize: 12, color: tw.slate700 },
  analyze: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderTopWidth: 1, borderTopColor: tw.slate100, backgroundColor: tw.white, paddingHorizontal: 12, paddingTop: 8 },
  analyzeText: { flex: 1, fontFamily: font.regular, fontSize: 14, color: tw.slate600 },
  analyzeError: { color: tw.red700 },
  analyzeButton: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.xl, backgroundColor: tw.blue700, paddingHorizontal: 16 },
  analyzeButtonText: { fontFamily: font.semibold, fontSize: 14, color: tw.white },
  off: { opacity: 0.5 },
});
