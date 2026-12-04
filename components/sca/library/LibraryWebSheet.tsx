import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { hostOf, normalizeLibraryUrl, type LibraryDraft, type ScaLibraryItem } from "@/lib/sca/core/library";
import { networkLabel, type PersonWebHit, type PersonWebResult } from "@/lib/sca/core/personWeb";
import { scaRequest } from "@/lib/sca/http";
import { scaErrorText } from "@/lib/sca/i18n/scaText";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { CheckBox, CheckMark } from "../CheckBox";
import { Chip } from "../history/Chip";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";
import { ScaTextInput } from "../ScaTextInput";

type LibraryWebSheetProps = {
  onClose: () => void;
  dossierId: string;
  /** Their number from the dossier: opt-in search by number. */
  phone?: string;
  items: ScaLibraryItem[];
  onAdd: (draft: LibraryDraft) => Promise<unknown>;
};

type OnlineResult = PersonWebResult & { summary?: string };
type ResultTab = "all" | "social" | "forum" | "web";

const EMPTY: OnlineResult = { web: [], social: [], summary: "" };

function socialHits(result: OnlineResult) {
  return result.social.filter((hit) => hit.network !== "forum");
}

function forumHits(result: OnlineResult) {
  return result.social.filter((hit) => hit.network === "forum");
}

function hitsForTab(result: OnlineResult, tab: ResultTab) {
  if (tab === "social") return socialHits(result);
  if (tab === "forum") return forumHits(result);
  if (tab === "web") return result.web;
  return [...socialHits(result), ...forumHits(result), ...result.web];
}

function defaultTab(result: OnlineResult): ResultTab {
  if (socialHits(result).length) return "social";
  if (forumHits(result).length) return "forum";
  if (result.web.length) return "web";
  return "all";
}

/**
 * "Tìm trên mạng": opens with what the web has on this person and their social profiles. The user ticks the ones that
 * really are this person; nothing is saved by itself. Mounted only while open.
 */
