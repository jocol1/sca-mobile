import { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { CheckCircle2 } from "lucide-react-native";
import { SCA_ADVISORS, searchAdvisors, type ScaAdvisorId } from "../../lib/sca/core/advisors";
import { AdvisorAvatar } from "./AdvisorAvatar";

type Props = {
  open: boolean;
  selected: ScaAdvisorId | ScaAdvisorId[];
  onSelect: (id: ScaAdvisorId) => void;
  onClose: () => void;
  title?: string;
  hint?: string;
};

/** Sheet chọn quân sư — list + ảnh giống CRM AdvisorPicker (mobile sheet). */
export function AdvisorPickerSheet({
  open,
  selected,
  onSelect,
  onClose,
  title = "Chọn quân sư",
  hint,
}: Props) {
  const [query, setQuery] = useState("");
  const matched = useMemo(() => new Set(searchAdvisors(query).map((a) => a.id)), [query]);
  const selectedIds = Array.isArray(selected) ? selected : [selected];
  const multi = Array.isArray(selected);

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Tìm theo tên hoặc ống kính…"
            placeholderTextColor="#6B5842"
            style={styles.search}
          />
          <ScrollView style={styles.list} contentContainerStyle={{ paddingBottom: 24 }}>
            {SCA_ADVISORS.map((advisor) => {
              const active = selectedIds.includes(advisor.id);
              const hit = matched.has(advisor.id);
              return (
                <Pressable
                  key={advisor.id}
                  disabled={!hit}
                  onPress={() => {
                    onSelect(advisor.id);
                    if (!multi) onClose();
                  }}
                  style={[styles.row, active && styles.rowOn, !hit && styles.rowDim]}
                >
                  <AdvisorAvatar advisor={advisor} size="sm" round />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, active && styles.nameOn]} numberOfLines={1}>
                      {advisor.name}
                    </Text>
                    <Text style={styles.lens} numberOfLines={1}>
                      {advisor.lens}
                    </Text>
                  </View>
                  {active ? <CheckCircle2 size={18} color="#9E2A2B" /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          {multi ? (
            <Pressable style={styles.done} onPress={onClose}>
              <Text style={styles.doneText}>Xong · đã chọn {selectedIds.length}</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.close} onPress={onClose}>
              <Text style={styles.closeText}>Đóng</Text>
            </Pressable>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(35,27,18,0.45)" },
  sheet: {
    maxHeight: "88%",
    backgroundColor: "#F6EFE2",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#C8A96E",
    marginBottom: 8,
  },
  title: { fontSize: 17, fontWeight: "800", color: "#231B12" },
  hint: { fontSize: 12, color: "#6B5842", marginTop: 4, marginBottom: 6 },
  search: {
    marginTop: 8,
    height: 44,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.8)",
    backgroundColor: "#FBF7EE",
    paddingHorizontal: 12,
    fontSize: 15,
    color: "#231B12",
  },
  list: { marginTop: 8 },
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderLeftWidth: 2,
    borderLeftColor: "transparent",
  },
  rowOn: { borderLeftColor: "#9E2A2B", backgroundColor: "#F9E6E2" },
  rowDim: { opacity: 0.35 },
  name: { fontSize: 14, fontWeight: "700", color: "#231B12" },
  nameOn: { color: "#7F1D1D" },
  lens: { fontSize: 11, color: "#6B5842", marginTop: 1 },
  done: {
    marginTop: 8,
    height: 48,
    borderRadius: 4,
    backgroundColor: "#9E2A2B",
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: { color: "#FBF7EE", fontWeight: "800", fontSize: 15 },
  close: { alignItems: "center", paddingVertical: 10 },
  closeText: { color: "#6B5842", fontWeight: "700" },
});
