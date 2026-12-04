import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, Search, SearchX, WifiOff, X } from "lucide-react-native";
import { ActionItem, ActionSheet } from "./ActionSheet";
import { ContactListRow } from "./ContactListRow";
import { DirectoryAddMenu } from "./DirectoryAddMenu";
import { useAuth } from "../lib/auth";
import { listDossiers, setFavorite, setPinned } from "../lib/api";
import { shareDossierText } from "../lib/contactActions";
import { dossierHeadline, dossierMatchesListFilter, dossierMatchesQuery, sortDossiers } from "../lib/sca/core/person";
import { remindersOn, setRemindersOn, syncReminders } from "../lib/reminders";
import { fieldLabel, t } from "../lib/strings";
import { color, space } from "../lib/theme";
import { asCoreDossier, SCA_LIST_FILTERS, type ScaDossier, type ScaListFilter } from "../lib/types";

const FILTER_LABEL: Record<ScaListFilter, string> = {
  all: t.filterAll,
  recent: t.filterRecent,
  favorite: t.filterFavorite,
  company: t.filterCompany,
};

export function PeopleList() {
  const { signOut } = useAuth();
  const client = useQueryClient();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ScaListFilter>("all");
  const [accountOpen, setAccountOpen] = useState(false);
  const [menu, setMenu] = useState<ScaDossier | null>(null);
  const [notifyOn, setNotifyOn] = useState(remindersOn);
  const list = useQuery({ queryKey: ["sca-people"], queryFn: () => listDossiers("smart") });
  const star = useMutation({
    mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) => setFavorite(id, favorite),
    onSuccess: () => client.invalidateQueries({ queryKey: ["sca-people"] }),
  });
  const pin = useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) => setPinned(id, pinned),
    onSuccess: () => client.invalidateQueries({ queryKey: ["sca-people"] }),
  });
  const visible = useMemo(() => {
    const rows = list.data ?? [];
    const matched = rows.filter(
      (row) => dossierMatchesQuery(asCoreDossier(row), query) && dossierMatchesListFilter(asCoreDossier(row), filter),
    );
    return sortDossiers(matched.map(asCoreDossier)) as ScaDossier[];
  }, [filter, list.data, query]);
  const empty = !list.isLoading && (list.data?.length ?? 0) === 0;

  useEffect(() => {
    if (list.data) void syncReminders(list.data);
  }, [list.data]);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {t.contactsTitle}
          </Text>
          <Pressable onPress={() => setAccountOpen(true)} accessibilityLabel={t.account} style={styles.ghostBtn}>
            <MoreHorizontal size={18} color={color.slate700} />
          </Pressable>
          <Pressable onPress={() => router.push("/power-map")} style={styles.mapBtn} accessibilityLabel="Bản đồ quan hệ">
            <Text style={styles.mapText}>Map</Text>
          </Pressable>
          <DirectoryAddMenu stage="smart" />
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
            <Pressable onPress={() => setQuery("")} accessibilityLabel={t.clearSearch} style={styles.clear}>
              <X size={14} color={color.muted} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.filters}>
          {SCA_LIST_FILTERS.map((id) => {
            const on = filter === id;
            return (
              <Pressable key={id} onPress={() => setFilter(id)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1}>
                  {FILTER_LABEL[id]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {list.isError ? (
          <View style={styles.state}>
            <WifiOff size={24} color={color.faint} />
            <Text style={styles.stateTitle}>{t.loadError}</Text>
            <Pressable onPress={() => void list.refetch()}>
              <Text style={styles.link}>{t.retry}</Text>
            </Pressable>
          </View>
        ) : null}
        {list.isLoading ? <Skeleton /> : null}
        {!list.isLoading && !list.isError && visible.length === 0 ? (
          empty ? (
            <View style={styles.emptyCard}>
              <Text style={styles.stateTitle}>{t.emptyList}</Text>
              <Text style={styles.stateHint}>{t.emptyListHint}</Text>
            </View>
          ) : (
            <View style={styles.state}>
              <SearchX size={24} color={color.faint} />
              <Text style={styles.stateTitle}>{t.emptySearch}</Text>
              <Text style={styles.stateHint}>{t.searchHint}</Text>
            </View>
          )
        ) : null}
        {visible.map((dossier) => (
          <ContactListRow
            key={dossier.id}
            dossier={dossier}
            onPress={() => router.push(`/person/${dossier.id}`)}
            onLongPress={() => setMenu(dossier)}
          />
        ))}
      </ScrollView>

      <ActionSheet visible={accountOpen} title={t.account} hint={t.remindersHint} onClose={() => setAccountOpen(false)}>
        <ActionItem
          label={notifyOn ? t.remindersOn : t.remindersOff}
          onPress={() => {
            const next = !notifyOn;
            setNotifyOn(next);
            void setRemindersOn(next, list.data ?? []);
          }}
        />
        <ActionItem
          danger
          label={t.signOut}
          onPress={() => {
            setAccountOpen(false);
            void signOut();
          }}
        />
      </ActionSheet>

      <ActionSheet visible={Boolean(menu)} title={menu ? dossierHeadline(asCoreDossier(menu)) : t.savedContacts} onClose={() => setMenu(null)}>
        <ActionItem
          label={t.openContact}
          onPress={() => {
            if (menu) router.push(`/person/${menu.id}`);
            setMenu(null);
          }}
        />
        <ActionItem
          label={menu?.isFavorite ? t.favoriteRemove : t.favoriteAdd}
          onPress={() => {
            if (menu) star.mutate({ id: menu.id, favorite: menu.isFavorite !== true });
            setMenu(null);
          }}
        />
        <ActionItem
          label={menu?.pinnedAt ? t.unpinContact : t.pinContact}
          onPress={() => {
            if (menu) pin.mutate({ id: menu.id, pinned: !menu.pinnedAt });
            setMenu(null);
          }}
        />
        <ActionItem
          label={t.shareContact}
          onPress={() => {
            if (menu) void Share.share({ message: shareDossierText(menu, fieldLabel) });
            setMenu(null);
          }}
        />
      </ActionSheet>
    </View>
  );
}

function Skeleton() {
  return (
    <View>
      {Array.from({ length: 8 }, (_, i) => (
        <View key={i} style={styles.skelRow}>
          <View style={styles.skelDot} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={[styles.skelBar, { width: "66%" }]} />
            <View style={[styles.skelBar, { width: "40%", height: 10 }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.white },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
    backgroundColor: color.white,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontSize: 28, fontWeight: "800", color: "#0f172a", letterSpacing: -0.6 },
  ghostBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    alignItems: "center",
    justifyContent: "center",
  },
  mapBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.leafBorder,
    backgroundColor: color.leafSofter,
    alignItems: "center",
    justifyContent: "center",
  },
  mapText: { fontSize: 12, fontWeight: "800", color: color.leafText },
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
  clear: { position: "absolute", right: 4, top: 2, width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  filters: { height: 32, flexDirection: "row", gap: 2, borderRadius: 8, backgroundColor: color.iosFill, padding: 2 },
  chip: { flex: 1, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: color.white, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 2, elevation: 1 },
  chipText: { fontSize: 11, fontWeight: "600", color: color.muted },
  chipTextOn: { color: color.text },
  scroll: { paddingHorizontal: 12, paddingBottom: space.listBottom },
  state: { alignItems: "center", paddingHorizontal: 20, paddingVertical: 40, gap: 8 },
  emptyCard: {
    marginTop: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingHorizontal: 24,
    paddingVertical: 40,
    alignItems: "center",
    gap: 6,
  },
  stateTitle: { fontSize: 14, fontWeight: "600", color: "#1e293b", textAlign: "center" },
  stateHint: { fontSize: 14, lineHeight: 20, color: "#64748b", textAlign: "center", maxWidth: 280 },
  link: { fontSize: 14, fontWeight: "600", color: color.blue, minHeight: 40, textAlignVertical: "center" },
  skelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 4,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  skelDot: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.line },
  skelBar: { height: 12, borderRadius: 4, backgroundColor: color.line },
});
