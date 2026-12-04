import { Check, Pin, Search, SearchX, Sparkles, UserPlus, Users, WifiOff, X } from "lucide-react-native";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dossierHeadline, dossierMeta, dossierSubtitle, SCA_LIST_FILTERS } from "@/lib/sca/core/person";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ContactsTransfer } from "./ContactsTransfer";
import { FavoriteStar } from "./FavoriteStar";
import { PersonAvatar } from "./PersonAvatar";
import { FILTER_LABEL, type PeopleListViewProps } from "./peopleListView";

const AVATAR_TONES = [
  { bg: tw.blue50, fg: tw.blue700 },
  { bg: tw.teal50, fg: tw.teal700 },
  { bg: tw.amber50, fg: tw.amber700 },
  { bg: tw.sky50, fg: tw.sky700 },
];

export function PeopleMobileList({
  visible,
  empty,
  loading,
  error,
  query,
  onQuery,
  filter,
  onFilter,
  onOpen,
  onAddPerson,
  onAiAdd,
  onRetry,
  canPick,
  picked,
  allVisiblePicked,
  onTogglePicked,
  onToggleAllVisible,
  onToggleFavorite,
  onDoneSelect,
  rowMenu,
}: PeopleListViewProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const showCount = !loading && (!error || !empty);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
            {t("sca", "contactsTitle")}
          </Text>
          {canPick ? (
            <Pressable accessibilityRole="button" onPress={onDoneSelect} hitSlop={8} style={styles.done}>
              <Text style={styles.link}>{t("sca", "selectDone")}</Text>
            </Pressable>
          ) : (
            <>
              <ContactsTransfer variant="icon" />
              {onAiAdd ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "aiAddQuick")} onPress={onAiAdd} hitSlop={4} style={styles.round}>
                  <Sparkles size={16} color={tw.slate700} />
                </Pressable>
              ) : null}
              {onAddPerson ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "addPerson")} onPress={onAddPerson} hitSlop={4} style={[styles.round, styles.roundPrimary]}>
                  <UserPlus size={16} color={tw.white} />
                </Pressable>
              ) : null}
            </>
          )}
        </View>
        <View style={styles.searchBox}>
          <Search size={16} color={tw.slate400} style={styles.searchIcon} />
          <TextInput
            value={query}
            onChangeText={onQuery}
            placeholder={t("sca", "searchPeople")}
            placeholderTextColor={tw.slate400}
            accessibilityLabel={t("sca", "searchPeople")}
            returnKeyType="search"
            autoCorrect={false}
            style={styles.search}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "clearSearch")} onPress={() => onQuery("")} style={styles.clear}>
              <X size={14} color={tw.slate500} />
            </Pressable>
          ) : null}
        </View>
        <View accessibilityRole="tablist" accessibilityLabel={t("sca", "savedContacts")} style={styles.segment}>
          {SCA_LIST_FILTERS.map((id) => {
            const active = filter === id;
            return (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => onFilter(id)} style={[styles.segmentItem, active && styles.segmentOn]}>
                <Text numberOfLines={1} style={[styles.segmentText, active && styles.segmentTextOn]}>
                  {t("sca", FILTER_LABEL[id])}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlatList
        data={loading ? [] : visible}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: canPick ? 96 : 16 }}
        ListHeaderComponent={
          <>
            {showCount ? (
              <View style={styles.countBar}>
                <Text style={styles.countTitle}>{t("sca", query.trim() ? "searchResults" : "savedContacts")}</Text>
                <View style={styles.countRight}>
                  {canPick && visible.length > 0 ? (
                    <Pressable accessibilityRole="button" onPress={onToggleAllVisible} hitSlop={8}>
                      <Text style={styles.selectAll}>{allVisiblePicked ? t("sca", "unselectAll") : t("sca", "selectAll")}</Text>
                    </Pressable>
                  ) : null}
                  <Text accessibilityLiveRegion="polite" style={styles.count}>
                    {visible.length}
                  </Text>
                </View>
              </View>
            ) : null}
            {error ? (
              <View accessibilityRole="alert" style={styles.state}>
                <WifiOff size={24} color={tw.slate400} />
                <Text style={styles.errorText}>{t("sca", "loadError")}</Text>
                {onRetry ? (
                  <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
                    <Text style={styles.link}>{t("sca", "retry")}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {loading
              ? Array.from({ length: 8 }, (_, index) => (
                  <View key={index} style={styles.row}>
                    <View style={styles.skeletonAvatar} />
                    <View style={styles.skeletonText}>
                      <View style={[styles.skeletonLine, { width: "66%" }]} />
                      <View style={[styles.skeletonLine, { width: "50%", height: 10, marginTop: 6 }]} />
                    </View>
                  </View>
                ))
              : null}
          </>
        }
        ListEmptyComponent={
          loading || error ? undefined : (
            <View style={styles.state}>
              <View style={styles.emptyIcon}>{empty ? <Users size={24} color={tw.blue600} /> : <SearchX size={24} color={tw.blue600} />}</View>
              <Text style={styles.emptyTitle}>{t("sca", empty ? "emptyList" : "emptySearch")}</Text>
              <Text style={styles.emptyHint}>{t("sca", empty ? "emptyListHint" : "searchHint")}</Text>
              {query ? (
                <Pressable accessibilityRole="button" onPress={() => onQuery("")} style={styles.retry}>
                  <Text style={styles.link}>{t("sca", "clearSearch")}</Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
        renderItem={({ item: dossier, index }) => {
          const meta = dossierMeta(dossier);
          const headline = dossierHeadline(dossier);
          const line = [dossierSubtitle(meta), meta.phone].filter(Boolean).join(" · ");
          const checked = picked.has(dossier.id);
          return (
            <View style={styles.item}>
              {canPick ? (
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={headline} onPress={() => onTogglePicked(dossier.id)} style={styles.lead}>
                  <View style={[styles.box, checked && styles.boxOn]}>{checked ? <Check size={12} color={tw.white} strokeWidth={3} /> : null}</View>
                </Pressable>
              ) : (
                <FavoriteStar on={dossier.isFavorite === true} onToggle={() => onToggleFavorite(dossier)} size={36} icon={14} />
              )}
              <Pressable
                accessibilityRole="button"
                onPress={canPick ? () => onTogglePicked(dossier.id) : onOpen ? () => onOpen(dossier) : undefined}
                {...(canPick ? {} : rowMenu(dossier))}
                style={({ pressed }) => [styles.body, pressed && styles.pressed]}
              >
                <PersonAvatar dossier={dossier} name={headline} size={36} textSize={11} tone={AVATAR_TONES[index % AVATAR_TONES.length]} />
                <View style={styles.bodyText}>
                  <View style={styles.nameRow}>
                    {dossier.pinnedAt ? <Pin size={12} color={tw.amber600} /> : null}
                    <Text numberOfLines={1} style={styles.name}>
                      {headline}
                    </Text>
                  </View>
                  {line ? (
                    <Text numberOfLines={1} style={styles.line}>
                      {line}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tw.white },
  header: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 12, paddingVertical: 8 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36 },
  title: { flex: 1, fontFamily: font.bold, fontSize: 17, color: tw.slate900 },
  done: { minHeight: 36, justifyContent: "center", paddingHorizontal: 8 },
  link: { fontFamily: font.semibold, fontSize: 15, color: tw.blue600 },
  round: { height: 36, width: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: tw.slate100 },
  roundPrimary: { backgroundColor: tw.blue600 },
  searchBox: { marginTop: 8, height: 40, flexDirection: "row", alignItems: "center", borderRadius: radius.lg, backgroundColor: tw.searchFill },
  searchIcon: { marginLeft: 10 },
  search: { flex: 1, height: 40, paddingHorizontal: 10, fontFamily: font.regular, fontSize: 16, color: tw.slate900 },
  clear: { height: 36, width: 36, alignItems: "center", justifyContent: "center" },
  segment: { marginTop: 8, height: 32, flexDirection: "row", gap: 2, borderRadius: radius.lg, backgroundColor: tw.searchFill, padding: 2 },
  segmentItem: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 6, paddingHorizontal: 4 },
  segmentOn: { backgroundColor: tw.white },
  segmentText: { fontFamily: font.semibold, fontSize: 11, color: tw.slate500 },
  segmentTextOn: { color: tw.slate900 },
  countBar: { height: 32, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: tw.slate50, paddingHorizontal: 12 },
  countTitle: { fontFamily: font.semibold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase", color: tw.slate400 },
  countRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  selectAll: { fontFamily: font.semibold, fontSize: 12, color: tw.blue600 },
  count: { fontFamily: font.semibold, fontSize: 12, color: tw.slate400, fontVariant: ["tabular-nums"] },
  state: { alignItems: "center", paddingHorizontal: 20, paddingVertical: 36 },
  errorText: { marginTop: 8, fontFamily: font.regular, fontSize: 14, color: tw.slate700, textAlign: "center" },
  retry: { minHeight: 40, justifyContent: "center", paddingHorizontal: 12 },
  emptyIcon: { height: 48, width: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: tw.slate50 },
  emptyTitle: { marginTop: 12, fontFamily: font.semibold, fontSize: 14, color: tw.slate900, textAlign: "center" },
  emptyHint: { marginTop: 4, maxWidth: 320, fontFamily: font.body, fontSize: 13, lineHeight: 20, color: tw.slate500, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tw.slate200 },
  skeletonAvatar: { height: 36, width: 36, borderRadius: 18, backgroundColor: tw.slate100 },
  skeletonText: { flex: 1 },
  skeletonLine: { height: 12, borderRadius: 4, backgroundColor: tw.slate100 },
  item: { flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tw.slate200 },
  lead: { height: 44, width: 36, alignItems: "center", justifyContent: "center" },
  box: { height: 16, width: 16, borderRadius: 4, borderWidth: 1, borderColor: tw.slate300, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: tw.blue600, borderColor: tw.blue600 },
  body: { flex: 1, minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, paddingRight: 12 },
  pressed: { backgroundColor: tw.slate100 },
  bodyText: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  name: { flexShrink: 1, fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: tw.slate900 },
  line: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: tw.slate500 },
});