export function LibraryWebSheet({ onClose, dossierId, phone, items, onAdd }: LibraryWebSheetProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  /** The typed search that was sent; empty = the search on this person. */
  const [sent, setSent] = useState("");
  const [withPhone, setWithPhone] = useState(Boolean(phone));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [chosenTab, setTab] = useState<ResultTab | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const search = useQuery({
    queryKey: ["sca", "library-web", dossierId, sent, withPhone],
    retry: false,
    // Each opening searches again.
    gcTime: 0,
    staleTime: Infinity,
    queryFn: async (): Promise<OnlineResult> => {
      const response = await scaRequest("/api/sca/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sent ? { action: "search", dossierId, query: sent, withPhone } : { action: "person", dossierId, withPhone }),
      });
      const data = (await response.json().catch(() => null)) as (OnlineResult & { error?: string }) | null;
      if (!response.ok || !data) throw new Error(scaErrorText(data?.error, "libraryWebFail"));
      return { web: data.web ?? [], social: data.social ?? [], summary: data.summary ?? "" };
    },
  });

  const result = search.data ?? EMPTY;
  const busy = search.isFetching || saving;
  const tab = chosenTab ?? defaultTab(result);
  const known = new Set(items.map((item) => normalizeLibraryUrl(item.url)).filter(Boolean));
  const all = [...result.web, ...result.social];
  const visible = hitsForTab(result, tab);
  const pickable = visible.filter((hit) => !known.has(normalizeLibraryUrl(hit.url)));
  const allPicked = pickable.length > 0 && pickable.every((hit) => picked.has(hit.url));
  const searchError = search.error ? scaErrorText(search.error, "libraryWebFail") : search.data && all.length === 0 ? t("sca", "libraryWebEmpty") : null;
  const error = saveError ?? (search.isFetching ? null : searchError);

  function startOver() {
    setPicked(new Set());
    setTab(null);
    setSaveError(null);
  }

  function run() {
    const next = query.trim();
    if (!next || busy) return;
    startOver();
    if (next === sent) void search.refetch();
    else setSent(next);
  }

  function toggle(url: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  }

  async function addPicked() {
    setSaving(true);
    setSaveError(null);
    try {
      const saved = new Set(known);
      for (const hit of all.filter((item) => picked.has(item.url))) {
        const key = normalizeLibraryUrl(hit.url);
        if (saved.has(key)) continue;
        await onAdd(
          hit.network
            ? { kind: "link", title: hit.title, url: hit.url, sourceName: networkLabel(hit.network), note: hit.snippet || undefined }
            : { kind: "article", title: hit.title, url: hit.url, sourceName: hostOf(hit.url), note: hit.snippet || undefined },
        );
        saved.add(key);
      }
      onClose();
    } catch (err) {
      setSaveError(scaErrorText(err, "librarySaveFail"));
    } finally {
      setSaving(false);
    }
  }

  const tabs: { id: ResultTab; label: string; count: number }[] = [
    { id: "all", label: t("sca", "libraryKindAll"), count: all.length },
    { id: "social", label: t("sca", "libraryWebSocial"), count: socialHits(result).length },
    { id: "forum", label: t("sca", "libraryWebForums"), count: forumHits(result).length },
    { id: "web", label: t("sca", "libraryWebAbout"), count: result.web.length },
  ];

  const row = (hit: PersonWebHit) => {
    const already = known.has(normalizeLibraryUrl(hit.url));
    return (
      <View key={hit.url} style={[styles.hit, already && styles.already]}>
        <CheckBox checked={!already && picked.has(hit.url)} disabled={already} label={hit.title} onPress={() => toggle(hit.url)} />
        <View style={styles.hitText}>
          <Pressable disabled={already} onPress={() => toggle(hit.url)} style={styles.hitBody}>
            <View style={styles.hitTop}>
              {hit.network ? <Text style={[styles.tag, styles.network]}>{networkLabel(hit.network)}</Text> : null}
              {hit.match === "strong" ? (
                <Text style={[styles.tag, styles.strong]}>{t("sca", "libraryWebMatch")}</Text>
              ) : hit.match === "name" ? (
                <Text style={[styles.tag, styles.maybe]}>{t("sca", "libraryWebMaybe")}</Text>
              ) : null}
              <Text style={styles.hitTitle}>{hit.title}</Text>
            </View>
            {hit.snippet ? (
              <Text numberOfLines={2} style={styles.snippet}>
                {hit.snippet}
              </Text>
            ) : null}
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(hit.url).catch(() => undefined)} hitSlop={6}>
            <Text numberOfLines={1} style={styles.host}>
              {already ? t("sca", "libraryAlready") : hostOf(hit.url)}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <ScaSheet open onClose={onClose} title={t("sca", "libraryWeb")} description={t("sca", "libraryWebHint")} size="wide">
      <View style={styles.form}>
        <View style={styles.searchRow}>
          <ScaTextInput value={query} onChangeText={setQuery} onSubmitEditing={run} returnKeyType="search" placeholder={t("sca", "libraryWebCustomPh")} accessibilityLabel={t("sca", "libraryWebCustomPh")} style={styles.search} />
          <ScaButton label={t("sca", search.isFetching ? "libraryWebSearching" : "libraryWebSearch")} disabled={busy || !query.trim()} onPress={run} />
        </View>
        {phone ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: withPhone, disabled: busy }}
            aria-checked={withPhone}
            disabled={busy}
            onPress={() => {
              startOver();
              setWithPhone(!withPhone);
            }}
            style={styles.check}
          >
            <CheckMark checked={withPhone} />
            <Text style={styles.checkText}>{t("sca", "libraryWebByPhone").replace("{phone}", phone)}</Text>
          </Pressable>
        ) : null}
        {search.isFetching && all.length === 0 ? <Text style={styles.muted}>{t("sca", "libraryWebSearching")}</Text> : null}
        {result.summary ? (
          <View style={styles.summary}>
            <Text style={styles.summaryLabel}>{t("sca", "libraryWebSummary")}</Text>
            <Text style={styles.summaryText}>{result.summary}</Text>
          </View>
        ) : null}
        {all.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
            {tabs.map((item) => (
              <Chip key={item.id} active={tab === item.id} label={`${item.label} ${item.count}`} onPress={() => setTab(item.id)} />
            ))}
          </ScrollView>
        ) : null}
        {pickable.length > 0 ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: allPicked }}
            aria-checked={allPicked}
            onPress={() => setPicked(allPicked ? new Set() : new Set(pickable.map((hit) => hit.url)))}
            style={styles.check}
          >
            <CheckMark checked={allPicked} />
            <Text style={styles.checkStrong}>{t("sca", allPicked ? "libraryWebUnselectAll" : "libraryWebSelectAll")}</Text>
            <Text style={styles.muted}>({pickable.length})</Text>
          </Pressable>
        ) : null}
        {visible.length > 0 ? <View>{visible.map(row)}</View> : all.length > 0 ? <Text style={styles.muted}>{t("sca", "libraryWebEmptyTab")}</Text> : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {picked.size > 0 ? (
          <View style={styles.actions}>
            <ScaButton kind="ghost" label={t("sca", "cancel")} onPress={onClose} />
            <ScaButton label={`${t("sca", "libraryWebAdd")} (${picked.size})`} disabled={busy} onPress={() => void addPicked()} />
          </View>
        ) : null}
      </View>
    </ScaSheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  searchRow: { flexDirection: "row", gap: 8 },
  search: { flex: 1, minWidth: 0 },
  check: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36 },
  checkText: { flexShrink: 1, fontFamily: font.regular, fontSize: 14, color: tw.slate700 },
  checkStrong: { fontFamily: font.medium, fontSize: 14, color: tw.slate800 },
  muted: { fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  summary: { borderRadius: radius.x2, backgroundColor: tw.violet50, paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  summaryLabel: { fontFamily: font.semibold, fontSize: 12, color: tw.violet700 },
  summaryText: { fontFamily: font.regular, fontSize: 14, lineHeight: 24, color: tw.slate800 },
  tabs: { gap: 6 },
  hit: { flexDirection: "row", alignItems: "flex-start", gap: 6, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: tw.slate100 },
  already: { opacity: 0.5 },
  hitText: { flex: 1, minWidth: 0, paddingTop: 8, gap: 4 },
  hitBody: { gap: 2 },
  hitTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  tag: { overflow: "hidden", borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 2, fontFamily: font.semibold, fontSize: 11 },
  network: { backgroundColor: tw.blue50, color: tw.blue700 },
  strong: { backgroundColor: tw.emerald50, color: tw.emerald700 },
  maybe: { backgroundColor: tw.amber50, color: tw.amber700 },
  hitTitle: { fontFamily: font.semibold, fontSize: 14, color: tw.slate900 },
  snippet: { fontFamily: font.regular, fontSize: 12, lineHeight: 20, color: tw.slate600 },
  host: { fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  error: { fontFamily: font.regular, fontSize: 14, color: tw.red700 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
