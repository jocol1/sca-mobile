import { Check, Minus, Phone, Pin, Search, SearchX, Sparkles, UserPlus, Users, WifiOff, X } from "lucide-react-native";
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dossierListNames, dossierMeta, SCA_LIST_FILTERS } from "@/lib/sca/core/person";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ContactsTransfer } from "./ContactsTransfer";
import { FavoriteStar } from "./FavoriteStar";
import { PersonAvatar } from "./PersonAvatar";
import { FILTER_LABEL, type PeopleListViewProps } from "./peopleListView";

const AVATAR_TONES = [
  { bg: "#e0f2fe", fg: tw.slate800 },
  { bg: "#ffe4e6", fg: tw.rose700 },
  { bg: "#d1fae5", fg: tw.emerald700 },
  { bg: "#e0f2fe", fg: tw.sky700 },
];

/** The web's violet pill for "add person" and the active filter. */
const PILL = "#5b4dff";

export function PeopleDesktopList({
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
  const { width } = useWindowDimensions();
  // iPad (md): the list fills the screen edge to edge; the framed, centred card is for wide screens only.
  const lg = width >= 1024;

  const checkbox = (checked: boolean, label: string, onPress: () => void, mixed = false) => (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: mixed ? "mixed" : checked }} accessibilityLabel={label} onPress={onPress} style={styles.check}>
      <View style={[styles.box, (checked || mixed) && styles.boxOn]}>
        {checked ? <Check size={12} color={tw.white} strokeWidth={3} /> : mixed ? <Minus size={12} color={tw.white} strokeWidth={3} /> : null}
      </View>
    </Pressable>
  );

  return (
    <ScrollView
      style={[styles.screen, lg && styles.screenLg]}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[{ paddingTop: insets.top, paddingBottom: canPick ? 96 : 0 }, lg && styles.contentLg]}
    >
      <View style={[styles.card, lg && styles.cardLg]}>
        <View style={styles.header}>
          <View style={styles.headText}>
            <Text accessibilityRole="header" style={styles.title}>
              {t("sca", "contactsTitle")}
            </Text>
            <Text style={styles.subtitle}>{t("sca", "contactsSubtitle")}</Text>
          </View>
          <View style={styles.headActions}>
            {canPick ? (
              <Pressable accessibilityRole="button" onPress={onDoneSelect} style={styles.pillGhost}>
                <Text style={styles.doneText}>{t("sca", "selectDone")}</Text>
              </Pressable>
            ) : (
              <>
                <ContactsTransfer variant="header" />
                {onAiAdd ? (
                  <Pressable accessibilityRole="button" onPress={onAiAdd} style={styles.pillAi}>
                    <Sparkles size={16} color={tw.blue800} />
                    <Text style={styles.doneText}>{t("sca", "aiAddQuick")}</Text>
                  </Pressable>
                ) : null}
                {onAddPerson ? (
                  <Pressable accessibilityRole="button" onPress={onAddPerson} style={styles.pillAdd}>
                    <UserPlus size={16} color={tw.white} />
                    <Text style={styles.addText}>{t("sca", "addPerson")}</Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </View>
        </View>

        <View style={styles.tools}>
          <View style={styles.searchBox}>
            <Search size={16} color={tw.slate400} />
            <TextInput
              value={query}
              onChangeText={onQuery}
              placeholder={t("sca", "searchPeople")}
              placeholderTextColor={tw.slate400}
              accessibilityLabel={t("sca", "searchPeople")}
              autoCorrect={false}
              style={styles.search}
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "clearSearch")} onPress={() => onQuery("")} hitSlop={8} style={styles.clear}>
                <X size={14} color={tw.slate400} />
              </Pressable>
            ) : null}
          </View>
          <View accessibilityRole="tablist" accessibilityLabel={t("sca", "savedContacts")} style={styles.filters}>
            {SCA_LIST_FILTERS.map((id) => {
              const active = filter === id;
              return (
                <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => onFilter(id)} style={[styles.filter, active && styles.filterOn]}>
                  <Text style={[styles.filterText, active && styles.filterTextOn]}>{t("sca", FILTER_LABEL[id])}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {error ? (
          <View accessibilityRole="alert" style={styles.errorBox}>
            <WifiOff size={24} color={tw.slate400} />
            <Text style={styles.errorText}>{t("sca", "loadError")}</Text>
            {onRetry ? (
              <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
                <Text style={styles.doneText}>{t("sca", "retry")}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {loading ? (
          <View style={styles.block}>
            {Array.from({ length: 4 }, (_, index) => (
              <View key={index} style={styles.skeletonRow}>
                <View style={styles.skeletonAvatar} />
                <View style={styles.skeletonLine} />
              </View>
            ))}
          </View>
        ) : null}

        {!loading && !error && visible.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>{query || !empty ? <SearchX size={28} color={tw.blue600} /> : <Users size={28} color={tw.blue600} />}</View>
            <Text style={styles.emptyTitle}>{t("sca", query ? "emptySearch" : "emptyList")}</Text>
            <Text style={styles.emptyHint}>{t("sca", query ? "searchHint" : "emptyListHint")}</Text>
          </View>
        ) : null}

        {!loading && visible.length > 0 ? (
          <View style={styles.block}>
            <View style={styles.headRow}>
              {canPick
                ? checkbox(allVisiblePicked, t("sca", allVisiblePicked ? "unselectAll" : "selectAll"), onToggleAllVisible, picked.size > 0 && !allVisiblePicked)
                : null}
              <View style={styles.colName}>
                <Text style={styles.th}>
                  {t("sca", "savedContacts")} · {visible.length}
                </Text>
                {canPick ? (
                  <Pressable accessibilityRole="button" onPress={onToggleAllVisible} hitSlop={8}>
                    <Text style={styles.thAction}>{t("sca", allVisiblePicked ? "unselectAll" : "selectAll")}</Text>
                  </Pressable>
                ) : null}
              </View>
              {lg ? <Text style={[styles.th, styles.col]}>{t("sca", "field_title")}</Text> : null}
              <Text style={[styles.th, styles.col]}>{t("sca", "field_company")}</Text>
              <Text style={[styles.th, styles.colPhone]}>{t("sca", "field_phone")}</Text>
              <View style={styles.colCall} />
            </View>
            {visible.map((dossier, index) => {
              const meta = dossierMeta(dossier);
              const names = dossierListNames(dossier);
              const headline = names.primary || t("sca", "unnamed");
              return (
                <Pressable
                  key={dossier.id}
                  onPress={canPick ? () => onTogglePicked(dossier.id) : onOpen ? () => onOpen(dossier) : undefined}
                  {...(canPick ? {} : rowMenu(dossier))}
                  style={({ pressed }) => [styles.tr, pressed && styles.pressed]}
                >
                  {canPick ? checkbox(picked.has(dossier.id), headline, () => onTogglePicked(dossier.id)) : null}
                  <View style={styles.colName}>
                    {canPick ? null : <FavoriteStar on={dossier.isFavorite === true} onToggle={() => onToggleFavorite(dossier)} />}
                    <PersonAvatar dossier={dossier} name={headline} size={44} textSize={12} tone={AVATAR_TONES[index % AVATAR_TONES.length]} />
                    <View style={styles.nameText}>
                      <View style={styles.nameRow}>
                        {dossier.pinnedAt ? <Pin size={14} color={tw.amber600} /> : null}
                        <Text numberOfLines={1} style={styles.name}>
                          {headline}
                        </Text>
                      </View>
                      {names.secondary ? (
                        <Text numberOfLines={1} style={styles.secondary}>
                          {names.secondary}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  {lg ? (
                    <Text numberOfLines={1} style={[styles.td, styles.col]}>
                      {meta.title}
                    </Text>
                  ) : null}
                  <Text numberOfLines={1} style={[styles.td, styles.col]}>
                    {meta.company}
                  </Text>
                  <Text numberOfLines={1} style={[styles.td, styles.colPhone]}>
                    {meta.phone}
                  </Text>
                  <View style={styles.colCall}>
                    {meta.phone ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={t("sca", "callPhone")} onPress={() => void Linking.openURL(`tel:${meta.phone.replace(/\s+/g, "")}`)} style={styles.call}>
                        <Phone size={16} color={tw.blue600} />
                      </Pressable>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tw.white },
  screenLg: { backgroundColor: tw.page },
  contentLg: { padding: 32 },
  card: { width: "100%", backgroundColor: tw.white, padding: 20 },
  cardLg: { maxWidth: 1152, alignSelf: "center", borderRadius: 28, borderWidth: 1, borderColor: "#c9d4f0", padding: 32 },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" },
  headText: { flexShrink: 1 },
  title: { fontFamily: font.bold, fontSize: 32, color: tw.slate900 },
  subtitle: { marginTop: 4, fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  headActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 8 },
  pillGhost: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  doneText: { fontFamily: font.semibold, fontSize: 14, color: tw.blue800 },
  pillAi: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.full, borderWidth: 1, borderColor: tw.blue200, backgroundColor: tw.blue50, paddingHorizontal: 16 },
  pillAdd: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.full, backgroundColor: PILL, paddingHorizontal: 20 },
  addText: { fontFamily: font.semibold, fontSize: 14, color: tw.white },
  tools: { marginTop: 24, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  searchBox: { flexGrow: 1, minWidth: 256, height: 44, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.full, borderWidth: 1, borderColor: tw.slate200, paddingHorizontal: 14 },
  search: { flex: 1, height: 42, fontFamily: font.regular, fontSize: 14, color: tw.slate900 },
  clear: { height: 32, width: 32, alignItems: "center", justifyContent: "center" },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  filter: { height: 40, justifyContent: "center", borderRadius: radius.full, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 16 },
  filterOn: { backgroundColor: PILL, borderColor: PILL },
  filterText: { fontFamily: font.semibold, fontSize: 14, color: tw.slate600 },
  filterTextOn: { color: tw.white },
  errorBox: { marginTop: 32, alignItems: "center", borderRadius: radius.x2, borderWidth: 1, borderColor: "#fee2e2", backgroundColor: "rgba(254,242,242,0.4)", padding: 32 },
  errorText: { marginTop: 12, fontFamily: font.regular, fontSize: 14, color: tw.slate700 },
  retry: { marginTop: 8, minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  block: { marginTop: 24 },
  skeletonRow: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 20 },
  skeletonAvatar: { height: 44, width: 44, borderRadius: 22, backgroundColor: tw.slate100 },
  skeletonLine: { flex: 1, height: 16, borderRadius: 4, backgroundColor: tw.slate100 },
  empty: { marginTop: 40, alignItems: "center", paddingHorizontal: 24, paddingVertical: 40 },
  emptyIcon: { height: 64, width: 64, borderRadius: radius.x3, alignItems: "center", justifyContent: "center", backgroundColor: tw.blue50 },
  emptyTitle: { marginTop: 20, fontFamily: font.semibold, fontSize: 16, color: tw.slate900 },
  emptyHint: { marginTop: 8, maxWidth: 384, textAlign: "center", fontFamily: font.body, fontSize: 14, lineHeight: 24, color: tw.slate500 },
  headRow: { flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tw.slate200, paddingBottom: 16 },
  th: { fontFamily: font.semibold, fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", color: tw.slate400 },
  thAction: { marginLeft: 12, fontFamily: font.semibold, fontSize: 11, color: tw.blue700 },
  tr: { flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tw.slate200, paddingVertical: 16 },
  pressed: { backgroundColor: tw.slate50 },
  check: { height: 32, width: 40, alignItems: "center", justifyContent: "center" },
  box: { height: 16, width: 16, borderRadius: 4, borderWidth: 1, borderColor: tw.slate300, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: tw.blue600, borderColor: tw.blue600 },
  colName: { flex: 2, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 16 },
  col: { flex: 1, minWidth: 0, paddingHorizontal: 12 },
  colPhone: { width: 140, paddingHorizontal: 12 },
  colCall: { width: 48, alignItems: "flex-end" },
  nameText: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { flexShrink: 1, fontFamily: font.semibold, fontSize: 15, color: tw.slate900 },
  secondary: { marginTop: 2, fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  td: { fontFamily: font.regular, fontSize: 14, color: tw.slate600, fontVariant: ["tabular-nums"] },
  call: { height: 40, width: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: tw.blue50 },
});
