import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { FileUp, Image as ImageIcon, Link2, Plus, Trash2 } from "lucide-react-native";
import { saveDossier } from "../../lib/api";
import { DOC_ICON, EVENT_ICON } from "../../lib/chrome";
import { parseDated } from "../../lib/parse";
import { t } from "../../lib/strings";
import { fieldValues } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier, ScaSavedField } from "../../lib/types";
import { TabTitle } from "./FieldBlock";

export function LibraryPane({ dossier }: { dossier: ScaDossier }) {
  const client = useQueryClient();
  const [pane, setPane] = useState<"docs" | "events">("docs");
  const [draft, setDraft] = useState("");
  const key = pane === "docs" ? "library_doc" : "life_event";
  const rows = fieldValues(dossier, key);

  const save = useMutation({
    mutationFn: async (fields: ScaSavedField[]) =>
      saveDossier({
        id: dossier.id,
        sourceText: dossier.sourceText,
        fields,
        stage: dossier.stage ?? "smart",
      }),
    onSuccess: () => {
      setDraft("");
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
    },
    onError: (err) => Alert.alert(t.loadError, err instanceof Error ? err.message : t.loadError),
  });

  function replaceKey(values: string[]) {
    const others = dossier.fields.filter((f) => f.key !== key);
    const next: ScaSavedField[] = [
      ...others,
      ...values
        .filter((v) => v.trim())
        .map((value) => ({ key, value: value.trim(), kind: "fact" as const, excerpt: "library" })),
    ];
    save.mutate(next);
  }

  function addRow(text?: string) {
    const value = (text ?? draft).trim();
    if (!value) return;
    replaceKey([...rows, value]);
  }

  function removeAt(index: number) {
    replaceKey(rows.filter((_, i) => i !== index));
  }

  async function pickDocument() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const label = asset.name || "Tài liệu";
      const line = asset.uri ? `${label} · ${asset.uri}` : label;
      addRow(line);
    } catch (err) {
      Alert.alert(t.loadError, err instanceof Error ? err.message : t.loadError);
    }
  }

  async function pickImage() {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return;
      const shot = await ImagePicker.launchImageLibraryAsync({
        quality: 0.8,
        allowsMultipleSelection: false,
      });
      if (shot.canceled || !shot.assets?.[0]) return;
      const asset = shot.assets[0];
      const name = asset.fileName || "Ảnh đính kèm";
      addRow(`${name} · ${asset.uri}`);
    } catch (err) {
      Alert.alert(t.loadError, err instanceof Error ? err.message : t.loadError);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <TabTitle>{t.tab_library}</TabTitle>
        <View style={styles.seg}>
          {(["docs", "events"] as const).map((id) => (
            <Pressable key={id} onPress={() => setPane(id)} style={[styles.chip, pane === id && styles.chipOn]}>
              <Text style={[styles.chipText, pane === id && styles.chipTextOn]}>
                {id === "docs" ? t.libraryDocs : t.libraryEvents}
              </Text>
            </Pressable>
          ))}
        </View>

        {pane === "docs" ? (
          <View style={styles.tools}>
            <Pressable style={styles.tool} onPress={() => void pickDocument()} disabled={save.isPending}>
              <FileUp size={16} color={color.leafText} />
              <Text style={styles.toolText}>File</Text>
            </Pressable>
            <Pressable style={styles.tool} onPress={() => void pickImage()} disabled={save.isPending}>
              <ImageIcon size={16} color={color.leafText} />
              <Text style={styles.toolText}>Ảnh</Text>
            </Pressable>
            <Pressable
              style={styles.tool}
              onPress={() => {
                if (!draft.trim()) setDraft("https://");
              }}
            >
              <Link2 size={16} color={color.leafText} />
              <Text style={styles.toolText}>Link</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.addRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={pane === "docs" ? "Link / tên tài liệu…" : "Sự kiện đời sống (ngày — mô tả)"}
            placeholderTextColor={color.faint}
            style={styles.input}
            autoCapitalize="none"
          />
          <Pressable style={styles.addBtn} onPress={() => addRow()} disabled={save.isPending}>
            {save.isPending ? <ActivityIndicator color={color.white} /> : <Plus size={18} color={color.white} />}
          </Pressable>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {rows.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>{t.emptyYet}</Text>
            <Text style={styles.emptyHint}>
              {pane === "docs" ? "Thêm file, ảnh hoặc dán URL rồi bấm +." : "Thêm mốc sự kiện đời sống."}
            </Text>
          </View>
        ) : null}
        {pane === "docs"
          ? rows.map((doc, index) => {
              const Icon = DOC_ICON;
              const urlMatch = doc.match(/https?:\/\/\S+/i);
              const fileMatch = doc.match(/(file:|content:|ph:\/\/)\S+/i);
              const openUri = urlMatch?.[0] || fileMatch?.[0] || null;
              return (
                <View key={index} style={styles.card}>
                  <View style={styles.icon}>
                    <Icon size={18} color={color.leafText} />
                  </View>
                  <Pressable style={{ flex: 1 }} onPress={() => openUri && void Linking.openURL(openUri)}>
                    <Text style={[styles.doc, openUri ? styles.link : null]} numberOfLines={3}>
                      {doc}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => removeAt(index)} hitSlop={8}>
                    <Trash2 size={16} color={color.danger} />
                  </Pressable>
                </View>
              );
            })
          : rows.map((event, index) => {
              const item = parseDated(event);
              const Icon = EVENT_ICON;
              return (
                <View key={index} style={styles.card}>
                  <View style={[styles.icon, { backgroundColor: "#fffbeb" }]}>
                    <Icon size={18} color={color.amber} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    {item.when ? <Text style={styles.when}>{item.when}</Text> : null}
                    <Text style={styles.doc}>{item.body}</Text>
                  </View>
                  <Pressable onPress={() => removeAt(index)} hitSlop={8}>
                    <Trash2 size={16} color={color.danger} />
                  </Pressable>
                </View>
              );
            })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.pane },
  header: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
  seg: {
    alignSelf: "stretch",
    flexDirection: "row",
    padding: 4,
    borderRadius: 14,
    backgroundColor: color.slate100,
    gap: 4,
  },
  chip: { flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  chipOn: { backgroundColor: color.white },
  chipText: { fontSize: 14, fontWeight: "700", color: color.muted, textAlign: "center" },
  chipTextOn: { color: color.leafText },
  tools: { flexDirection: "row", gap: 8 },
  tool: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.leafBorder,
    backgroundColor: color.leafSofter,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  toolText: { fontSize: 13, fontWeight: "800", color: color.leafText },
  addRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingHorizontal: 12,
    fontSize: 14,
    color: color.text,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 12 },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    padding: 20,
    gap: 8,
  },
  empty: { color: color.muted, fontStyle: "italic", fontSize: 16 },
  emptyHint: { color: color.faint, fontSize: 14, lineHeight: 20 },
  card: {
    flexDirection: "row",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: color.white,
    borderWidth: 1,
    borderColor: color.slate200,
    alignItems: "center",
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: color.leafSofter,
    alignItems: "center",
    justifyContent: "center",
  },
  doc: { fontSize: 15, lineHeight: 22, color: color.text, fontWeight: "600" },
  link: { color: color.blue, textDecorationLine: "underline" },
  when: { fontSize: 12, fontWeight: "800", color: color.amber },
});
