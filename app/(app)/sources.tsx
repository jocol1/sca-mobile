import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { ActionItem, ActionSheet } from "../../components/ActionSheet";
import { ContactListRow } from "../../components/ContactListRow";
import { ConvertToSmartSheet } from "../../components/ConvertToSmartSheet";
import { DirectoryAddMenu } from "../../components/DirectoryAddMenu";
import { DuplicateReviewSheet } from "../../components/DuplicateReviewSheet";
import { listDossiers, setDossierStage } from "../../lib/api";
import { useScaLayout } from "../../lib/layout";
import { dossierHeadline, dossierMatchesQuery } from "../../lib/sca/core/person";
import { t } from "../../lib/strings";
import { color, space } from "../../lib/theme";
import { asCoreDossier, type ScaDossier } from "../../lib/types";

type Workspace = "all" | "smart";
type PromoteResult = { id: string; ok: boolean; error?: string };

/** Contact Source — parity CRM directory list + promote wizard. */
export default function SourcesScreen() {
  const router = useRouter();
  const { tablet } = useScaLayout();
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [workspace, setWorkspace] = useState<Workspace>("all");
  const [menu, setMenu] = useState<ScaDossier | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteRows, setPromoteRows] = useState<ScaDossier[]>([]);
  const [promoteResults, setPromoteResults] = useState<PromoteResult[] | null>(null);
  const [dupOpen, setDupOpen] = useState(false);

  const sourceQ = useQuery({ queryKey: ["sca-sources"], queryFn: () => listDossiers("source") });
  const smartQ = useQuery({ queryKey: ["sca-people"], queryFn: () => listDossiers("smart") });

  const sourceRows = sourceQ.data ?? [];
  const smartRows = smartQ.data ?? [];
  const allDossiers = useMemo(() => [...sourceRows, ...smartRows], [sourceRows, smartRows]);
  const base = workspace === "smart" ? smartRows : sourceRows;

  const visible = useMemo(
    () => base.filter((row) => dossierMatchesQuery(asCoreDossier(row), query)),
    [base, query],
  );

  const loading = sourceQ.isLoading || smartQ.isLoading;
  const empty = !loading && base.length === 0;

  async function invalidateAll() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["sca-sources"] }),
      qc.invalidateQueries({ queryKey: ["sca-people"] }),
      qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
    ]);
  }

  const promoteRun = useMutation({
    mutationFn: async (rows: ScaDossier[]) => {
      const out: PromoteResult[] = [];
      for (const row of rows) {
        try {
          await setDossierStage(row.id, "smart");
          out.push({ id: row.id, ok: true });
        } catch (err) {
          out.push({ id: row.id, ok: false, error: err instanceof Error ? err.message : "Lỗi" });
        }
      }
      return out;
    },
    onSuccess: async (results) => {
      setPromoteResults(results);
      setSelectMode(false);
      setSelected(new Set());
      await invalidateAll();
    },
  });

  const demote = useMutation({
    mutationFn: (id: string) => setDossierStage(id, "source"),
    onSuccess: async () => {
      setMenu(null);
      await invalidateAll();
    },
  });

  function openPromote(rows: ScaDossier[]) {
    setPromoteRows(rows);
    setPromoteResults(null);
    setPromoteOpen(true);
    setMenu(null);
  }

  function confirmDemote(row: ScaDossier) {
    Alert.alert(t.demoteSource, "Hồ sơ sẽ về Danh bạ thô (Source). Không xóa dữ liệu.", [
      { text: t.close, style: "cancel" },
      {
        text: t.demoteSource,
        style: "destructive",
        onPress: () => demote.mutate(row.id),
      },
    ]);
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
        <View style={styles.titleRow}>
          <Text style={[styles.title, tablet && styles.titleTablet]} numberOfLines={1}>
            {t.directoryTitle}
          </Text>
          {workspace === "all" ? (
            <Pressable
              onPress={() => {
                setSelectMode((v) => !v);
                setSelected(new Set());
              }}
              style={styles.selectBtn}
            >
              <Text style={styles.selectBtnText}>{selectMode ? "Xong" : "Chọn"}</Text>
            </Pressable>
          ) : null}
          <DirectoryAddMenu stage="source" onScanDup={() => setDupOpen(true)} />
        </View>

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
            label={`${t.sourcesChipAll} · ${sourceRows.length}`}
            active={workspace === "all"}
            onPress={() => {
              setWorkspace("all");
              setSelectMode(false);
              setSelected(new Set());
            }}
          />
          <WorkspaceChip
            label={`${t.sourcesChipSmart} · ${smartRows.length}`}
            active={workspace === "smart"}
            onPress={() => {
              setWorkspace("smart");
              setSelectMode(false);
              setSelected(new Set());
            }}
          />
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.leaf} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          data={visible}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, tablet && styles.listTablet]}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            empty ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>{t.sourcesEmpty}</Text>
                <Text style={styles.emptyHint}>{t.sourcesEmptyHint}</Text>
                <View style={styles.emptyActions}>
                  <Pressable
                    style={styles.primaryBtn}
                    onPress={() => router.push({ pathname: "/add", params: { stage: "source" } })}
                  >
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
              badge={
                selectMode && selected.has(item.id)
                  ? "✓"
                  : workspace === "smart"
                    ? t.sourcesChipSmart
                    : "Source"
              }
              onPress={() => {
                if (selectMode && workspace === "all") {
                  toggleSelect(item.id);
                  return;
                }
                router.push(
                  workspace === "smart" ? `/person/${item.id}` : `/source-contact/${item.id}`,
                );
              }}
              onLongPress={() => setMenu(item)}
            />
          )}
        />
      )}

      {selectMode && workspace === "all" && selected.size > 0 ? (
        <View style={styles.selectionBar}>
          <Text style={styles.selectionCount}>Đã chọn {selected.size}</Text>
          <Pressable
            style={styles.selectionCta}
            onPress={() => openPromote(sourceRows.filter((row) => selected.has(row.id)))}
          >
            <Text style={styles.selectionCtaText}>{t.promoteSmart}</Text>
          </Pressable>
        </View>
      ) : null}

      <ActionSheet
        visible={Boolean(menu)}
        title={menu ? dossierHeadline(asCoreDossier(menu)) : t.directoryTitle}
        onClose={() => setMenu(null)}
      >
        <ActionItem
          label={t.openContact}
          onPress={() => {
            if (!menu) return;
            router.push(
              workspace === "smart" ? `/person/${menu.id}` : `/source-contact/${menu.id}`,
            );
            setMenu(null);
          }}
        />
        {workspace === "all" ? (
          <ActionItem
            label={t.promoteSmart}
            onPress={() => {
              if (menu) openPromote([menu]);
            }}
          />
        ) : (
          <ActionItem
            label={t.demoteSource}
            onPress={() => {
              if (menu) confirmDemote(menu);
            }}
          />
        )}
      </ActionSheet>

      <ConvertToSmartSheet
        open={promoteOpen}
        rows={promoteRows}
        allDossiers={allDossiers}
        busy={promoteRun.isPending}
        results={promoteResults}
        onClose={() => setPromoteOpen(false)}
        onConfirm={(rows) => promoteRun.mutate(rows)}
        onOpenSmart={(id) => router.push(`/person/${id}`)}
      />

      <DuplicateReviewSheet
        open={dupOpen}
        rows={sourceRows}
        onClose={() => setDupOpen(false)}
        onChanged={() => void invalidateAll()}
      />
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
  selectionCount: { flex: 1, color: color.white, fontWeight: "700" },
  selectionCta: {
    backgroundColor: color.white,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectionCtaText: { color: color.leafText, fontWeight: "800", fontSize: 12 },
});
