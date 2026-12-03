import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Landmark, Target, UserRound } from "lucide-react-native";
import {
  PORTRAIT_ROLES,
  PORTRAIT_TRAITS,
  readPortrait,
  writePortrait,
  type ScaPortrait,
} from "../lib/portrait";
import { color } from "../lib/theme";

export function PortraitStrip({
  value,
  onSave,
  saving,
}: {
  value: string;
  onSave: (next: string) => void;
  saving?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const portrait = readPortrait(value);
  const [draft, setDraft] = useState<ScaPortrait>(portrait);

  function openEditor() {
    setDraft(readPortrait(value));
    setOpen(true);
  }

  return (
    <>
      <Pressable onPress={openEditor} style={styles.strip} disabled={saving}>
        {portrait.role ? (
          <View style={styles.chips}>
            <View style={[styles.chip, { backgroundColor: "#dbeafe" }]}>
              <Landmark size={12} color="#1e40af" />
              <Text style={[styles.chipText, { color: "#1e40af" }]} numberOfLines={1}>
                {portrait.role}
              </Text>
            </View>
            {portrait.figure ? (
              <View style={[styles.chip, { backgroundColor: "#ede9fe" }]}>
                <UserRound size={12} color="#5b21b6" />
                <Text style={[styles.chipText, { color: "#5b21b6" }]} numberOfLines={1}>
                  {portrait.figure}
                </Text>
              </View>
            ) : null}
            {portrait.trait ? (
              <View style={[styles.chip, { backgroundColor: "#ccfbf1" }]}>
                <Target size={12} color="#0f766e" />
                <Text style={[styles.chipText, { color: "#0f766e" }]} numberOfLines={1}>
                  {portrait.trait}
                </Text>
              </View>
            ) : null}
          </View>
        ) : (
          <Text style={styles.empty}>Chọn chân dung vai trò…</Text>
        )}
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.title}>Chân dung hồ sơ</Text>
            <Text style={styles.label}>Vai trò</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
              {PORTRAIT_ROLES.map((role) => {
                const on = draft.role === role;
                return (
                  <Pressable
                    key={role}
                    onPress={() => setDraft((d) => ({ ...d, role, source: "manual" }))}
                    style={[styles.pick, on && styles.pickOn]}
                  >
                    <Text style={[styles.pickText, on && styles.pickTextOn]}>{role}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Text style={styles.label}>Hình tượng</Text>
            <TextInput
              value={draft.figure ?? ""}
              onChangeText={(figure) => setDraft((d) => ({ ...d, figure, source: "manual" }))}
              placeholder="VD: Người giữ cửa…"
              placeholderTextColor={color.faint}
              style={styles.input}
            />
            <Text style={styles.label}>Đặc điểm</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
              {PORTRAIT_TRAITS.map((trait) => {
                const on = draft.trait === trait;
                return (
                  <Pressable
                    key={trait}
                    onPress={() => setDraft((d) => ({ ...d, trait, source: "manual" }))}
                    style={[styles.pick, on && styles.pickOn]}
                  >
                    <Text style={[styles.pickText, on && styles.pickTextOn]}>{trait}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable
              style={styles.save}
              onPress={() => {
                onSave(writePortrait(draft));
                setOpen(false);
              }}
            >
              <Text style={styles.saveText}>Lưu chân dung</Text>
            </Pressable>
            <Pressable onPress={() => setOpen(false)} style={styles.close}>
              <Text style={styles.closeText}>Đóng</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  strip: { marginTop: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: 140,
  },
  chipText: { fontSize: 11, fontWeight: "700" },
  empty: { fontSize: 12, color: color.faint, fontWeight: "600" },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" },
  sheet: {
    backgroundColor: color.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    gap: 10,
    maxHeight: "80%",
  },
  title: { fontSize: 17, fontWeight: "800", color: color.text },
  label: { fontSize: 12, fontWeight: "800", color: color.muted, marginTop: 4 },
  row: { gap: 8, paddingVertical: 4 },
  pick: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: color.slate50,
  },
  pickOn: { borderColor: color.blue, backgroundColor: color.blue50 },
  pickText: { fontSize: 13, fontWeight: "700", color: color.slate700 },
  pickTextOn: { color: color.blue700 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: color.text,
  },
  save: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  saveText: { color: color.white, fontWeight: "800" },
  close: { alignItems: "center", paddingVertical: 8 },
  closeText: { color: color.muted, fontWeight: "700" },
});
