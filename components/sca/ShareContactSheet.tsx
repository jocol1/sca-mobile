import * as Clipboard from "expo-clipboard";
import { Check } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { dossierHeadline } from "@/lib/sca/core/person";
import { defaultShareKeys, formatSharedFields, shareableFields } from "@/lib/sca/core/shareContact";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaDossier, ScaFieldKey } from "@/lib/sca/types";
import { ScaButton } from "./ScaButton";
import { ScaSheet } from "./ScaSheet";

/** Pick which filled fields to copy, then copy. Profile fields start ticked. */
export function ShareContactSheet({ dossier, onClose, onCopied }: { dossier: ScaDossier; onClose: () => void; onCopied: () => void }) {
  const { t } = useTranslation();
  const rows = shareableFields(dossier.fields);
  const [on, setOn] = useState<Set<ScaFieldKey>>(() => new Set(defaultShareKeys(rows)));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const ticked = rows.filter((row) => on.has(row.key));
  const allOn = rows.length > 0 && ticked.length === rows.length;

  async function copy() {
    if (ticked.length === 0) return;
    const text = formatSharedFields(ticked, ticked.map((row) => row.key), (key) => t("sca", `field_${key}`));
    setBusy(true);
    setFailed(false);
    try {
      await Clipboard.setStringAsync(text);
      onCopied();
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScaSheet open onClose={onClose} title={t("sca", "shareContact")} description={dossierHeadline(dossier)} closeOnOutside>
      {rows.length === 0 ? (
        <Text style={styles.hint}>{t("sca", "shareEmpty")}</Text>
      ) : (
        <View style={styles.body}>
          <Text style={styles.hint}>{t("sca", "sharePickHint")}</Text>
          <Pressable accessibilityRole="button" onPress={() => setOn(allOn ? new Set() : new Set(rows.map((row) => row.key)))} style={styles.all}>
            <Text style={styles.allText}>{allOn ? t("sca", "unselectAll") : t("sca", "selectAll")}</Text>
          </Pressable>
          {rows.map((row) => {
            const checked = on.has(row.key);
            return (
              <Pressable
                key={row.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() =>
                  setOn((current) => {
                    const next = new Set(current);
                    if (next.has(row.key)) next.delete(row.key);
                    else next.add(row.key);
                    return next;
                  })
                }
                style={[styles.row, checked ? styles.rowOn : styles.rowOff]}
              >
                <View style={[styles.box, checked && styles.boxOn]}>{checked ? <Check size={12} color={tw.white} strokeWidth={3} /> : null}</View>
                <View style={styles.rowText}>
                  <Text style={styles.rowLabel}>{t("sca", `field_${row.key}`)}</Text>
                  <Text numberOfLines={3} style={styles.rowValue}>
                    {row.value}
                  </Text>
                </View>
              </Pressable>
            );
          })}
          {failed ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {t("sca", "copyInfo")}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <ScaButton kind="ghost" label={t("sca", "close")} onPress={onClose} />
            <ScaButton label={t("sca", "shareCopy")} disabled={busy || ticked.length === 0} onPress={() => void copy()} />
          </View>
        </View>
      )}
    </ScaSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8, paddingBottom: 8 },
  hint: { fontFamily: font.regular, fontSize: 14, color: tw.slate500 },
  all: { alignSelf: "flex-end", paddingHorizontal: 8, paddingVertical: 6 },
  allText: { fontFamily: font.semibold, fontSize: 12, color: tw.blue700 },
  row: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: radius.xl, paddingHorizontal: 12, paddingVertical: 8 },
  rowOn: { borderColor: tw.blue200, backgroundColor: "rgba(239,246,255,0.4)" },
  rowOff: { borderColor: tw.slate200, backgroundColor: tw.white, opacity: 0.7 },
  box: { marginTop: 3, height: 16, width: 16, borderRadius: 4, borderWidth: 1, borderColor: tw.slate300, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: tw.blue700, borderColor: tw.blue700 },
  rowText: { flex: 1, minWidth: 0 },
  rowLabel: { fontFamily: font.semibold, fontSize: 13, color: tw.slate900 },
  rowValue: { marginTop: 2, fontFamily: font.body, fontSize: 14, lineHeight: 20, color: tw.slate700 },
  error: { borderRadius: radius.xl, backgroundColor: tw.red50, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.red700 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
