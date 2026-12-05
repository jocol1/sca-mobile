import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScanLine, Search, UserPlus, X } from "lucide-react-native";
import { ContactListRow } from "../../components/ContactListRow";
import { DirectoryAddMenu } from "../../components/DirectoryAddMenu";
import { SourceDuplicatesSheet } from "../../components/SourceDuplicatesSheet";
import { SCA_DOSSIERS_KEY, useScaDossierList } from "../../hooks/sca/useScaDossierList";
import { useScaLayout } from "../../lib/layout";
import { dossierHeadline, dossierMatchesQuery } from "../../lib/sca/core/person";
import {
  deleteSource,
  isMutableSource,
  listSmartSourceKeys,
  listSources,
  promoteSources,
  promoteSummary,
  SOURCE_SMART_KEYS,
  sourceAsDossier,
  sourceHref,
  SOURCES_KEY,
  type PromoteOutcome,
} from "../../lib/sca/sources";
import { t } from "../../lib/strings";
import { scaAlert, scaConfirm } from "../../lib/sca/confirm";
import { color, space } from "../../lib/theme";
import { asCoreDossier, type ScaDossier } from "../../lib/types";

type Workspace = "all" | "smart";

/** Danh bạ (Contact Source) — web smart-contact-ai contacts list + promote. */
export default function SourcesScreen() {
  const router = useRouter();
  const { tablet } = useScaLayout();
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [workspace, setWorkspace] = useState<Workspace>("all");
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dupOpen, setDupOpen] = useState(false);

  const sourceQ = useQuery({ queryKey: SOURCES_KEY, queryFn: listSources });
  const smartQ = useQuery({ queryKey: SOURCE_SMART_KEYS, queryFn: listSmartSourceKeys });
  const dossierQ = useScaDossierList();

  const smartKeys = useMemo(() => new Set(smartQ.data ?? []), [smartQ.data]);
  const rows = useMemo(() => (sourceQ.data ?? []).map(sourceAsDossier), [sourceQ.data]);
  const smartRows = useMemo(() => rows.filter((row) => smartKeys.has(row.id)), [rows, smartKeys]);
  const base = workspace === "smart" ? smartRows : rows;
  const visible = useMemo(
    () => base.filter((row) => dossierMatchesQuery(asCoreDossier(row), query)),
    [base, query],
  );

  const loading = sourceQ.isLoading;
  const empty = !loading && base.length === 0;

  async function invalidateAll() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: SOURCES_KEY }),
      qc.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY }),
    ]);
  }

  function showPromoteResult(outcome: PromoteOutcome) {
    const ok = outcome.results.filter((item) => item.ok && item.dossierId);
    const single = outcome.results.length === 1 ? ok[0] : undefined;
    if (single?.dossierId) {
      router.push(`/sca/${single.dossierId}`);
      return;
    }
    scaAlert(promoteSummary(outcome));
  }

  const promote = useMutation({
    mutationFn: promoteSources,
    onSuccess: async (outcome) => {
      exitSelect();
      await invalidateAll();
      showPromoteResult(outcome);
    },
    onError: (err) => scaAlert(err instanceof Error ? err.message : "Không nâng được."),
  });

  const remove = useMutation({
    mutationFn: async (keys: string[]) => {
      let failed = 0;
      for (const key of keys) await deleteSource(key).catch(() => (failed += 1));
      return { deleted: keys.length - failed, failed };
    },
    onSuccess: async ({ deleted, failed }) => {
      exitSelect();
      await invalidateAll();
      if (failed) scaAlert(`Đã xóa ${deleted}, lỗi ${failed}.`);
    },
    onError: (err) => scaAlert(err instanceof Error ? err.message : "Không xóa được."),
  });

  function confirmPromote(keys: string[]) {
    if (!keys.length) return;
    if (keys.length > 50) {
      scaAlert("Mỗi lần nâng tối đa 50 người.");
      return;
    }
    void scaConfirm(`Nâng ${keys.length} liên hệ lên Smart Contact?`, t.promoteSmart, t.close).then((ok) => {
      if (ok) promote.mutate(keys);
    });
  }

  function confirmDelete(keys: string[]) {
    if (!keys.length) {
      scaAlert("Liên hệ đồng bộ từ hệ thống không xóa được.");
      return;
    }
    if (keys.length > 40) {
      scaAlert("Mỗi lần xóa tối đa 40 người.");
      return;
    }
    const names = rows
      .filter((row) => keys.includes(row.id))
      .slice(0, 5)
      .map((row) => dossierHeadline(asCoreDossier(row)))
      .join(", ");
    const more = keys.length > 5 ? ` và ${keys.length - 5} người khác` : "";
    void scaConfirm(`Xóa ${names}${more} khỏi danh bạ? Không hoàn tác được.`, "Xóa", t.close, true).then((ok) => {
      if (ok) remove.mutate(keys);
    });
  }

  function exitSelect() {
    setSelectMode(false);
    setSelected(new Set());
  }

  /** Long-press a row: enter select mode with that row ticked. */
  function startSelect(id: string) {
    setSelectMode(true);
    setSelected(new Set([id]));
  }

  const allVisibleSelected = visible.length > 0 && visible.every((row) => selected.has(row.id));
  function toggleAll() {
    setSelected(allVisibleSelected ? new Set() : new Set(visible.map((row) => row.id)));
  }

  const selectedKeys = [...selected];
  const promotable = selectedKeys.filter((key) => !smartKeys.has(key));
  const deletable = selectedKeys.filter((key) => isMutableSource(key.split(":")[0]));

  /** Smart rows open the Smart dossier; promote again only to look up its id (reuses, never duplicates). */
  function openSmart(key: string) {
    const dossier = (dossierQ.data ?? []).find((item) => item.sourceKey === key);
    if (dossier) router.push(`/sca/${dossier.id}`);
    else promote.mutate([key]);
  }

  function openRow(row: ScaDossier) {
    if (workspace === "smart") openSmart(row.id);
    else router.push(sourceHref(row.id) as never);
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={[styles.header, tablet && styles.headerTablet]}>
        {selectMode ? (
          <View style={styles.titleRow}>
            <Pressable onPress={exitSelect} style={styles.selectBtn} accessibilityLabel="Hủy chọn">
              <Text style={styles.selectBtnText}>Hủy</Text>
            </Pressable>
            <Text style={styles.selectTitle} numberOfLines={1}>
              Đã chọn {selected.size}
            </Text>
            <Pressable onPress={toggleAll} style={styles.selectBtn}>
              <Text style={styles.selectBtnText}>{allVisibleSelected ? "Bỏ chọn tất cả" : "Chọn tất cả"}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.titleRow}>
            <Text style={[styles.title, tablet && styles.titleTablet]} numberOfLines={1}>
              {t.directoryTitle}
            </Text>
            <DirectoryAddMenu stage="source" onScanDup={() => setDupOpen(true)} />
          </View>
        )}
        <View style={styles.searchWrap}>
          <Search size={16} color={color.faint} style={styles.searchIcon} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t.searchPeople}
            placeholderTextColor={color.faint}
            style={styles.search}
            autoCorrect={false}
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} style={styles.clear} accessibilityLabel={t.clearSearch}>
              <X size={14} color={color.muted} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.chips}>
          <WorkspaceChip
            label={`${t.sourcesChipAll} · ${rows.length}`}
            active={workspace === "all"}
            onPress={() => {
              setWorkspace("all");
              exitSelect();
            }}
          />
          <WorkspaceChip
            label={`${t.sourcesChipSmart} · ${smartRows.length}`}
            active={workspace === "smart"}
            onPress={() => {
              setWorkspace("smart");
              exitSelect();
            }}
          />
        </View>
      </View>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.leaf} />
        </View>
      ) : sourceQ.isError ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>Không tải được danh bạ</Text>
          <Text style={styles.emptyHint}>{sourceQ.error instanceof Error ? sourceQ.error.message : ""}</Text>
          <Pressable style={styles.secondaryBtn} onPress={() => void sourceQ.refetch()}>
            <Text style={styles.secondaryText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          data={visible}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, tablet && styles.listTablet]}
          keyboardShouldPersistTaps="handled"
          refreshing={sourceQ.isRefetching}
          onRefresh={() => void invalidateAll()}
          ListEmptyComponent={
            empty ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>{t.sourcesEmpty}</Text>
                <Text style={styles.emptyHint}>{t.sourcesEmptyHint}</Text>
                <View style={styles.emptyActions}>
                  <Pressable style={styles.primaryBtn} onPress={() => router.push("/source-contact/new" as never)}>
                    <UserPlus size={16} color={color.white} />
                    <Text style={styles.primaryText}>{t.addContact}</Text>
                  </Pressable>
                  <Pressable
                    style={styles.secondaryBtn}
                    onPress={() => router.push({ pathname: "/source-scan", params: { mode: "card" } })}
                  >
                    <ScanLine size={16} color={color.slate700} />
                    <Text style={styles.secondaryText}>{t.sourceScanCard}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.center}>
                <Text style={styles.emptyTitle}>{t.emptySearch}</Text>
                <Text style={styles.emptyHint}>{t.searchHint}</Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <ContactListRow
              dossier={item}
              badge={smartKeys.has(item.id) ? t.sourcesChipSmart : "Source"}
              selected={selectMode ? selected.has(item.id) : undefined}
              onPress={() => (selectMode ? toggleSelect(item.id) : openRow(item))}
              onLongPress={() => (selectMode ? toggleSelect(item.id) : startSelect(item.id))}
            />
          )}
        />
      )}
      {selectMode && selected.size > 0 ? (
        <View style={styles.selectionBar}>
          {deletable.length ? (
            <Pressable
              style={styles.selectionDanger}
              disabled={remove.isPending}
              onPress={() => confirmDelete(deletable)}
            >
              <Text style={styles.selectionDangerText}>{remove.isPending ? "Đang xóa…" : `Xóa ${deletable.length}`}</Text>
            </Pressable>
          ) : null}
          <View style={{ flex: 1 }} />
          {promotable.length ? (
            <Pressable
              style={styles.selectionCta}
              disabled={promote.isPending}
              onPress={() => confirmPromote(promotable)}
            >
              <Text style={styles.selectionCtaText}>
                {promote.isPending ? "Đang nâng…" : `${t.promoteSmart} (${promotable.length})`}
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.selectionCount}>Đã là Smart hết</Text>
          )}
        </View>
      ) : null}
      <SourceDuplicatesSheet open={dupOpen} onClose={() => setDupOpen(false)} onChanged={() => void invalidateAll()} />
    </SafeAreaView>
  );
}

function WorkspaceChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipOn]}>
      <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  headerTablet: { paddingHorizontal: 20 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: {
    flex: 1,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    color: "#0f172a",
  },
  titleTablet: { fontSize: 30 },
  selectBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.leafBorderStrong,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: color.leafSoft,
  },
  selectBtnText: { fontSize: 13, fontWeight: "700", color: color.leafText },
  searchWrap: { position: "relative" },
  searchIcon: { position: "absolute", left: 12, top: 12, zIndex: 1 },
  search: {
    height: 40,
    borderRadius: 999,
    backgroundColor: color.slate100,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingLeft: 36,
    paddingRight: 40,
    fontSize: 15,
    color: color.text,
  },
  clear: {
    position: "absolute",
    right: 4,
    top: 2,
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: color.white,
  },
  chipOn: { backgroundColor: color.leafSoft, borderColor: color.leafBorderStrong },
  chipText: { fontSize: 13, fontWeight: "600", color: color.muted },
  chipTextOn: { color: color.leafText },
  list: { paddingHorizontal: 12, paddingBottom: space.listBottom, flexGrow: 1 },
  listTablet: { paddingHorizontal: 16, maxWidth: 900, alignSelf: "center", width: "100%" },
  center: { flex: 1, padding: 28, alignItems: "center", justifyContent: "center", gap: 8 },
  emptyCard: {
    marginTop: 24,
    marginHorizontal: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingHorizontal: 24,
    paddingVertical: 40,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 14, fontWeight: "600", color: "#1e293b", textAlign: "center" },
  emptyHint: { marginTop: 4, fontSize: 14, color: "#64748b", textAlign: "center", maxWidth: 280, lineHeight: 20 },
  emptyActions: { marginTop: 16, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  primaryBtn: {
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: color.leaf,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  primaryText: { color: color.white, fontWeight: "700", fontSize: 14 },
  secondaryBtn: {
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  secondaryText: { color: color.slate700, fontWeight: "500", fontSize: 14 },
  selectionBar: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 88,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: color.leafText,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  selectionCount: { color: color.white, fontWeight: "700" },
  selectionDanger: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.6)",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectionDangerText: { color: color.white, fontWeight: "800", fontSize: 12 },
  selectTitle: { flex: 1, fontSize: 17, fontWeight: "800", color: "#0f172a", textAlign: "center" },
  selectionCta: {
    backgroundColor: color.white,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectionCtaText: { color: color.leafText, fontWeight: "800", fontSize: 12 },
});
