import { useQuery } from "@tanstack/react-query";
import { Pencil, Sparkles, Star } from "lucide-react-native";
import { useState } from "react";
import { Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { formatLibraryDate, hostOf, type ScaLibraryItem } from "@/lib/sca/core/library";
import { scaRequest } from "@/lib/sca/http";
import { scaErrorText } from "@/lib/sca/i18n/scaText";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { ScaButton } from "../ScaButton";
import { KIND_ICON, KIND_TONE } from "./kinds";

async function signedUrl(dossierId: string, itemId: string, download = false): Promise<string> {
  const response = await scaRequest(`/api/sca/library?id=${encodeURIComponent(dossierId)}&item=${encodeURIComponent(itemId)}${download ? "&download=1" : ""}`);
  const body = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (!response.ok || !body?.url) throw new Error(scaErrorText(body?.error, "errorGeneric"));
  return body.url;
}

/** One document: preview, AI summary and what can be done with it. */
export function LibraryDetail({
  item,
  dossierId,
  busy,
  summarizing,
  error,
  onPin,
  onEdit,
  onSummarize,
  onSetAvatar,
  onRemove,
}: {
  item: ScaLibraryItem;
  dossierId: string;
  busy: boolean;
  summarizing: boolean;
  error: string | null;
  onPin: () => void;
  onEdit: () => void;
  onSummarize: () => void;
  onSetAvatar?: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const [openError, setOpenError] = useState<string | null>(null);
  const preview = useQuery({
    queryKey: ["sca", "library-file", item.id],
    enabled: item.kind === "image" && Boolean(item.storagePath),
    // The signed link lasts an hour.
    staleTime: 50 * 60_000,
    queryFn: () => signedUrl(dossierId, item.id),
  });

  async function openOriginal(download = false) {
    setOpenError(null);
    try {
      await Linking.openURL(item.url && !download ? item.url : await signedUrl(dossierId, item.id, download));
    } catch (err) {
      setOpenError(scaErrorText(err, "errorGeneric"));
    }
  }

  const Icon = KIND_ICON[item.kind];
  const tone = KIND_TONE[item.kind];
  const source = item.sourceName || hostOf(item.url);
  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <View style={[styles.badge, { backgroundColor: tone.background }]}>
          <Icon size={16} color={tone.ink} />
        </View>
        <View style={styles.headText}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.meta}>
            {t("sca", `libraryKind_${item.kind}`)}
            {source ? ` · ${source}` : ""}
            {` · ${formatLibraryDate(item.capturedAt)}`}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t("sca", item.pinned ? "libraryUnpin" : "libraryPin")} onPress={onPin} style={styles.iconButton}>
          <Star size={18} color={item.pinned ? tw.amber500 : tw.slate400} fill={item.pinned ? tw.amber500 : "none"} />
        </Pressable>
      </View>
      {item.kind === "image" && preview.data ? (
        <Image accessibilityIgnoresInvertColors source={{ uri: preview.data }} resizeMode="cover" style={styles.preview} />
      ) : item.note ? (
        <Text style={styles.note}>{item.note}</Text>
      ) : item.url ? (
        <Text numberOfLines={1} style={styles.url}>
          {item.url}
        </Text>
      ) : null}
      <View style={styles.summary}>
        <View style={styles.summaryHead}>
          <Text style={styles.summaryTitle}>{t("sca", "librarySummary")}</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: summarizing }} disabled={summarizing} onPress={onSummarize} style={[styles.summarize, summarizing && styles.off]}>
            <Sparkles size={14} color={tw.blue800} />
            <Text style={styles.summarizeText}>{t("sca", summarizing ? "librarySummarizing" : item.aiSummary ? "librarySummarizeAgain" : "librarySummarize")}</Text>
          </Pressable>
        </View>
        {item.aiSummary ? <Text style={styles.summaryText}>{item.aiSummary}</Text> : <Text style={styles.summaryEmpty}>{t("sca", "librarySummaryEmpty")}</Text>}
      </View>
      {error || openError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {openError || error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {item.url || item.storagePath ? <ScaButton label={t("sca", "libraryOpen")} onPress={() => void openOriginal()} /> : null}
        {item.storagePath ? <ScaButton kind="ghost" label={t("sca", "libraryDownload")} onPress={() => void openOriginal(true)} /> : null}
        {onSetAvatar ? <ScaButton kind="ghost" label={t("sca", "librarySetAvatar")} disabled={busy} onPress={onSetAvatar} /> : null}
        <ScaButton kind="ghost" Icon={Pencil} label={t("sca", "edit")} disabled={busy} onPress={onEdit} />
        <ScaButton kind="danger" label={t("sca", "delete")} disabled={busy} onPress={onRemove} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 16 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  badge: { height: 40, width: 40, borderRadius: radius.xl, alignItems: "center", justifyContent: "center" },
  headText: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: tw.slate900 },
  meta: { marginTop: 4, fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  iconButton: { height: 40, width: 40, alignItems: "center", justifyContent: "center" },
  preview: { height: 224, width: "100%", borderRadius: radius.x2, backgroundColor: tw.slate100 },
  note: { borderRadius: radius.x2, backgroundColor: tw.slate50, paddingHorizontal: 12, paddingVertical: 12, fontFamily: font.regular, fontSize: 14, lineHeight: 24, color: tw.slate700 },
  url: { fontFamily: font.regular, fontSize: 14, color: tw.blue700 },
  summary: { borderRadius: radius.x2, borderWidth: 1, borderColor: tw.blue100, backgroundColor: tw.blue50, padding: 12, gap: 8 },
  summaryHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  summaryTitle: { fontFamily: font.semibold, fontSize: 14, color: tw.blue800 },
  summarize: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 },
  summarizeText: { fontFamily: font.semibold, fontSize: 12, color: tw.blue800 },
  summaryText: { fontFamily: font.regular, fontSize: 14, lineHeight: 24, color: tw.slate700 },
  summaryEmpty: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: tw.slate500 },
  error: { fontFamily: font.regular, fontSize: 14, color: tw.red700 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  off: { opacity: 0.5 },
});
