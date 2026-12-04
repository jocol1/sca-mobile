import { ClipboardPaste, FileUp } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { pasteLibraryImage, pickLibraryFile } from "@/lib/sca/client/pickLibraryFile";
import type { ScaPickedFile } from "@/lib/sca/client/pickedFile";
import { isoToViDate, parseLooseViDate, viDateToIso } from "@/lib/sca/core/historyKind";
import { findLibraryDuplicate, LIBRARY_KINDS, LIBRARY_TAGS, type LibraryDraft, type LibraryKind, type LibraryTag, type ScaLibraryItem } from "@/lib/sca/core/library";
import { scaRequest } from "@/lib/sca/http";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import { Chip } from "../history/Chip";
import { ScaButton } from "../ScaButton";
import { ScaSheet } from "../ScaSheet";
import { ScaTextInput } from "../ScaTextInput";
import { KIND_ICON } from "./kinds";
import { Labeled } from "./Labeled";

const MAX_BYTES = 50 * 1024 * 1024;

type LibraryAddSheetProps = {
  open: boolean;
  onClose: () => void;
  preset: LibraryKind | null;
  busy: boolean;
  error: string | null;
  items: ScaLibraryItem[];
  onCreate: (draft: LibraryDraft) => Promise<unknown>;
  onUpload: (kind: Extract<LibraryKind, "file" | "image">, file: ScaPickedFile, extra: { title?: string; note?: string; tags?: LibraryTag[] }) => Promise<unknown>;
};

