import { useRef, useState } from "react";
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
import { Redirect, router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { Check, ChevronDown, CirclePlus, Contact, Plus, Save, Trash2 } from "lucide-react-native";
import { ScreenHeader } from "../components/ScreenHeader";
import { SCA_DOSSIERS_KEY } from "../hooks/sca/useScaDossierList";
import { useAuth } from "../lib/auth";
import {
  batchCounts,
  batchPlan,
  batchRowsToSave,
  blankBatchRow,
  blankQuickAdd,
  quickAddError,
  quickAddHasIdentity,
  quickAddInSmart,
  quickAddInSource,
  quickAddToSmart,
  quickAddToSource,
  SCA_BATCH_MAX,
  SCA_QUICK_SECTORS,
  toggleQuickTarget,
  type ScaBatchRow,
  type ScaQuickAddForm,
} from "../lib/sca/core/quickAdd";
import { scaFetch } from "../lib/sca/http";
import { useTranslation } from "../lib/sca/i18n/useTranslation";
import { sourceHref, SOURCES_KEY } from "../lib/sca/sources";
import type { ScaDossier } from "../lib/sca/types";
import { color } from "../lib/theme";

type SourceKey = { source: string; source_ref: string };
type PromoteResult = { results: { source: string; source_ref: string; ok: boolean; dossierId?: string }[] };

const post = <T,>(url: string, body: unknown) =>
  scaFetch(url, { method: "POST", body: JSON.stringify(body) }) as Promise<T>;

/** Web `ScaQuickAddSheet`: "Thêm Contact", one person or many, saved to Source, Smart, or both. */
export default function AddScreen() {
  const { session, ready } = useAuth();
  const { t } = useTranslation();
  const [many, setMany] = useState(false);
  const [savedSource, setSavedSource] = useState<string | null>(null);

  if (!ready) return null;
  if (!session) return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScreenHeader title={t("sca", "quickAddTitle")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/smart"))} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={styles.tabs} accessibilityRole="tablist">
            {[false, true].map((tabMany) => (
              <Pressable
                key={String(tabMany)}
                accessibilityRole="tab"
                accessibilityState={{ selected: many === tabMany }}
                onPress={() => setMany(tabMany)}
                style={[styles.tab, many === tabMany && styles.tabOn]}
              >
                <Text style={[styles.tabText, many === tabMany && styles.tabTextOn]}>
                  {t("sca", tabMany ? "quickAddMany" : "quickAddOne")}
                </Text>
              </Pressable>
            ))}
          </View>
          {!many && savedSource ? (
            <View style={styles.notice} accessibilityRole="alert">
              <Text style={styles.noticeText}>{t("sca", "quickAddSavedSource")}</Text>
              <Pressable onPress={() => router.push(sourceHref(savedSource) as never)} hitSlop={8}>
                <Text style={styles.noticeLink}>{t("sca", "quickAddOpen")}</Text>
              </Pressable>
            </View>
          ) : null}
          {/* Both stay mounted so switching tabs keeps what was typed. */}
          <View style={many ? styles.hidden : undefined}>
            <QuickAddOne onSavedSource={setSavedSource} />
          </View>
          <View style={many ? undefined : styles.hidden}>
            <QuickAddMany />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Tick({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={styles.tickRow}
      hitSlop={6}
    >
      <View style={[styles.tick, on && styles.tickOn]}>{on ? <Check size={12} color={color.white} strokeWidth={3} /> : null}</View>
      <Text style={styles.tickLabel}>{label}</Text>
    </Pressable>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  keyboard,
  required,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  keyboard?: "phone-pad" | "email-address";
  required?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {required ? " *" : ""}
      </Text>
      <TextInput
        value={value}
        onChangeText={(next) => onChange(next.slice(0, 200))}
        placeholder={placeholder}
        placeholderTextColor={color.faint}
        keyboardType={keyboard ?? "default"}
        autoCapitalize={keyboard === "email-address" ? "none" : "sentences"}
        autoComplete="off"
        style={styles.input}
      />
    </View>
  );
}

/** Web `QuickAddContact`. */
function QuickAddOne({ onSavedSource }: { onSavedSource: (key: string) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [form, setForm] = useState<ScaQuickAddForm>(() => blankQuickAdd());
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof ScaQuickAddForm>(key: K, value: ScaQuickAddForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const toggleSector = (sector: string) =>
    set("sectors", form.sectors.includes(sector) ? form.sectors.filter((item) => item !== sector) : [...form.sectors, sector]);

  async function save() {
    const invalid = quickAddError(form);
    if (invalid) {
      setError(invalid);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (form.target === "smart") {
        const { dossier } = await post<{ dossier: ScaDossier }>("/api/sca/dossiers", quickAddToSmart(form));
        // `/sca/[id]` sends an id the list does not hold back to the list, so add it before opening.
        qc.setQueryData<ScaDossier[]>(SCA_DOSSIERS_KEY, (list) => (list ? [dossier, ...list] : list));
        void qc.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY });
        router.replace(`/sca/${dossier.id}`);
        return;
      }
      // Source, or both: one contact in Source, then switch Smart on for it.
      const created = await post<SourceKey>("/api/smart-contact-ai/contacts", quickAddToSource(form));
      if (form.target === "both") {
        try {
          const promoted = await post<PromoteResult>("/api/sca/dossiers/promote", { contacts: [created] });
          if (!promoted.results.some((row) => row.ok)) throw new Error(t("sca", "batchPromoteFailed"));
        } finally {
          await qc.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY });
        }
      }
      await qc.invalidateQueries({ queryKey: SOURCES_KEY });
      onSavedSource(`${created.source}:${created.source_ref}`);
      setForm(blankQuickAdd(form.target));
      setMore(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("sca", "assistantFailed"));
    } finally {
      setSaving(false);
    }
  }

  const disabled = saving || !quickAddHasIdentity(form);

  return (
    <View style={styles.form}>
      <View style={styles.basicRow}>
        <Text style={styles.small}>{t("sca", "quickAddBasic")}</Text>
        <Contact size={20} color={color.muted} />
      </View>
      <View>
        <Field label={t("sca", "field_alias")} value={form.alias} onChange={(v) => set("alias", v)} placeholder={t("sca", "quickAddAliasPh")} />
        <Field label={t("sca", "quickAddName")} value={form.fullName} onChange={(v) => set("fullName", v)} placeholder={t("sca", "quickAddNamePh")} />
        <Text style={styles.small}>{t("sca", "identityRequired")}</Text>
      </View>
      <Field label={t("sca", "field_phone")} value={form.phone} onChange={(v) => set("phone", v)} placeholder="09..." keyboard="phone-pad" />
      <Field label={t("sca", "quickAddCompany")} value={form.company} onChange={(v) => set("company", v)} placeholder={t("sca", "quickAddCompanyPh")} />
      <Field
        label={t("sca", "quickAddIntroducer")}
        value={form.introducer}
        onChange={(v) => set("introducer", v)}
        placeholder={t("sca", "quickAddIntroducerPh")}
      />

      <View>
        <Text style={styles.legend}>{t("sca", "quickAddSectors")}</Text>
        <View style={styles.chips}>
          {SCA_QUICK_SECTORS.map((sector) => {
            const on = form.sectors.includes(sector);
            return (
              <Pressable
                key={sector}
                accessibilityState={{ selected: on }}
                onPress={() => toggleSector(sector)}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{sector}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.saveTo}>
        <Text style={styles.legend}>{t("sca", "quickAddSaveTo")}</Text>
        <View style={styles.saveToTicks}>
          {(["source", "smart"] as const).map((place) => (
            <Tick
              key={place}
              on={place === "source" ? quickAddInSource(form.target) : quickAddInSmart(form.target)}
              label={t("sca", place === "source" ? "quickAddTargetSource" : "quickAddTargetSmart")}
              onPress={() => set("target", toggleQuickTarget(form.target, place))}
            />
          ))}
        </View>
      </View>

      <View>
        <Pressable accessibilityState={{ expanded: more }} onPress={() => setMore((open) => !open)} style={styles.moreBtn}>
          <CirclePlus size={16} color={color.blue700} />
          <Text style={styles.moreText}>{t("sca", "quickAddMore")}</Text>
          <ChevronDown size={16} color={color.muted} style={more ? { transform: [{ rotate: "180deg" }] } : undefined} />
        </Pressable>
        {more ? (
          <View style={{ marginTop: 8 }}>
            <Field label={t("sca", "field_title")} value={form.title} onChange={(v) => set("title", v)} />
            <Field label="Email" value={form.email} onChange={(v) => set("email", v)} keyboard="email-address" />
            <Field label={t("sca", "quickAddCity")} value={form.city} onChange={(v) => set("city", v)} />
            <Field label={t("sca", "quickAddNote")} value={form.note} onChange={(v) => set("note", v)} />
          </View>
        ) : null}
      </View>

      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Pressable style={[styles.primary, disabled && styles.primaryOff]} disabled={disabled} onPress={() => void save()}>
        {saving ? <ActivityIndicator color={color.white} /> : <Save size={16} color={disabled ? color.faint : color.white} />}
        <Text style={[styles.primaryText, disabled && styles.primaryTextOff]}>{t("sca", "quickAddSave")}</Text>
      </Pressable>
    </View>
  );
}

/** Web `QuickAddBatch`: several people at once, each saved to Source, Smart, or both. */
function QuickAddMany() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const seq = useRef(1);
  const nextId = () => `row-${seq.current++}`;
  const [rows, setRows] = useState<ScaBatchRow[]>(() => [blankBatchRow(nextId()), blankBatchRow(nextId())]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const counts = batchCounts(rows);
  const update = (id: string, patch: Partial<ScaBatchRow>) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  async function save() {
    const checked = batchRowsToSave(rows);
    if (checked.error) {
      setMessage({ ok: false, text: checked.error });
      return;
    }
    setSaving(true);
    setMessage(null);
    const failed: Record<string, string> = {};
    const done = new Set<string>();
    /** Already in Source: a retry must not create it again. */
    const inSource = new Set<string>();
    let savedSourceCount = 0;
    let savedSmart = 0;
    const plan = batchPlan(checked.rows);
    const created = await Promise.all(
      plan.toSource.map(async (item) => {
        try {
          const key = await post<SourceKey>("/api/smart-contact-ai/contacts", item.body);
          savedSourceCount += 1;
          inSource.add(item.id);
          if (!item.promote) done.add(item.id);
          return { ...item, key };
        } catch (err) {
          failed[item.id] = err instanceof Error ? err.message : t("sca", "batchSaveFailed");
          return null;
        }
      }),
    );
    const toPromote = created.filter((item): item is NonNullable<typeof item> => Boolean(item?.promote));
    if (toPromote.length > 0) {
      try {
        const promoted = await post<PromoteResult>("/api/sca/dossiers/promote", {
          contacts: toPromote.map((item) => ({ source: item.key.source, source_ref: item.key.source_ref })),
        });
        for (const item of toPromote) {
          const ok = promoted.results.some(
            (row) => row.ok && row.source === item.key.source && row.source_ref === item.key.source_ref,
          );
          if (ok) {
            savedSmart += 1;
            done.add(item.id);
          } else failed[item.id] = t("sca", "batchPromoteFailed");
        }
      } catch {
        for (const item of toPromote) failed[item.id] = t("sca", "batchPromoteFailed");
      }
    }
    await Promise.all(
      plan.smartOnly.map(async (item) => {
        try {
          await post("/api/sca/dossiers", item.body);
          savedSmart += 1;
          done.add(item.id);
        } catch (err) {
          failed[item.id] = err instanceof Error ? err.message : t("sca", "batchSaveFailed");
        }
      }),
    );
    await Promise.all([
      qc.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY }),
      qc.invalidateQueries({ queryKey: SOURCES_KEY }),
    ]);
    // Saved people leave the list; anything that failed stays with its reason so it can be retried.
    setRows((current) => {
      const left = current
        .filter((row) => !done.has(row.id) && (row.fullName.trim() || row.company.trim()))
        .map((row) => (inSource.has(row.id) ? { ...row, source: false } : row));
      return left.length > 0 ? left : [blankBatchRow(nextId())];
    });
    setErrors(failed);
    const failedCount = Object.keys(failed).length;
    setMessage({
      ok: failedCount === 0,
      text: t("sca", failedCount ? "batchSavedSome" : "batchSaved")
        .replace("{source}", String(savedSourceCount))
        .replace("{smart}", String(savedSmart))
        .replace("{failed}", String(failedCount)),
    });
    setSaving(false);
  }

  const disabled = saving || counts.source + counts.smart === 0;

  return (
    <View style={styles.form}>
      <View style={styles.batchHead}>
        <Text style={styles.batchTitle}>{t("sca", "batchTitle")}</Text>
        <Text style={styles.small}>
          {rows.length} {t("sca", "batchPeople")}
        </Text>
      </View>
      {rows.map((row, index) => (
        <View key={row.id} style={[styles.batchCard, errors[row.id] ? styles.batchCardError : null]}>
          <View style={styles.batchCardHead}>
            <Text style={styles.batchCardTitle}>Contact {index + 1}</Text>
            <Pressable
              accessibilityLabel={t("sca", "batchRemove")}
              hitSlop={8}
              onPress={() =>
                setRows((current) => (current.length > 1 ? current.filter((item) => item.id !== row.id) : [blankBatchRow(nextId())]))
              }
            >
              <Trash2 size={16} color={color.muted} />
            </Pressable>
          </View>
          <Field label={t("sca", "batchName")} value={row.fullName} onChange={(v) => update(row.id, { fullName: v })} />
          <Field label={t("sca", "batchCompany")} value={row.company} onChange={(v) => update(row.id, { company: v })} />
          <View style={styles.saveToTicks}>
            <Tick on={row.source} label={t("sca", "quickAddTargetSource")} onPress={() => update(row.id, { source: !row.source })} />
            <Tick on={row.smart} label={t("sca", "quickAddTargetSmart")} onPress={() => update(row.id, { smart: !row.smart })} />
          </View>
          {errors[row.id] ? <Text style={styles.rowError}>{errors[row.id]}</Text> : null}
        </View>
      ))}
      <Pressable
        style={[styles.addRow, rows.length >= SCA_BATCH_MAX && { opacity: 0.5 }]}
        disabled={rows.length >= SCA_BATCH_MAX}
        onPress={() => setRows((current) => [...current, blankBatchRow(nextId())])}
      >
        <Plus size={16} color={color.slate600} />
        <Text style={styles.addRowText}>{t("sca", "addPerson")}</Text>
      </Pressable>
      <Text style={styles.willSave}>
        {t("sca", "batchWillSave")} <Text style={styles.bold}>{counts.source} Source</Text> {t("sca", "batchAnd")}{" "}
        <Text style={styles.bold}>{counts.smart} Smart Contact</Text>.
      </Text>
      {message ? <Text style={message.ok ? styles.okMsg : styles.error}>{message.text}</Text> : null}
      <Pressable style={[styles.primary, disabled && styles.primaryOff]} disabled={disabled} onPress={() => void save()}>
        {saving ? <ActivityIndicator color={color.white} /> : <Save size={16} color={disabled ? color.faint : color.white} />}
        <Text style={[styles.primaryText, disabled && styles.primaryTextOff]}>{t("sca", "batchSave")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { padding: 16, paddingBottom: 48 },
  hidden: { display: "none" },
  tabs: { flexDirection: "row", alignSelf: "flex-start", borderRadius: 999, backgroundColor: color.slate100, padding: 4, marginBottom: 16 },
  tab: { height: 36, borderRadius: 999, paddingHorizontal: 16, justifyContent: "center" },
  tabOn: { backgroundColor: color.white, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  tabText: { fontSize: 14, fontWeight: "600", color: color.muted },
  tabTextOn: { color: "#0f172a" },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderRadius: 12,
    backgroundColor: color.emerald50,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  noticeText: { flex: 1, fontSize: 14, color: "#065f46" },
  noticeLink: { fontSize: 14, fontWeight: "700", color: "#065f46", textDecorationLine: "underline" },
  form: { gap: 16 },
  basicRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  small: { fontSize: 12, color: color.muted },
  field: { marginBottom: 12 },
  label: { marginBottom: 6, fontSize: 13, fontWeight: "600", color: "#1e293b" },
  input: {
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: "#0f172a",
  },
  legend: { marginBottom: 8, fontSize: 13, fontWeight: "600", color: "#1e293b" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: color.slate200, backgroundColor: color.white, paddingHorizontal: 12, paddingVertical: 6 },
  chipOn: { borderColor: "#bfdbfe", backgroundColor: color.blue50 },
  chipText: { fontSize: 14, fontWeight: "500", color: color.slate700 },
  chipTextOn: { fontWeight: "600", color: "#1e40af" },
  saveTo: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: color.slate100,
    paddingVertical: 12,
  },
  saveToTicks: { flexDirection: "row", alignItems: "center", gap: 20 },
  tickRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  tick: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: "#cbd5e1", alignItems: "center", justifyContent: "center" },
  tickOn: { borderColor: "#0f172a", backgroundColor: "#0f172a" },
  tickLabel: { fontSize: 15, color: "#1e293b" },
  moreBtn: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  moreText: { flex: 1, fontSize: 15, fontWeight: "600", color: "#0f172a" },
  error: { borderRadius: 12, backgroundColor: color.rose50, color: "#b91c1c", paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  okMsg: { borderRadius: 12, backgroundColor: color.emerald50, color: "#065f46", paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  primary: {
    height: 44,
    borderRadius: 22,
    backgroundColor: color.blue700,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryOff: { backgroundColor: color.slate100 },
  primaryText: { color: color.white, fontSize: 14, fontWeight: "600" },
  primaryTextOff: { color: color.faint },
  batchHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 },
  batchTitle: { fontSize: 15, fontWeight: "600", color: "#0f172a" },
  batchCard: { borderRadius: 16, borderWidth: 1, borderColor: color.slate200, backgroundColor: color.white, padding: 14 },
  batchCardError: { borderColor: "#fecaca" },
  batchCardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  batchCardTitle: { fontSize: 13, fontWeight: "600", color: "#0f172a" },
  rowError: { marginTop: 4, fontSize: 12, color: "#dc2626" },
  addRow: {
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: color.slate200,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  addRowText: { fontSize: 14, fontWeight: "600", color: color.slate600 },
  willSave: { paddingHorizontal: 4, fontSize: 14, color: color.slate700 },
  bold: { fontWeight: "700" },
});
