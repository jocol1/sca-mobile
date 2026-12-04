import { CalendarSearch } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { isoToViDate, parseLooseViDate, viDateToIso } from "@/lib/sca/core/historyKind";
import { LIBRARY_TAGS, type LibraryTag, type ScaLibraryItem } from "@/lib/sca/core/library";
import { scaRequest } from "@/lib/sca/http";
import { scaErrorText } from "@/lib/sca/i18n/scaText";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { Chip } from "../history/Chip";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";
import { ScaTextInput } from "../ScaTextInput";
import { Labeled } from "./Labeled";

export type LibraryEdit = Partial<Pick<ScaLibraryItem, "title" | "url" | "sourceName" | "capturedAt" | "note" | "tags">>;

/**
 * "Sửa tài liệu": title, link (links and articles), source, date, note and tags. The date of an article can be read
 * from its page ("Lấy ngày từ trang"); only what changed is sent. The caller keys it by item.
 */
export function LibraryEditSheet({ item, onClose, onSave }: { item: ScaLibraryItem; onClose: () => void; onSave: (edit: LibraryEdit) => Promise<unknown> }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(item.title);
  const [url, setUrl] = useState(item.url);
  const [sourceName, setSourceName] = useState(item.sourceName);
  const [date, setDate] = useState(() => isoToViDate(item.capturedAt.slice(0, 10)));
  const [note, setNote] = useState(item.note);
  const [tags, setTags] = useState<LibraryTag[]>(item.tags);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasUrl = item.kind === "link" || item.kind === "article";
  const validUrl = /^https?:\/\//i.test(url.trim());

  async function readDate() {
    if (!validUrl) return;
    setReading(true);
    setHint(null);
    try {
      const response = await scaRequest("/api/sca/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pageDate", url: url.trim() }),
      });
      const body = (await response.json().catch(() => null)) as { date?: string | null } | null;
      if (body?.date) {
        setDate(isoToViDate(body.date));
        setHint(t("sca", "libraryDateFound"));
      } else setHint(t("sca", "libraryDateNone"));
    } catch {
      setHint(t("sca", "libraryDateNone"));
    } finally {
      setReading(false);
    }
  }

  async function submit() {
    setError(null);
    if (!title.trim()) {
      setError(t("sca", "libraryNeedTitle"));
      return;
    }
    if (hasUrl && !validUrl) {
      setError(t("sca", "libraryNeedUrl"));
      return;
    }
    const day = date.trim() ? parseLooseViDate(date) : "";
    if (date.trim() && !day) {
      setError(t("sca", "relNeedDate"));
      return;
    }
    const edit: LibraryEdit = {};
    if (title.trim() !== item.title) edit.title = title.trim();
    if (hasUrl && url.trim() !== item.url) edit.url = url.trim();
    if (sourceName.trim() !== item.sourceName) edit.sourceName = sourceName.trim();
    if (day && viDateToIso(day) !== item.capturedAt.slice(0, 10)) edit.capturedAt = viDateToIso(day);
    if (note.trim() !== item.note) edit.note = note.trim();
    if (tags.join(",") !== item.tags.join(",")) edit.tags = tags;
    if (Object.keys(edit).length === 0) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      await onSave(edit);
      onClose();
    } catch (err) {
      setError(scaErrorText(err, "librarySaveFail"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScaSheet open onClose={onClose} title={t("sca", "libraryEditTitle")} size="wide">
      <View style={styles.form}>
        <Labeled label={t("sca", "historyTitle")}>
          <ScaTextInput accessibilityLabel={t("sca", "historyTitle")} value={title} onChangeText={setTitle} minRows={1} maxLength={200} />
        </Labeled>
        {hasUrl ? (
          <Labeled label={t("sca", "libraryUrl")}>
            <ScaTextInput accessibilityLabel={t("sca", "libraryUrl")} value={url} onChangeText={setUrl} inputMode="url" autoCapitalize="none" autoCorrect={false} placeholder="https://" maxLength={2000} />
          </Labeled>
        ) : null}
        <Labeled label={t("sca", "librarySource")}>
          <ScaTextInput accessibilityLabel={t("sca", "librarySource")} value={sourceName} onChangeText={setSourceName} maxLength={120} />
        </Labeled>
        <Labeled label={t("sca", "historyDate")}>
          <View style={styles.dateRow}>
            <ScaTextInput accessibilityLabel={t("sca", "historyDate")} value={date} onChangeText={setDate} placeholder={t("sca", "historyDatePh")} maxLength={10} style={styles.date} />
            {hasUrl ? <ScaButton kind="ghost" Icon={CalendarSearch} label={t("sca", "libraryDateRead")} busy={reading} disabled={!validUrl} onPress={() => void readDate()} /> : null}
          </View>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </Labeled>
        <Labeled label={t("sca", "libraryNote")}>
          <ScaTextInput accessibilityLabel={t("sca", "libraryNote")} value={note} onChangeText={setNote} minRows={3} maxLength={2000} />
        </Labeled>
        <View style={styles.wrap}>
          {LIBRARY_TAGS.map((id) => (
            <Chip
              key={id}
              active={tags.includes(id)}
              label={t("sca", `libraryTag_${id}`)}
              onPress={() => setTags((current) => (current.includes(id) ? current.filter((tag) => tag !== id) : [...current, id]))}
            />
          ))}
        </View>
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <ScaButton kind="ghost" label={t("sca", "cancel")} onPress={onClose} />
          <ScaButton label={t("sca", busy ? "saving" : "historySave")} disabled={busy} onPress={() => void submit()} />
        </View>
      </View>
    </ScaSheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  dateRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  date: { width: 140 },
  hint: { fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
