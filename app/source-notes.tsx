import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Redirect, router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "../components/ScreenHeader";
import { useAuth } from "../lib/auth";
import { convertNoteToSource, deleteNote, listNotes, saveNote, type ScaNote } from "../lib/sourceHub";
import { t } from "../lib/strings";
import { color } from "../lib/theme";

export default function SourceNotesScreen() {
  const { session, ready } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sca-notes"], queryFn: listNotes });
  const [editor, setEditor] = useState<Partial<ScaNote> | null>(null);

  const persist = useMutation({
    mutationFn: () =>
      saveNote({
        id: editor?.id,
        title: editor?.title ?? "",
        body: editor?.body ?? "",
      }),
    onSuccess: async () => {
      setEditor(null);
      await qc.invalidateQueries({ queryKey: ["sca-notes"] });
    },
  });

  const remove = useMutation({
    mutationFn: deleteNote,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sca-notes"] }),
  });

  const convert = useMutation({
    mutationFn: convertNoteToSource,
    onSuccess: async (key) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sca-notes"] }),
        qc.invalidateQueries({ queryKey: ["sca", "sources"] }),
        qc.invalidateQueries({ queryKey: ["sca-dashboard"] }),
      ]);
      router.replace(`/source-contact/${encodeURIComponent(key)}`);
    },
  });

  if (!ready) return null;
  if (!session) return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader
        title={t.sourceNotesTitle}
        onBack={() => router.back()}
        right={
          <Pressable
            style={styles.add}
            onPress={() => setEditor({ title: "", body: "" })}
          >
            <Text style={styles.addText}>{t.sourceNoteAdd}</Text>
          </Pressable>
        }
      />
      <Text style={styles.hint}>{t.sourceNotesHint}</Text>
      {q.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.leaf} />
        </View>
      ) : (
        <FlatList
          data={q.data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.empty}>{t.sourceNoteEmpty}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Pressable onPress={() => setEditor(item)} style={{ flex: 1 }}>
                <Text style={styles.title}>{item.title || "Ghi chú"}</Text>
                <Text numberOfLines={3} style={styles.body}>
                  {item.body || "—"}
                </Text>
              </Pressable>
              <View style={styles.rowActions}>
                <Pressable
                  style={styles.promote}
                  disabled={convert.isPending}
                  onPress={() => convert.mutate(item)}
                >
                  <Text style={styles.promoteText}>{t.sourceNoteConvert}</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    Alert.alert("Xóa ghi chú?", item.title || "Ghi chú", [
                      { text: "Huỷ", style: "cancel" },
                      { text: "Xóa", style: "destructive", onPress: () => remove.mutate(item.id) },
                    ])
                  }
                >
                  <Text style={styles.delete}>Xóa</Text>
                </Pressable>
              </View>
              {convert.error instanceof Error ? <Text style={styles.error}>{convert.error.message}</Text> : null}
            </View>
          )}
        />
      )}

      <Modal visible={Boolean(editor)} animationType="slide" onRequestClose={() => setEditor(null)}>
        <SafeAreaView style={styles.safe}>
          <ScreenHeader title={editor?.id ? "Sửa ghi chú" : t.sourceNoteAdd} onBack={() => setEditor(null)} />
          <View style={styles.form}>
            <TextInput
              value={editor?.title ?? ""}
              onChangeText={(title) => setEditor((cur) => ({ ...cur, title }))}
              placeholder="Tiêu đề"
              style={styles.input}
            />
            <TextInput
              value={editor?.body ?? ""}
              onChangeText={(body) => setEditor((cur) => ({ ...cur, body }))}
              placeholder="Nội dung ghi chú…"
              multiline
              style={[styles.input, styles.area]}
            />
            {persist.error instanceof Error ? <Text style={styles.error}>{persist.error.message}</Text> : null}
            <Pressable
              style={[styles.primary, persist.isPending && styles.off]}
              disabled={persist.isPending || !(editor?.body?.trim() || editor?.title?.trim())}
              onPress={() => persist.mutate()}
            >
              <Text style={styles.primaryText}>{persist.isPending ? t.saving : t.save}</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  hint: { paddingHorizontal: 16, paddingBottom: 8, fontSize: 13, color: color.muted },
  list: { padding: 12, gap: 10, flexGrow: 1 },
  center: { padding: 28, alignItems: "center" },
  empty: { color: color.muted },
  card: {
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    backgroundColor: color.white,
  },
  title: { fontSize: 16, fontWeight: "700", color: color.text },
  body: { marginTop: 4, fontSize: 13, color: color.muted },
  rowActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  promote: {
    backgroundColor: color.leafSoft,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: color.leaf,
  },
  promoteText: { color: color.leaf, fontWeight: "700", fontSize: 12 },
  delete: { color: color.danger, fontWeight: "600" },
  add: { backgroundColor: color.leaf, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  addText: { color: color.white, fontWeight: "700", fontSize: 12 },
  form: { padding: 16, gap: 12 },
  input: {
    borderWidth: 1,
    borderColor: color.slate200,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 48,
    fontSize: 16,
    color: color.text,
  },
  area: { minHeight: 160, textAlignVertical: "top", paddingTop: 12 },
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
});
