import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { FileSpreadsheet, FileUp } from "lucide-react-native";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { importContactsFile } from "../lib/sourceHub";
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

export default function SourceImportScreen() {
  const { session } = useAuth();
  const client = useQueryClient();
  const params = useLocalSearchParams<{ kind?: string }>();
  const isVcf = params.kind === "vcf";
  const [picked, setPicked] = useState<{ name: string; uri: string } | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: async () => {
      if (!picked) throw new Error("Chọn file trước.");
      return importContactsFile(picked.uri, picked.name);
    },
    onSuccess: async (count) => {
      setResult(`Đã nhập ${count} Contact Source từ ${picked?.name ?? "file"}.`);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["sca-sources"] }),
        client.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
    },
  });

  if (!session) return <Redirect href="/login" />;

  async function pickFile() {
    setPickError(null);
    setResult(null);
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
    } catch (err) {
      setPickError(err instanceof Error ? err.message : "Không mở được trình chọn file.");
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={isVcf ? t.sourceImportVcf : t.sourceImportExcel} onBack={() => router.back()} />
      <View style={styles.body}>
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

        {pickError ? <Text style={styles.error}>{pickError}</Text> : null}
        {run.error instanceof Error ? <Text style={styles.error}>{run.error.message}</Text> : null}
        {result ? <Text style={styles.ok}>{result}</Text> : null}

        <Pressable
          style={[styles.primary, (!picked || run.isPending) && styles.off]}
          disabled={!picked || run.isPending}
          onPress={() => {
            setResult(null);
            run.mutate();
          }}
        >
          <Text style={styles.primaryText}>{run.isPending ? t.saving : t.sourceImportRun}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  body: { padding: 16, gap: 14 },
  hint: { fontSize: 14, color: color.muted, lineHeight: 20 },
  pick: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderStyle: "dashed",
    backgroundColor: color.white,
    padding: 16,
  },
  pickIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#f0fdfa",
    alignItems: "center",
    justifyContent: "center",
  },
  pickTitle: { fontSize: 15, fontWeight: "700", color: "#111827" },
  pickSub: { marginTop: 4, fontSize: 13, color: "#6b7280" },
  primary: {
    height: 44,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: color.white, fontWeight: "700" },
  off: { backgroundColor: color.slate200 },
  error: { color: color.danger },
  ok: { color: color.leafText, fontWeight: "600" },
});
