import { useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Phone, Pin, Search, Sparkles, Star, UserPlus, X } from "lucide-react-native";
import { useAuth } from "../lib/auth";
import { listDossiers, setFavorite } from "../lib/api";
import { dossierHeadline, dossierMatchesListFilter, dossierMatchesQuery, dossierMeta, initialsOf, sortDossiers } from "../lib/sca/core/person";
import { t } from "../lib/strings";
import { color, desktopAvatarTones } from "../lib/theme";
import { asCoreDossier, SCA_LIST_FILTERS, type ScaDossier, type ScaListFilter } from "../lib/types";

const FILTER_LABEL: Record<ScaListFilter, string> = {
  all: t.filterAll,
  recent: t.filterRecent,
  favorite: t.filterFavorite,
  company: t.filterCompany,
};

export function PeopleDesktop() {
  const { signOut } = useAuth();
  const client = useQueryClient();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ScaListFilter>("all");
  const list = useQuery({ queryKey: ["sca-people"], queryFn: () => listDossiers("smart") });
  const star = useMutation({
    mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) => setFavorite(id, favorite),
    onSuccess: () => client.invalidateQueries({ queryKey: ["sca-people"] }),
  });
  const visible = useMemo(() => {
    const rows = list.data ?? [];
    const matched = rows.filter(
      (row) => dossierMatchesQuery(asCoreDossier(row), query) && dossierMatchesListFilter(asCoreDossier(row), filter),
    );
    return sortDossiers(matched.map(asCoreDossier)) as ScaDossier[];
  }, [filter, list.data, query]);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t.contactsTitle}</Text>
          <Text style={styles.subtitle}>{t.contactsSubtitle}</Text>
        </View>
        <Pressable onPress={() => void signOut()}>
          <Text style={styles.signOut}>{t.signOut}</Text>
        </Pressable>
        <Pressable onPress={() => router.push("/power-map")} style={styles.mapBtn}>
          <Text style={styles.mapText}>Map</Text>
        </Pressable>
        <Pressable onPress={() => router.push("/smart-input")} style={styles.aiBtn}>
          <Sparkles size={16} color="#1e40af" />
          <Text style={styles.aiText}>{t.aiAddQuick}</Text>
        </Pressable>
        <Pressable onPress={() => router.push("/add")} style={styles.addBtn}>
          <UserPlus size={16} color={color.white} />
          <Text style={styles.addText}>{t.addPerson}</Text>
        </Pressable>
      </View>

      <View style={styles.toolbar}>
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
            <Pressable onPress={() => setQuery("")} style={styles.clear}>
              <X size={14} color={color.muted} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.filters}>
          {SCA_LIST_FILTERS.map((id) => {
            const on = filter === id;
            return (
              <Pressable key={id} onPress={() => setFilter(id)} style={[styles.pill, on && styles.pillOn]}>
                <Text style={[styles.pillText, on && styles.pillTextOn]}>{FILTER_LABEL[id]}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.headRow}>
        <Text style={[styles.th, { flex: 1.4 }]}>
          {t.savedContacts} · {visible.length}
        </Text>
        <Text style={[styles.th, { flex: 1 }]}>{t.field_title}</Text>
        <Text style={[styles.th, { flex: 1 }]}>{t.field_company}</Text>
        <Text style={[styles.th, { flex: 0.9 }]}>{t.field_phone}</Text>
        <View style={{ width: 44 }} />
      </View>

      {visible.map((dossier, index) => (
        <DesktopRow
          key={dossier.id}
          dossier={dossier}
          index={index}
          onOpen={() => router.push(`/person/${dossier.id}`)}
          onStar={() => star.mutate({ id: dossier.id, favorite: dossier.isFavorite !== true })}
        />
      ))}
    </ScrollView>
  );
}

function DesktopRow({
  dossier,
  index,
  onOpen,
  onStar,
}: {
  dossier: ScaDossier;
  index: number;
  onOpen: () => void;
  onStar: () => void;
}) {
  const meta = dossierMeta(asCoreDossier(dossier));
  const headline = dossierHeadline(asCoreDossier(dossier));
  const tone = desktopAvatarTones[index % desktopAvatarTones.length];
  const on = dossier.isFavorite === true;
  return (
    <Pressable onPress={onOpen} style={styles.tr}>
      <View style={[styles.td, { flex: 1.4, flexDirection: "row", alignItems: "center", gap: 8 }]}>
        <Pressable onPress={onStar} hitSlop={8}>
          <Star size={14} color={on ? color.amber : color.slate200} fill={on ? color.amber : "transparent"} />
        </Pressable>
        <View style={[styles.avatar, { backgroundColor: tone.bg }]}>
          <Text style={[styles.avatarText, { color: tone.fg }]}>{initialsOf(headline)}</Text>
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {headline}
        </Text>
        {dossier.pinnedAt ? <Pin size={14} color={color.amber} /> : null}
      </View>
      <Text style={[styles.cell, { flex: 1 }]} numberOfLines={1}>
        {meta.title}
      </Text>
      <Text style={[styles.cell, { flex: 1 }]} numberOfLines={1}>
        {meta.company}
      </Text>
      <Text style={[styles.cell, { flex: 0.9 }]} numberOfLines={1}>
        {meta.phone}
      </Text>
      {meta.phone ? (
        <Pressable
          onPress={() => void Linking.openURL(`tel:${meta.phone.replace(/\s+/g, "")}`)}
          style={styles.call}
        >
          <Phone size={16} color={color.blue} />
        </Pressable>
      ) : (
        <View style={{ width: 44 }} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.white },
  page: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48 },
  top: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: { fontSize: 32, fontWeight: "700", color: color.text, letterSpacing: -0.6 },
  subtitle: { marginTop: 4, fontSize: 14, color: color.muted },
  signOut: { fontSize: 14, fontWeight: "600", color: color.blue, paddingTop: 10, paddingHorizontal: 8 },
  mapBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.leafBorder,
    backgroundColor: color.leafSofter,
    alignItems: "center",
    justifyContent: "center",
  },
  mapText: { fontSize: 13, fontWeight: "800", color: color.leafText },
  aiBtn: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bfdbfe",
    backgroundColor: color.blue50,
    paddingHorizontal: 16,
  },
  aiText: { fontSize: 14, fontWeight: "600", color: "#1e40af" },
  addBtn: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    backgroundColor: color.violet,
    paddingHorizontal: 20,
  },
  addText: { fontSize: 14, fontWeight: "600", color: color.white },
  toolbar: { marginTop: 24, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  searchWrap: { flex: 1, minWidth: 240, position: "relative" },
  searchIcon: { position: "absolute", left: 14, top: 14, zIndex: 1 },
  search: {
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingLeft: 40,
    paddingRight: 40,
    fontSize: 14,
    color: color.text,
  },
  clear: { position: "absolute", right: 8, top: 6, width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { height: 40, borderRadius: 999, paddingHorizontal: 16, justifyContent: "center", borderWidth: 1, borderColor: color.slate200, backgroundColor: color.white },
  pillOn: { backgroundColor: color.violet, borderColor: color.violet },
  pillText: { fontSize: 14, fontWeight: "600", color: color.slate600 },
  pillTextOn: { color: color.white },
  headRow: { flexDirection: "row", alignItems: "center", marginTop: 24, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line, gap: 8 },
  th: { fontSize: 11, fontWeight: "600", letterSpacing: 1.4, textTransform: "uppercase", color: color.faint },
  tr: { flexDirection: "row", alignItems: "center", minHeight: 72, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line, gap: 8 },
  td: { minWidth: 0 },
  cell: { fontSize: 14, color: color.slate600 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 12, fontWeight: "700" },
  name: { flex: 1, fontSize: 15, fontWeight: "600", color: color.text },
  call: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.blue50, alignItems: "center", justifyContent: "center" },
});
