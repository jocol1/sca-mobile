import { useEffect, useMemo, useState } from "react";
import { peekPendingScaDraft, takePendingScaDraft, takePendingScaDraftFor } from "@/lib/sca/assistantBridge";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight, ChevronDown, FileText, ScanLine, Search, UserPlus, UserRoundPen } from "lucide-react-native";
import { ScreenHeader } from "../components/ScreenHeader";
import { SCA_DOSSIERS_KEY, useScaDossierList } from "../hooks/sca/useScaDossierList";
import { useAuth } from "../lib/auth";
import { pickLibraryFile } from "../lib/sca/client/pickLibraryFile";
import { pickedFileText } from "../lib/sca/client/pickedFile";
import { extractScaDraft } from "../lib/sca/client/extractDraft";
import { SCA_FIELD_MAX, SCA_SOURCE_MAX, SCA_VALUE_MAX } from "../lib/sca/constants";
import { dossierHeadline, dossierMatchesQuery, dossierMeta, dossierSubtitle, initialsOf } from "../lib/sca/core/person";
import { blankManualFields, fieldsFromSaved, fieldsToSave, mergeExtracted } from "../lib/sca/core/review";
import { appendSmartInput, smartInputFileKind } from "../lib/sca/core/smartInput";
import { hasRequiredIdentity } from "../lib/sca/fieldInput";
import { scaFetch } from "../lib/sca/http";
import { useTranslation } from "../lib/sca/i18n/useTranslation";
import type { ScaDossier, ScaDraftField, ScaFieldKey } from "../lib/sca/types";
import { extractFromImage } from "../lib/sourceHub";
import { color } from "../lib/theme";

const PICK_LIMIT = 30;
const MERGE_LIMITS = { maxFields: SCA_FIELD_MAX, maxValue: SCA_VALUE_MAX, overwriteLocked: true };

/** Keep the pasted note as the dossier's source so "Gốc" shows what AI read. */
function withNote(sourceText: string, note: string): string {
  return (sourceText.trim() ? `${sourceText.trim()}\n\n${note}` : note).slice(0, SCA_SOURCE_MAX);
}

/**
 * Web `SmartInputCard` in the "AI thêm nhanh" sheet: paste, attach or scan a note, AI splits it into a person,
 * the user checks the preview, then it becomes a new Smart Contact or is merged into someone saved.
 */
