import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { FileSpreadsheet, FileUp } from "lucide-react-native";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import {
  IMPORT_FIELD_LABELS,
  importContactsFile,
  importCsvWithMap,
  parseCsvPreview,
  readContactsFileAsCsv,
  type CsvPreview,
  type ImportFieldKey,
} from "../lib/sourceHub";
import { importSummary } from "../lib/sca/sources";
import { t } from "../lib/strings";
import { color } from "../lib/theme";

const EXCEL_TYPES = [
  "text/csv",
  "text/comma-separated-values",
  "application/csv",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/octet-stream",
  "*/*",
];

const VCF_TYPES = ["text/vcard", "text/x-vcard", "text/plain", "application/octet-stream", "*/*"];

type FieldKey = Exclude<ImportFieldKey, "skip">;

export default function SourceImportScreen() {
  const { session, ready } = useAuth();
  const client = useQueryClient();
  const params = useLocalSearchParams<{ kind?: string }>();
  const isVcf = params.kind === "vcf";
  const [picked, setPicked] = useState<{ name: string; uri: string } | null>(null);
  const [csvText, setCsvText] = useState<string | null>(null);
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [map, setMap] = useState<Record<FieldKey, number> | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: async () => {
      if (!picked) throw new Error("Chọn file trước.");
      if (isVcf) return importContactsFile(picked.uri, picked.name);
      if (!csvText || !map) throw new Error("Chưa map cột.");
      return importCsvWithMap(csvText, map, picked.name);
    },
    onSuccess: async (outcome) => {
      setResult(importSummary(outcome, picked?.name ?? "file"));
      setProgress(null);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["sca", "sources"] }),
        client.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
    },
    onError: () => setProgress(null),
  });

  const fieldKeys = useMemo(() => Object.keys(IMPORT_FIELD_LABELS) as FieldKey[], []);

  if (!ready) return null;
  if (!session) return <Redirect href="/login" />;

  async function pickFile() {
    setPickError(null);
    setResult(null);
    setPreview(null);
    setMap(null);
    setCsvText(null);
    setProgress(null);
    try {
      const doc = await DocumentPicker.getDocumentAsync({
        type: isVcf ? VCF_TYPES : EXCEL_TYPES,
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (doc.canceled || !doc.assets?.[0]) return;
      const asset = doc.assets[0];
      const name = asset.name || (isVcf ? "contacts.vcf" : "contacts.csv");
      if (isVcf && !/\.(vcf|vcard)$/i.test(name) && asset.mimeType && !/vcard|text\/plain/i.test(asset.mimeType)) {
        setPickError("Chọn file .vcf / .vcard.");
        return;
      }
      if (!isVcf && !/\.(csv|xlsx|xls|txt)$/i.test(name) && asset.mimeType && !/csv|excel|sheet|text/i.test(asset.mimeType)) {
        setPickError("Chọn file .xlsx / .xls / .csv.");
        return;
      }
      setPicked({ name, uri: asset.uri });
      if (!isVcf) {
        const text = await readContactsFileAsCsv(asset.uri, name);
        const next = parseCsvPreview(text);
        setCsvText(text);
        setPreview(next);
        setMap({ ...next.suggested });
      }
    } catch (err) {
      setPickError(err instanceof Error ? err.message : "Không mở được trình chọn file.");
    }
  }

  function cycleMap(field: FieldKey) {
    if (!preview || !map) return;
    const max = preview.headers.length;
    setMap((current) => {
      if (!current) return current;
      const nextIdx = current[field] + 1;
      return { ...current, [field]: nextIdx >= max ? -1 : nextIdx };
    });
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={isVcf ? t.sourceImportVcf : t.sourceImportExcel} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.hint}>{isVcf ? t.sourceImportVcfHint : t.sourceImportExcelHint}</Text>

        <Pressable style={styles.pick} onPress={() => void pickFile()}>
          <View style={styles.pickIcon}>
            {isVcf ? <FileUp size={22} color="#0f766e" /> : <FileSpreadsheet size={22} color="#0f766e" />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.pickTitle}>{picked ? picked.name : t.sourceImportPick}</Text>
            <Text style={styles.pickSub}>
              {picked ? t.sourceImportPicked : isVcf ? ".vcf, .vcard" : ".xlsx, .xls, .csv"}
            </Text>
          </View>
        </Pressable>

        {!isVcf && preview && map ? (
          <View style={styles.mapBox}>
            <Text style={styles.mapTitle}>Map cột (chạm để đổi)</Text>
            {fieldKeys.map((field) => {
              const idx = map[field];
              return (
                <Pressable key={field} style={styles.mapRow} onPress={() => cycleMap(field)}>
                  <Text style={styles.mapLabel}>{IMPORT_FIELD_LABELS[field]}</Text>
                  <Text style={styles.mapValue}>
                    {idx < 0 ? "— bỏ —" : preview.headers[idx] || `Cột ${idx + 1}`}
                  </Text>
                </Pressable>
              );
            })}
            <Text style={styles.previewTitle}>Preview 5 dòng</Text>
            {preview.rows.map((row, i) => (
              <Text key={i} style={styles.previewLine} numberOfLines={1}>
                {row.join(" · ")}
              </Text>
            ))}
          </View>
        ) : null}

        {progress ? (
          <Text style={styles.progress}>
            Đang nhập… {progress.done}/{progress.total}
          </Text>
        ) : null}

        {pickError ? <Text style={styles.error}>{pickError}</Text> : null}
        {run.error instanceof Error ? <Text style={styles.error}>{run.error.message}</Text> : null}
        {result ? <Text style={styles.ok}>{result}</Text> : null}

        <Pressable
          style={[styles.primary, (!picked || run.isPending || (!isVcf && !map)) && styles.off]}
          disabled={!picked || run.isPending || (!isVcf && !map)}
          onPress={() => {
            setResult(null);
            run.mutate();
          }}
        >
          <Text style={styles.primaryText}>{run.isPending ? t.saving : t.sourceImportRun}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { padding: 16, gap: 14, paddingBottom: 40 },
  hint: { fontSize: 14, color: color.muted, lineHeight: 20 },
  pick: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 14,
    padding: 14,
    backgroundColor: color.slate50,
  },
  pickIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#ecfdf5",
    alignItems: "center",
    justifyContent: "center",
  },
  pickTitle: { fontSize: 15, fontWeight: "700", color: color.text },
  pickSub: { marginTop: 2, fontSize: 12, color: color.muted },
  mapBox: {
    borderWidth: 1,
    borderColor: color.leafBorder,
    backgroundColor: color.leafSofter,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  mapTitle: { fontSize: 14, fontWeight: "800", color: color.leafText },
  mapRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: color.white,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: color.slate200,
  },
  mapLabel: { fontWeight: "700", color: color.text, fontSize: 13 },
  mapValue: { flex: 1, textAlign: "right", color: color.leaf, fontWeight: "700", fontSize: 13 },
  previewTitle: { marginTop: 6, fontSize: 12, fontWeight: "700", color: color.muted },
  previewLine: { fontSize: 11, color: color.slate600 },
  progress: { fontSize: 13, fontWeight: "700", color: color.leafText },
  error: { color: color.danger, fontSize: 13 },
  ok: { color: color.emerald, fontSize: 13, fontWeight: "600" },
  primary: {
    height: 48,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  off: { opacity: 0.5 },
  primaryText: { color: color.white, fontWeight: "700", fontSize: 15 },
});
