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
import { ActionItem, ActionSheet } from "../../components/ActionSheet";
import { ContactListRow } from "../../components/ContactListRow";
import { DirectoryAddMenu } from "../../components/DirectoryAddMenu";
import { listDossiers, setDossierStage } from "../../lib/api";
import { dossierHeadline, dossierMatchesQuery } from "../../lib/person";
import { t } from "../../lib/strings";
import { color, space } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";

/** Contact Source = Danh bạ trên web (/smart-contact/contacts). */
export default function SourcesScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState<ScaDossier | null>(null);
  const q = useQuery({ queryKey: ["sca-sources"], queryFn: () => listDossiers("source") });
  const promote = useMutation({
    mutationFn: (id: string) => setDossierStage(id, "smart"),
    onSuccess: async () => {
      setMenu(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-sources"] }),
        qc.invalidateQueries({ queryKey: ["sca-people"] }),
        qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
    },
  });

  const visible = useMemo(() => {
    const rows = q.data ?? [];
    return rows.filter((row) => dossierMatchesQuery(row, query));
  }, [q.data, query]);

  const empty = !q.isLoading && (q.data?.length ?? 0) === 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {t.directoryTitle}
          </Text>
          <DirectoryAddMenu stage="source" />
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
      </View>

      {q.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.leaf} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          data={visible}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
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
              badge="Source"
              onPress={() => router.push(`/person/${item.id}`)}
              onLongPress={() => setMenu(item)}
            />
          )}
        />
      )}

      <ActionSheet
        visible={Boolean(menu)}
        title={menu ? dossierHeadline(menu) : t.directoryTitle}
        onClose={() => setMenu(null)}
      >
        <ActionItem
          label={t.openContact}
          onPress={() => {
            if (menu) router.push(`/person/${menu.id}`);
            setMenu(null);
          }}
        />
        <ActionItem
          label={t.promoteSmart}
          onPress={() => {
            if (menu) promote.mutate(menu.id);
          }}
        />
      </ActionSheet>
    </SafeAreaView>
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
  titleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: {
    flex: 1,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    color: "#0f172a",
  },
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
  list: { paddingHorizontal: 12, paddingBottom: space.listBottom, flexGrow: 1 },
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
    backgroundColor: "#059669",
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
});