export default function SmartInputScreen() {
  const { session, ready } = useAuth();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ id?: string }>();
  const list = useScaDossierList();
  const dossiers = useMemo(() => list.data ?? [], [list.data]);
  const fixedTarget = params.id ? dossiers.find((item) => item.id === params.id) ?? null : null;

  // A note the assistant already split ("Bổ sung" in chat) opens here with its preview.
  const [seed] = useState(() => peekPendingScaDraft(params.id));
  useEffect(() => {
    if (!seed) return;
    if (params.id) takePendingScaDraftFor(params.id);
    else takePendingScaDraft();
  }, [seed, params.id]);
  const [note, setNote] = useState(seed?.note ?? "");
  const [busy, setBusy] = useState<"file" | "ai" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<ScaDossier | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<ScaDraftField[] | null>(seed?.fields ?? null);

  const matches = useMemo(() => {
    const words = query.trim();
    const found = words ? dossiers.filter((dossier) => dossierMatchesQuery(dossier, words)) : dossiers;
    return found.slice(0, PICK_LIMIT);
  }, [dossiers, query]);

  if (!ready) return null;
  if (!session) return <Redirect href="/login" />;

  const chosen = fixedTarget ?? target;
  const canClassify = Boolean(note.trim());

  function fieldLabel(key: ScaFieldKey) {
    return t("sca", key === "full_name" ? "profileRealName" : `field_${key}`);
  }

  async function classify() {
    const text = note.trim();
    if (!text || busy) return;
    setBusy("ai");
    setError(null);
    try {
      const fields = await extractScaDraft(text, chosen?.fields ?? null);
      setPreview(fields.filter((field) => field.value.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("sca", "assistantFailed"));
    } finally {
      setBusy(null);
    }
  }

  async function attach() {
    if (busy) return;
    setError(null);
    const file = await pickLibraryFile("file").catch(() => null);
    if (!file) return;
    if (smartInputFileKind(file) !== "text") {
      setError(t("sca", "smartInputUnsupported"));
      return;
    }
    setBusy("file");
    try {
      setNote(appendSmartInput(note, await pickedFileText(file)));
    } catch {
      setError(t("sca", "smartInputReadFailed"));
    } finally {
      setBusy(null);
    }
  }

  /** Business card photo: AI reads the picture straight into the preview. */
  async function scan() {
    if (busy) return;
    setError(null);
    let shot: ImagePicker.ImagePickerResult;
    if (Platform.OS === "web") {
      shot = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], base64: true, quality: 0.7 });
    } else {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      shot = permission.granted
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], base64: true, quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], base64: true, quality: 0.7 });
    }
    const asset = shot.canceled ? undefined : shot.assets[0];
    if (!asset?.base64) return;
    setBusy("ai");
    try {
      const fields = await extractFromImage({ base64: asset.base64, mimeType: asset.mimeType ?? "image/jpeg", hint: note });
      setPreview(
        fields
          .filter((field) => field.value.trim())
          .map((field, index) => ({ ...field, id: field.id ?? `scan-${index}` }) as unknown as ScaDraftField),
      );
      if (!note.trim()) setNote("Scan danh thiếp");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("sca", "assistantFailed"));
    } finally {
      setBusy(null);
    }
  }

  async function apply() {
    if (!preview || busy) return;
    const drafts = preview.filter((field) => field.value.trim());
    const text = note.trim() || "Smart Input";
    setBusy("save");
    setError(null);
    try {
      if (chosen) {
        const merged = mergeExtracted(fieldsFromSaved(chosen.fields), drafts, MERGE_LIMITS);
        if (merged.added === 0) {
          setError(t("sca", "assistantNothing"));
          return;
        }
        await scaFetch("/api/sca/dossiers", {
          method: "PATCH",
          body: JSON.stringify({ id: chosen.id, sourceText: withNote(chosen.sourceText, text), fields: fieldsToSave(merged.fields) }),
        });
        await qc.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY });
        router.replace(`/sca/${chosen.id}`);
        return;
      }
      const fields = fieldsToSave(mergeExtracted(blankManualFields(), drafts, MERGE_LIMITS).fields);
      if (!hasRequiredIdentity(fields)) {
        setError(t("sca", "identityRequired"));
        return;
      }
      const { dossier } = (await scaFetch("/api/sca/dossiers", {
        method: "POST",
        body: JSON.stringify({ sourceText: text.slice(0, SCA_SOURCE_MAX), fields }),
      })) as { dossier: ScaDossier };
      // `/sca/[id]` sends an id the list does not hold back to the list, so add it before opening.
      qc.setQueryData<ScaDossier[]>(SCA_DOSSIERS_KEY, (current) => (current ? [dossier, ...current] : current));
      void qc.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY });
      router.replace(`/sca/${dossier.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("sca", "assistantFailed"));
    } finally {
      setBusy(null);
    }
  }

  const classifyLabel =
    busy === "file"
      ? t("sca", "smartInputReading")
      : busy === "ai"
        ? t("sca", "smartInputClassifying")
        : chosen
          ? t("sca", "smartClassifyFor").replace("{name}", dossierHeadline(chosen))
          : t("sca", "smartInputClassify");

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScreenHeader title={t("sca", "smartInputTitle")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/smart"))} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {/* "Dành cho": locked to the open person, or a picker (new / someone saved). */}
          <View style={styles.targetRow}>
            <Text style={styles.muted}>{t("sca", "smartTargetLabel")}</Text>
            {fixedTarget ? (
              <View style={[styles.targetChip, styles.targetChipLocked]}>
                <UserRoundPen size={16} color="#1e3a8a" />
                <Text style={styles.targetLockedText} numberOfLines={1}>
                  {dossierHeadline(fixedTarget)}
                </Text>
              </View>
            ) : (
              <Pressable
                style={styles.targetChip}
                accessibilityState={{ expanded: pickerOpen }}
                onPress={() => setPickerOpen((open) => !open)}
              >
                {target ? <UserRoundPen size={16} color={color.blue700} /> : <UserPlus size={16} color={color.blue700} />}
                <Text style={styles.targetText} numberOfLines={1}>
                  {target ? dossierHeadline(target) : t("sca", "smartTargetNew")}
                </Text>
                <ChevronDown size={16} color={color.faint} />
              </Pressable>
            )}
          </View>
          {chosen ? <Text style={styles.small}>{t("sca", "smartTargetExistingHint")}</Text> : null}
          {pickerOpen && !fixedTarget ? (
            <View style={styles.picker}>
              <View style={styles.pickerSearch}>
                <Search size={16} color={color.faint} />
                <TextInput
                  autoFocus
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t("sca", "smartTargetSearch")}
                  placeholderTextColor={color.faint}
                  style={styles.pickerInput}
                />
              </View>
              <ScrollView style={{ maxHeight: 260 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                <Pressable
                  style={styles.pickRow}
                  onPress={() => {
                    setTarget(null);
                    setPickerOpen(false);
                    setQuery("");
                  }}
                >
                  <UserPlus size={16} color="#1e40af" />
                  <Text style={styles.pickNew}>{t("sca", "smartTargetNew")}</Text>
                </Pressable>
                {matches.map((dossier) => {
                  const sub = dossierSubtitle(dossierMeta(dossier));
                  return (
                    <Pressable
                      key={dossier.id}
                      style={[styles.pickRow, target?.id === dossier.id && styles.pickRowOn]}
                      onPress={() => {
                        setTarget(dossier);
                        setPickerOpen(false);
                        setQuery("");
                      }}
                    >
                      <View style={styles.pickAvatar}>
                        <Text style={styles.pickAvatarText}>{initialsOf(dossierHeadline(dossier))}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.pickName} numberOfLines={1}>
                          {dossierHeadline(dossier)}
                        </Text>
                        {sub ? (
                          <Text style={styles.pickSub} numberOfLines={1}>
                            {sub}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
                {matches.length === 0 ? <Text style={styles.pickNone}>{t("sca", "smartTargetNone")}</Text> : null}
              </ScrollView>
            </View>
          ) : null}

          {preview ? (
            <>
              <Text style={styles.hint}>{preview.length ? t("sca", "smartConfirmHint") : t("sca", "smartConfirmEmpty")}</Text>
              {preview.map((field, index) => (
                <View key={field.id ?? `${field.key}-${index}`} style={{ gap: 4 }}>
                  <Text style={styles.label}>{fieldLabel(field.key)}</Text>
                  <TextInput
                    value={field.value}
                    multiline
                    onChangeText={(value) =>
                      setPreview(preview.map((row, rowIndex) => (rowIndex === index ? { ...row, value: value.slice(0, SCA_VALUE_MAX) } : row)))
                    }
                    style={[styles.input, styles.previewInput]}
                  />
                </View>
              ))}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <View style={styles.previewActions}>
                <Pressable style={styles.ghostBtn} onPress={() => setPreview(null)} disabled={busy !== null}>
                  <Text style={styles.ghostText}>{t("sca", "smartConfirmBack")}</Text>
                </Pressable>
                <Pressable
                  style={[styles.primaryBtn, (!preview.some((f) => f.value.trim()) || busy !== null) && styles.primaryOff]}
                  disabled={!preview.some((f) => f.value.trim()) || busy !== null}
                  onPress={() => void apply()}
                >
                  {busy === "save" ? <ActivityIndicator color={color.white} /> : null}
                  <Text style={styles.primaryText}>{t("sca", "smartConfirmApply")}</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <TextInput
                value={note}
                onChangeText={(value) => setNote(value.slice(0, SCA_SOURCE_MAX))}
                placeholder={t("sca", "smartInputPlaceholder")}
                placeholderTextColor={color.faint}
                multiline
                editable={busy === null}
                textAlignVertical="top"
                style={[styles.input, styles.noteInput]}
              />
              <View style={styles.sources}>
                <Pressable style={styles.sourceBtn} onPress={() => void attach()} disabled={busy !== null}>
                  <FileText size={16} color={color.slate600} />
                  <Text style={styles.sourceText}>{t("sca", "smartInputDocument")}</Text>
                </Pressable>
                <Pressable style={styles.sourceBtn} onPress={() => void scan()} disabled={busy !== null}>
                  <ScanLine size={16} color={color.slate600} />
                  <Text style={styles.sourceText}>{t("sca", "smartInputScan")}</Text>
                </Pressable>
                <Text style={styles.counter}>
                  {note.length}/{SCA_SOURCE_MAX}
                </Text>
              </View>
              <Pressable
                style={[styles.classify, (!canClassify || busy !== null) && styles.classifyOff]}
                disabled={!canClassify || busy !== null}
                onPress={() => void classify()}
              >
                {busy ? <ActivityIndicator color={canClassify ? color.white : color.muted} /> : null}
                <Text style={[styles.classifyText, (!canClassify || busy !== null) && styles.classifyTextOff]} numberOfLines={1}>
                  {classifyLabel}
                </Text>
                {busy ? null : <ArrowRight size={16} color={canClassify ? color.white : color.muted} />}
              </Pressable>
              {error ? <Text style={styles.error}>{error}</Text> : null}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { padding: 16, gap: 14, paddingBottom: 48 },
  muted: { fontSize: 14, color: color.muted },
  small: { fontSize: 12, color: color.muted },
  hint: { fontSize: 14, color: color.slate600 },
  targetRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  targetChip: {
    height: 36,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingLeft: 12,
    paddingRight: 8,
  },
  targetChipLocked: { borderColor: "#bfdbfe", backgroundColor: color.blue50, paddingRight: 12 },
  targetText: { flexShrink: 1, fontSize: 14, fontWeight: "600", color: "#1e293b" },
  targetLockedText: { flexShrink: 1, fontSize: 14, fontWeight: "600", color: "#1e3a8a" },
  picker: { borderRadius: 16, borderWidth: 1, borderColor: color.slate200, backgroundColor: color.white, padding: 8, gap: 4 },
  pickerSearch: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 10,
  },
  pickerInput: { flex: 1, fontSize: 14, color: color.text },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 8 },
  pickRowOn: { backgroundColor: color.blue50 },
  pickNew: { fontSize: 14, fontWeight: "600", color: "#1e40af" },
  pickAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: color.slate100, alignItems: "center", justifyContent: "center" },
  pickAvatarText: { fontSize: 11, fontWeight: "700", color: color.slate600 },
  pickName: { fontSize: 14, fontWeight: "500", color: "#0f172a" },
  pickSub: { fontSize: 11, color: color.muted },
  pickNone: { padding: 8, fontSize: 14, color: color.muted },
  label: { fontSize: 14, fontWeight: "500", color: color.slate700 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: color.text,
  },
  previewInput: { minHeight: 48, textAlignVertical: "top" },
  noteInput: { minHeight: 200 },
  sources: { flexDirection: "row", alignItems: "center", gap: 4 },
  sourceBtn: { height: 36, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 8, paddingHorizontal: 8 },
  sourceText: { fontSize: 14, fontWeight: "500", color: color.slate600 },
  counter: { marginLeft: "auto", fontSize: 11, color: color.faint, fontVariant: ["tabular-nums"] },
  classify: {
    height: 48,
    borderRadius: 24,
    backgroundColor: color.blue700,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  classifyOff: { backgroundColor: color.slate100 },
  classifyText: { flexShrink: 1, fontSize: 14, fontWeight: "600", color: color.white },
  classifyTextOff: { color: color.muted },
  previewActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  ghostBtn: { height: 44, borderRadius: 22, borderWidth: 1, borderColor: color.slate200, paddingHorizontal: 16, justifyContent: "center" },
  ghostText: { fontSize: 14, fontWeight: "600", color: color.slate700 },
  primaryBtn: {
    height: 44,
    borderRadius: 22,
    backgroundColor: color.blue700,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  primaryOff: { opacity: 0.5 },
  primaryText: { fontSize: 14, fontWeight: "600", color: color.white },
  error: { fontSize: 14, color: "#dc2626" },
});
