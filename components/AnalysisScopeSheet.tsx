import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { askChatAi, saveDossier, writeFields } from "../lib/api";
import { summarizeDossier } from "../lib/chatAi";
import { fieldLabel, t } from "../lib/strings";
import { color } from "../lib/theme";
import type { ScaDossier, ScaDraftField, ScaSavedField } from "../lib/types";

const ANALYSIS_SCOPE_TABS = [
  { id: "personality", label: "Tâm lý & hành vi" },
  { id: "motive", label: "Động cơ & lợi ích" },
  { id: "relations", label: "Mạng lưới quan hệ" },
  { id: "strategy", label: "Chiến lược quan hệ" },
  { id: "counsel", label: "AI Quân sư" },
] as const;

type Props = {
  open: boolean;
  dossier: ScaDossier;
  onClose: () => void;
  onOpenCounsel?: () => void;
};

export function AnalysisScopeSheet({ open, dossier, onClose, onOpenCounsel }: Props) {
  const client = useQueryClient();
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(ANALYSIS_SCOPE_TABS.map((tab) => tab.id)),
  );
  const [extra, setExtra] = useState("");
  const [proposals, setProposals] = useState<ScaDraftField[] | null>(null);
  const [dropped, setDropped] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: async () => {
      const scopes = ANALYSIS_SCOPE_TABS.filter((tab) => selected.has(tab.id)).map((tab) => tab.label);
      if (!scopes.length) throw new Error("Chọn ít nhất một mục để phân tích.");
      const prompt = [
        "Bạn là chuyên gia SCA. Phân tích hồ sơ và đề xuất field JSON.",
        `Phạm vi: ${scopes.join(", ")}.`,
        'Trả JSON: {"fields":[{"key":"...","value":"...","kind":"insight","excerpt":"..."}]}',
        "Chỉ dùng key chuẩn SCA (personality, motive, strategy, counsel_situation, counsel_move, counsel_avoid, counsel_ask, trusted, rival, …).",
        "Tiếng Việt, ngắn, không bịa.",
        "",
        "Hồ sơ:",
        summarizeDossier(dossier),
        extra.trim() ? `\nThêm thông tin:\n${extra.trim()}` : "",
      ].join("\n");
      const { answer, fields } = await askChatAi({
        question: prompt,
        dossierName: dossier.displayName,
      });
      if (fields.length) return fields;
      const cleaned = answer.trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      try {
        const parsed = JSON.parse(cleaned) as { fields?: ScaDraftField[] };
        if (Array.isArray(parsed.fields) && parsed.fields.length) return parsed.fields;
      } catch {
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]) as { fields?: ScaDraftField[] };
          if (Array.isArray(parsed.fields) && parsed.fields.length) return parsed.fields;
        }
      }
      throw new Error("AI chưa trả được đề xuất. Thử lại hoặc bổ sung ghi chú.");
    },
    onSuccess: (fields) => {
      setError(null);
      setDropped(new Set());
      setProposals(fields);
    },
    onError: (err) => setError(err instanceof Error ? err.message : t.loadError),
  });

  const save = useMutation({
    mutationFn: async (kept: ScaSavedField[]) => {
      const merged = writeFields(dossier.fields, kept);
      return saveDossier({
        id: dossier.id,
        sourceText: [dossier.sourceText, extra.trim()].filter(Boolean).join("\n\n").slice(0, 8000),
        fields: merged,
        stage: dossier.stage ?? "smart",
      });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
      void client.invalidateQueries({ queryKey: ["sca-dossier", dossier.id] });
      setProposals(null);
      setExtra("");
      onClose();
    },
  });

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const kept = (proposals ?? [])
    .filter((f) => f.value.trim() && !dropped.has(f.key + "|" + f.value))
    .map(({ key, value, kind, excerpt }) => ({ key, value, kind, excerpt }));

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>AI phân tích</Text>
          <Text style={styles.sub}>Chọn phạm vi — giống CRM: đề xuất trước, bạn xác nhận rồi mới ghi.</Text>

          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={styles.body}>
            {proposals === null ? (
              <>
                {ANALYSIS_SCOPE_TABS.map((tab) => {
                  const on = selected.has(tab.id);
                  return (
                    <Pressable key={tab.id} onPress={() => toggle(tab.id)} style={[styles.scope, on && styles.scopeOn]}>
                      <Text style={[styles.scopeText, on && styles.scopeTextOn]}>{tab.label}</Text>
                      <Text style={styles.check}>{on ? "✓" : ""}</Text>
                    </Pressable>
                  );
                })}
                <TextInput
                  value={extra}
                  onChangeText={setExtra}
                  placeholder="Thêm thông tin (tuỳ chọn)…"
                  placeholderTextColor={color.inkMuted}
                  multiline
                  style={styles.input}
                />
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Pressable
                  style={[styles.primary, run.isPending && styles.disabled]}
                  disabled={run.isPending}
                  onPress={() => run.mutate()}
                >
                  {run.isPending ? (
                    <ActivityIndicator color={color.white} />
                  ) : (
                    <Text style={styles.primaryText}>Chạy phân tích</Text>
                  )}
                </Pressable>
                {onOpenCounsel ? (
                  <Pressable
                    style={styles.ghost}
                    onPress={() => {
                      onClose();
                      onOpenCounsel();
                    }}
                  >
                    <Text style={styles.ghostText}>Hoặc chọn Quân sư để phân tích →</Text>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <>
                <Text style={styles.sub}>{t.smartConfirmHint}</Text>
                {proposals.map((field) => {
                  const key = field.key + "|" + field.value;
                  const off = dropped.has(key);
                  return (
                    <Pressable
                      key={key}
                      onPress={() =>
                        setDropped((prev) => {
                          const next = new Set(prev);
                          if (next.has(key)) next.delete(key);
                          else next.add(key);
                          return next;
                        })
                      }
                      style={[styles.proposal, off && styles.proposalOff]}
                    >
                      <Text style={styles.proposalKey}>{fieldLabel(field.key)}</Text>
                      <Text style={styles.proposalVal}>{field.value}</Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  style={[styles.primary, (!kept.length || save.isPending) && styles.disabled]}
                  disabled={!kept.length || save.isPending}
                  onPress={() => save.mutate(kept)}
                >
                  <Text style={styles.primaryText}>
                    {save.isPending ? t.saving : t.smartConfirmApply}
                  </Text>
                </Pressable>
                <Pressable style={styles.ghost} onPress={() => setProposals(null)}>
                  <Text style={styles.ghostText}>{t.smartConfirmBack}</Text>
                </Pressable>
              </>
            )}
          </ScrollView>

          <Pressable style={styles.close} onPress={onClose}>
            <Text style={styles.closeText}>{t.close}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.45)" },
  sheet: {
    backgroundColor: color.parchment,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 8,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.bronze,
    marginBottom: 6,
  },
  title: { fontSize: 18, fontWeight: "800", color: color.ink },
  sub: { fontSize: 13, lineHeight: 18, color: color.inkMuted, marginBottom: 4 },
  body: { gap: 8, paddingBottom: 8 },
  scope: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.bronze,
    backgroundColor: color.parchmentCard,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  scopeOn: { borderColor: color.seal, backgroundColor: "#F9E6E2" },
  scopeText: { fontSize: 14, fontWeight: "700", color: color.ink },
  scopeTextOn: { color: color.seal },
  check: { fontSize: 16, fontWeight: "800", color: color.seal },
  input: {
    minHeight: 88,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.bronze,
    backgroundColor: color.parchmentCard,
    padding: 12,
    fontSize: 15,
    color: color.ink,
    textAlignVertical: "top",
  },
  primary: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: color.seal,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: color.white, fontWeight: "800", fontSize: 15 },
  disabled: { opacity: 0.55 },
  ghost: { minHeight: 40, alignItems: "center", justifyContent: "center" },
  ghostText: { color: color.ink, fontWeight: "700", fontSize: 14 },
  error: { color: color.danger, fontSize: 13 },
  proposal: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.bronze,
    backgroundColor: color.parchmentCard,
    padding: 12,
    gap: 4,
  },
  proposalOff: { opacity: 0.4 },
  proposalKey: { fontSize: 12, fontWeight: "800", color: color.inkMuted },
  proposalVal: { fontSize: 14, color: color.ink, lineHeight: 20 },
  close: { alignItems: "center", paddingVertical: 8 },
  closeText: { fontSize: 14, fontWeight: "700", color: color.inkMuted },
});