/** "Thêm tài liệu". The caller gives a new key on each opening, so the form starts empty. */
export function LibraryAddSheet({ open, onClose, preset, busy, error, items, onCreate, onUpload }: LibraryAddSheetProps) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<LibraryKind>(preset ?? "link");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  // "Ngày đăng": read from the article as soon as a link is pasted; left empty when the page does not say.
  const [published, setPublished] = useState("");
  const [readingDate, setReadingDate] = useState(false);
  const dateFor = useRef("");
  /** The title last filled in from a page, so a new link can replace it but never what the user typed. */
  const autoTitle = useRef("");
  const [pasting, setPasting] = useState(false);
  const [sourceName, setSourceName] = useState("");
  const [note, setNote] = useState("");
  const [tags, setTags] = useState<LibraryTag[]>([]);
  const [picked, setPicked] = useState<{ file: ScaPickedFile; preview: string | null } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const needsFile = kind === "file" || kind === "image";
  const needsUrl = kind === "link" || kind === "article";
  // A document chosen as "file" is not a picture: it does not carry over to the image kind.
  const file = picked && needsFile && (kind === "file" || picked.file.type.startsWith("image/")) ? picked.file : null;

  useEffect(() => {
    const link = url.trim();
    if (!open || !needsUrl || !/^https?:\/\/\S+\.\S+/i.test(link) || dateFor.current === link) return;
    const timer = setTimeout(async () => {
      dateFor.current = link;
      setReadingDate(true);
      try {
        const response = await scaRequest("/api/sca/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "pageDate", url: link }),
        });
        const body = (await response.json().catch(() => null)) as { date?: string | null; title?: string | null } | null;
        if (dateFor.current !== link) return;
        if (body?.date) setPublished(isoToViDate(body.date));
        // The article's title goes into "Tiêu đề" unless the user already typed one (an earlier auto title is replaced).
        const pageTitle = body?.title?.trim();
        if (pageTitle) {
          const previous = autoTitle.current;
          setTitle((current) => (!current.trim() || current === previous ? pageTitle : current));
          autoTitle.current = pageTitle;
        }
      } catch {
        /* no date: the server tries again on save, then uses today */
      } finally {
        setReadingDate(false);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [url, needsUrl, open]);

  async function choose() {
    setLocalError(null);
    try {
      const next = await pickLibraryFile(kind === "image" ? "image" : "file");
      if (!next) return;
      if (next.size > MAX_BYTES) {
        setLocalError(t("sca", "libraryTooBig"));
        return;
      }
      setPicked({ file: next, preview: next.type.startsWith("image/") ? next.uri : null });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t("sca", "librarySaveFail"));
    }
  }

  async function paste() {
    setLocalError(null);
    setPasting(true);
    try {
      const next = await pasteLibraryImage();
      if (!next) {
        setLocalError(t("sca", "libraryPasteNone"));
        return;
      }
      if (next.file.size > MAX_BYTES) {
        setLocalError(t("sca", "libraryTooBig"));
        return;
      }
      setPicked(next);
      const stamp = new Date();
      const pad = (value: number) => String(value).padStart(2, "0");
      const label = `${pad(stamp.getDate())}/${pad(stamp.getMonth() + 1)}/${stamp.getFullYear()} ${pad(stamp.getHours())}:${pad(stamp.getMinutes())}`;
      if (!title.trim()) setTitle(`${t("sca", "libraryPastedTitle")} ${label}`);
    } catch {
      // Refused, or the clipboard holds no readable picture.
      setLocalError(t("sca", "libraryPasteDenied"));
    } finally {
      setPasting(false);
    }
  }

  async function submit() {
    setLocalError(null);
    const heading = title.trim() || file?.name.replace(/\.[^.]+$/, "") || "";
    if (!heading) {
      setLocalError(t("sca", "libraryNeedTitle"));
      return;
    }
    const date = needsUrl && published.trim() ? parseLooseViDate(published) : "";
    if (needsUrl && published.trim() && !date) {
      setLocalError(t("sca", "relNeedDate"));
      return;
    }
    if (findLibraryDuplicate(items, { kind, title: heading, url: needsUrl ? url : "", fileName: file?.name, sizeBytes: file?.size, note })) {
      setLocalError(t("sca", "libraryDup"));
      return;
    }
    if (needsFile && !file) {
      setLocalError(t("sca", "libraryNeedFile"));
      return;
    }
    setSubmitting(true);
    try {
      if (kind === "file" || kind === "image") await onUpload(kind, file!, { title: heading, note, tags });
      else await onCreate({ kind, title: heading, url: needsUrl ? url : undefined, sourceName, note, tags, capturedAt: date ? viDateToIso(date) : undefined });
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t("sca", "librarySaveFail"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScaSheet open={open} onClose={onClose} title={t("sca", "libraryAdd")} description={t("sca", "libraryHint")} size="wide">
      <View style={styles.form}>
        <View style={styles.wrap}>
          {LIBRARY_KINDS.map((id) => (
            <Chip key={id} role="radio" active={kind === id} label={t("sca", `libraryKind_${id}`)} Icon={KIND_ICON[id]} onPress={() => setKind(id)} />
          ))}
        </View>
        <Labeled label={t("sca", "historyTitle")}>
          <ScaTextInput accessibilityLabel={t("sca", "historyTitle")} value={title} onChangeText={setTitle} minRows={1} maxLength={200} />
        </Labeled>
        {needsUrl ? (
          <>
            <Labeled label={t("sca", "libraryUrl")}>
              <ScaTextInput accessibilityLabel={t("sca", "libraryUrl")} value={url} onChangeText={setUrl} inputMode="url" autoCapitalize="none" autoCorrect={false} placeholder="https://" maxLength={2000} />
            </Labeled>
            <Labeled label={t("sca", "libraryPublished")}>
              <View style={styles.dateRow}>
                <ScaTextInput accessibilityLabel={t("sca", "libraryPublished")} value={published} onChangeText={setPublished} placeholder={t("sca", "historyDatePh")} maxLength={10} style={styles.date} />
                <Text style={styles.hint}>{t("sca", readingDate ? "libraryDateReading" : published ? "libraryDateFound" : "libraryPublishedHint")}</Text>
              </View>
            </Labeled>
          </>
        ) : null}
        {kind === "image" ? (
          <View style={styles.paste}>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: pasting || submitting }} disabled={pasting || submitting} onPress={() => void paste()} style={[styles.pasteButton, (pasting || submitting) && styles.off]}>
              {pasting ? <ActivityIndicator size="small" color={tw.white} /> : <ClipboardPaste size={16} color={tw.white} />}
              <Text style={styles.pasteText}>{t("sca", "libraryPasteButton")}</Text>
            </Pressable>
            <Text style={styles.pasteHint}>{t("sca", "libraryPasteHint")}</Text>
          </View>
        ) : null}
        {needsFile ? (
          <Labeled label={t("sca", "libraryFile")}>
            <View style={styles.fileRow}>
              {file && picked?.preview ? <Image accessibilityIgnoresInvertColors source={{ uri: picked.preview }} style={styles.thumb} /> : null}
              <ScaButton kind="ghost" Icon={FileUp} label={t("sca", "libraryFile")} disabled={submitting} onPress={() => void choose()} />
              {file ? <Text style={styles.fileName}>{file.name}</Text> : null}
            </View>
          </Labeled>
        ) : null}
        {kind !== "note" ? (
          <Labeled label={t("sca", "librarySource")}>
            <ScaTextInput accessibilityLabel={t("sca", "librarySource")} value={sourceName} onChangeText={setSourceName} minRows={1} maxLength={120} />
          </Labeled>
        ) : null}
        <Labeled label={t("sca", "libraryNote")}>
          <ScaTextInput accessibilityLabel={t("sca", "libraryNote")} value={note} onChangeText={setNote} minRows={kind === "note" ? 5 : 3} maxLength={2000} />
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
        {localError || error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {localError || error}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <ScaButton kind="ghost" label={t("sca", "cancel")} onPress={onClose} />
          <ScaButton label={t("sca", busy || submitting ? "saving" : "historySave")} disabled={busy || submitting} onPress={() => void submit()} />
        </View>
      </View>
    </ScaSheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  date: { width: 140 },
  hint: { flex: 1, fontFamily: font.regular, fontSize: 12, color: tw.slate500 },
  paste: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, borderRadius: radius.xl, borderWidth: 1, borderStyle: "dashed", borderColor: tw.blue200, backgroundColor: tw.blue50, paddingHorizontal: 12, paddingVertical: 10 },
  pasteButton: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.xl, backgroundColor: tw.blue700, paddingHorizontal: 16 },
  pasteText: { fontFamily: font.semibold, fontSize: 14, color: tw.white },
  pasteHint: { flexGrow: 1, flexShrink: 1, flexBasis: 160, fontFamily: font.regular, fontSize: 14, color: tw.blue800 },
  fileRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  thumb: { height: 80, width: 80, borderRadius: radius.lg, backgroundColor: tw.slate100 },
  fileName: { flexGrow: 1, flexShrink: 1, fontFamily: font.regular, fontSize: 14, color: tw.slate600 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  off: { opacity: 0.5 },
});
