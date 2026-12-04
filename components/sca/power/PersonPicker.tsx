import { useQuery } from "@tanstack/react-query";
import { Search, UserSearch } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { dossierHeadline, dossierMatchesQuery, dossierMeta, dossierSubtitle } from "@/lib/sca/core/person";
import { sourceHitKey, type ScaSourceHit } from "@/lib/sca/core/search";
import { scaRequest } from "@/lib/sca/http";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaDossier } from "@/lib/sca/types";
import { ScaSheet } from "../ScaSheet";

type Candidate = { key: string; name: string; detail: string; kind: "smart" | "source" };

const SHOWN_MAX = 30;
const SOURCE_MIN_CHARS = 2;

/**
 * "Chọn từ danh bạ" beside typing a name on the power map: search Smart contacts (already loaded) and
 * Contact Sources (as you type), tap one to add the name. Typed names stay possible too.
 */
export function PersonPicker({
  dossiers,
  exclude,
  taken,
  onPick,
}: {
  dossiers: ScaDossier[];
  /** The person whose map this is (never listed). */
  exclude: string;
  /** Names already in the role (greyed out). */
  taken: string[];
  onPick: (name: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [settled, setSettled] = useState("");

  // Contact Sources are searched on the server, after a short pause in typing.
  useEffect(() => {
    const timer = setTimeout(() => setSettled(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const search = useQuery({
    queryKey: ["sca", "sourceSearch", settled],
    enabled: open && settled.length >= SOURCE_MIN_CHARS,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      const response = await scaRequest("/api/sca/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: settled }) });
      const data = (await response.json().catch(() => null)) as { hits?: ScaSourceHit[] } | null;
      return response.ok ? (data?.hits ?? []) : [];
    },
  });

  const words = query.trim();
  const self = exclude.trim().toLowerCase();
  const smart = (words ? dossiers.filter((dossier) => dossierMatchesQuery(dossier, words)) : dossiers).map<Candidate>((dossier) => ({
    key: `smart:${dossier.id}`,
    name: dossierHeadline(dossier),
    detail: dossierSubtitle(dossierMeta(dossier)),
    kind: "smart",
  }));
  const external = (words.length >= SOURCE_MIN_CHARS ? (search.data ?? []) : []).map<Candidate>((hit) => ({
    key: `source:${sourceHitKey(hit)}`,
    name: hit.full_name,
    detail: [hit.job_title, hit.company, hit.city].filter(Boolean).join(" · "),
    kind: "source",
  }));
  const seen = new Set<string>();
  const candidates = [...smart, ...external]
    .filter((item) => item.name.trim() && item.name.trim().toLowerCase() !== self)
    .filter((item) => {
      const id = item.name.trim().toLowerCase();
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, SHOWN_MAX);
  const takenLower = taken.map((name) => name.trim().toLowerCase());

  function close() {
    setOpen(false);
    setQuery("");
  }

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={styles.trigger}>
        <UserSearch size={16} color={tw.blue700} />
        <Text style={styles.triggerText}>{t("sca", "powerPick")}</Text>
      </Pressable>
      <ScaSheet open={open} onClose={close} title={t("sca", "powerPick")} closeOnOutside>
        <View style={styles.search}>
          <Search size={16} color={tw.slate400} />
          <TextInput value={query} onChangeText={setQuery} placeholder={t("sca", "powerPickSearch")} placeholderTextColor={tw.slate400} accessibilityLabel={t("sca", "powerPickSearch")} style={styles.input} />
        </View>
        {candidates.map((item) => {
          const already = takenLower.includes(item.name.trim().toLowerCase());
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ disabled: already, selected: already }}
              disabled={already}
              onPress={() => {
                onPick(item.name);
                close();
              }}
              style={({ pressed }) => [styles.row, pressed && styles.rowDown, already && styles.off]}
            >
              <View style={styles.rowText}>
                <Text numberOfLines={1} style={styles.name}>
                  {item.name}
                </Text>
                {item.detail ? (
                  <Text numberOfLines={1} style={styles.detail}>
                    {item.detail}
                  </Text>
                ) : null}
              </View>
              <Text style={[styles.kind, item.kind === "smart" ? styles.kindSmart : styles.kindSource]}>{t("sca", item.kind === "smart" ? "powerPickSmart" : "powerPickSource")}</Text>
            </Pressable>
          );
        })}
        {candidates.length === 0 ? <Text style={styles.none}>{search.isFetching ? t("sca", "powerPickLoading") : t("sca", "smartTargetNone")}</Text> : null}
      </ScaSheet>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.xl, paddingHorizontal: 8 },
  triggerText: { fontFamily: font.semibold, fontSize: 14, color: tw.blue700 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, borderRadius: radius.full, borderWidth: 1, borderColor: tw.slate200, paddingHorizontal: 12, marginBottom: 4 },
  input: { flex: 1, minWidth: 0, height: 42, padding: 0, fontFamily: font.regular, fontSize: 16, color: tw.slate900 },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.lg, paddingHorizontal: 8, paddingVertical: 6 },
  rowDown: { backgroundColor: tw.blue50 },
  off: { opacity: 0.4 },
  rowText: { flex: 1, minWidth: 0 },
  name: { fontFamily: font.medium, fontSize: 14, color: tw.slate900 },
  detail: { fontFamily: font.regular, fontSize: 11, color: tw.slate500 },
  kind: { overflow: "hidden", borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 2, fontFamily: font.semibold, fontSize: 10 },
  kindSmart: { backgroundColor: tw.blue50, color: tw.blue800 },
  kindSource: { backgroundColor: "#ecfdf5", color: "#047857" },
  none: { paddingHorizontal: 8, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
});
