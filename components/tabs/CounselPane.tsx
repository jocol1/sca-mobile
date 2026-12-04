import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  BookmarkCheck,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  History,
  Lightbulb,
  RefreshCw,
  Sparkles,
  Trash2,
  User,
  Users,
} from "lucide-react-native";
import { askChatAi, saveDossier, writeFields } from "../../lib/api";
import { advisorById, type ScaAdvisor, type ScaAdvisorId } from "../../lib/sca/core/advisors";
import {
  advisorAfterUserMessage,
  advisorPlanUserMessage,
  advisorStepsUserMessage,
  parseAdvisorAfter,
  parseAdvisorPlan,
  parseAdvisorSteps,
  type ScaAdvisorPlanBody,
  type ScaAdvisorStep,
} from "../../lib/sca/core/advisorCounsel";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { asCoreDossier, type ScaDossier, type ScaSavedField } from "../../lib/types";
import { AdvisorAvatar } from "../advisor/AdvisorAvatar";
import { AdvisorPickerSheet } from "../advisor/AdvisorPickerSheet";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const MODES = [
  { id: "single", label: "Đơn", Icon: User },
  { id: "council", label: "Hội", Icon: Users },
  { id: "prep", label: "Chuẩn bị", Icon: CalendarClock },
  { id: "after", label: "Sau gặp", Icon: CalendarCheck },
] as const;

type Mode = (typeof MODES)[number]["id"];

const SEAL: Record<string, string> = {
  counsel_situation: "THẾ",
  counsel_move: "NÊN",
  counsel_avoid: "TRÁNH",
  counsel_ask: "HỎI",
};

type AdvisorStepAnswer = { question: string; answer: string };

type CounselHistoryEntry = {
  id: string;
  at: string;
  advisor: string;
  mode: "single" | "council";
  situation: string;
  move: string;
  avoid: string;
  ask: string;
  steps?: AdvisorStepAnswer[];
};

const HISTORY_KEY = "counsel_plans";

function readCounselHistory(fields: ScaSavedField[]): CounselHistoryEntry[] {
  const raw = fields.find((field) => field.key === HISTORY_KEY)?.value?.trim() ?? "";
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CounselHistoryEntry => Boolean(item && typeof item === "object" && (item as CounselHistoryEntry).id))
      .slice(0, 40);
  } catch {
    return [];
  }
}

function writeCounselHistory(entries: CounselHistoryEntry[]): { key: string; value: string } {
  return { key: HISTORY_KEY, value: JSON.stringify(entries.slice(0, 40)) };
}

function newCounselHistoryId(): string {
  return `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function uiSteps(advisor: ScaAdvisor, steps: ScaAdvisorStep[]): AdvisorStepAnswer[] {
  return advisor.questions.map((question, index) => {
    const step = steps[index];
    const answer = [step?.insight, step?.found.filter(Boolean).join("; ")].filter(Boolean).join("\n");
    return { question, answer };
  });
}

function coreSteps(steps: AdvisorStepAnswer[]): ScaAdvisorStep[] {
  return steps.map((step) => {
    const answer = step.answer.trim();
    return { found: answer ? [answer] : [], insight: answer, confidence: answer ? 70 : 0, sources: [] };
  });
}

function fieldsFromPlan(plan: ScaAdvisorPlanBody, excerpt: string): ScaSavedField[] {
  const row = (key: string, value: string): ScaSavedField | null => {
    const text = value.trim();
    if (!text) return null;
    return { key, value: text, kind: "hypothesis", excerpt };
  };
  return [
    row("counsel_situation", plan.summary),
    row("counsel_move", plan.approach.join("\n")),
    row("counsel_avoid", plan.avoid.join("\n")),
    row("counsel_ask", plan.nextQuestions.join("\n")),
  ].filter((field): field is ScaSavedField => field != null);
}

export function CounselPane({ dossier }: { dossier: ScaDossier }) {
  const client = useQueryClient();
  const savedAdvisor = fieldValue(dossier, "counsel_advisor");
  const initialId = (advisorById(savedAdvisor)?.id ?? "gia_hu") as ScaAdvisorId;

  const [mode, setMode] = useState<Mode>("single");
  const [advisorId, setAdvisorId] = useState<ScaAdvisorId>(initialId);
  const [councilIds, setCouncilIds] = useState<ScaAdvisorId[]>([initialId]);
  const [pickOpen, setPickOpen] = useState(false);
  const [openStep, setOpenStep] = useState(0);
  const [steps, setSteps] = useState<AdvisorStepAnswer[]>([]);
  const [planFields, setPlanFields] = useState<ScaSavedField[]>([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prepTitle, setPrepTitle] = useState("");
  const [prepWhen, setPrepWhen] = useState("");
  const [prepPlace, setPrepPlace] = useState("");
  const [prepBrief, setPrepBrief] = useState<string | null>(null);
  const [afterNote, setAfterNote] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);

  const advisor = useMemo(() => advisorById(advisorId)!, [advisorId]);
  const history = useMemo(() => readCounselHistory(dossier.fields), [dossier.fields]);
  const stripAdvisors: ScaAdvisor[] =
    mode === "council"
      ? (councilIds.map((id) => advisorById(id)).filter(Boolean) as ScaAdvisor[])
      : [advisor];

  const analyze = useMutation({
    mutationFn: async () => {
      if (mode === "council" && councilIds.length < 2) throw new Error("Hội đồng cần chọn ít nhất 2 quân sư.");
      const { answer } = await askChatAi({
        question: advisorStepsUserMessage(asCoreDossier(dossier), advisor),
        dossierName: dossier.displayName,
      });
      const parsed = parseAdvisorSteps(answer);
      if (!parsed) throw new Error("Không đọc được phân tích.");
      return { steps: uiSteps(advisor, parsed), fields: [] as ScaSavedField[] };
    },
    onSuccess: (parsed) => {
      setError(null);
      setSteps(parsed.steps);
      setPlanFields(parsed.fields);
      setSaved(false);
      setOpenStep(0);
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    },
    onError: (err) => setError(err instanceof Error ? err.message : t.loadError),
  });

  const writePlan = useMutation({
    mutationFn: async () => {
      if (!steps.length) throw new Error("Phân tích 5 bước trước đã.");
      const { answer } = await askChatAi({
        question: advisorPlanUserMessage(asCoreDossier(dossier), advisor, coreSteps(steps), []),
        dossierName: dossier.displayName,
      });
      const plan = parseAdvisorPlan(answer);
      if (!plan) throw new Error("Không đọc được bản kế.");
      return fieldsFromPlan(plan, advisor.name);
    },
    onSuccess: (fields) => {
      setPlanFields(fields);
      setSaved(false);
    },
    onError: (err) => setError(err instanceof Error ? err.message : t.loadError),
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!planFields.length) throw new Error("Chưa có bản kế để lưu.");
      const advisorLabel =
        mode === "council" ? stripAdvisors.map((a) => a.name).join(" · ") : advisor.name;
      const entry: CounselHistoryEntry = {
        id: newCounselHistoryId(),
        at: new Date().toISOString(),
        advisor: advisorLabel,
        mode: mode === "council" ? "council" : "single",
        situation: planFields.find((f) => f.key === "counsel_situation")?.value ?? "",
        move: planFields.find((f) => f.key === "counsel_move")?.value ?? "",
        avoid: planFields.find((f) => f.key === "counsel_avoid")?.value ?? "",
        ask: planFields.find((f) => f.key === "counsel_ask")?.value ?? "",
        steps: steps.filter((s) => s.answer.trim()),
      };
      const draft = [
        ...planFields,
        {
          key: "counsel_advisor",
          value: advisorLabel,
          kind: "hypothesis" as const,
          excerpt: advisor.lens,
        },
        writeCounselHistory([entry, ...readCounselHistory(dossier.fields)]),
      ];
      return saveDossier({
        id: dossier.id,
        sourceText: dossier.sourceText,
        fields: writeFields(dossier.fields, draft),
        stage: dossier.stage ?? "smart",
      });
    },
    onSuccess: () => {
      setSaved(true);
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
      void client.invalidateQueries({ queryKey: ["sca-dossier", dossier.id] });
    },
    onError: (err) => Alert.alert(t.loadError, err instanceof Error ? err.message : t.loadError),
  });

  const removeHistory = useMutation({
    mutationFn: async (id: string) => {
      const next = readCounselHistory(dossier.fields).filter((e) => e.id !== id);
      return saveDossier({
        id: dossier.id,
        sourceText: dossier.sourceText,
        fields: writeFields(dossier.fields, [writeCounselHistory(next)]),
        stage: dossier.stage ?? "smart",
      });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
      void client.invalidateQueries({ queryKey: ["sca-people"] });
    },
  });

  function openHistoryEntry(entry: CounselHistoryEntry) {
    setPlanFields(
      [
        entry.situation && {
          key: "counsel_situation",
          value: entry.situation,
          kind: "hypothesis" as const,
          excerpt: entry.advisor,
        },
        entry.move && {
          key: "counsel_move",
          value: entry.move,
          kind: "hypothesis" as const,
          excerpt: entry.advisor,
        },
        entry.avoid && {
          key: "counsel_avoid",
          value: entry.avoid,
          kind: "hypothesis" as const,
          excerpt: entry.advisor,
        },
        entry.ask && {
          key: "counsel_ask",
          value: entry.ask,
          kind: "hypothesis" as const,
          excerpt: entry.advisor,
        },
      ].filter(Boolean) as ScaSavedField[],
    );
    if (entry.steps?.length) setSteps(entry.steps);
    setSaved(true);
    setHistoryOpen(false);
    setMode("single");
  }

  const prep = useMutation({
    mutationFn: async () => {
      const prompt = [
        `Soạn brief buổi gặp theo quân sư ${advisor.name} (${advisor.lens}).`,
        `Tiêu đề: ${prepTitle || "Buổi gặp"}`,
        `Thời gian: ${prepWhen || "chưa rõ"}`,
        `Địa điểm: ${prepPlace || "chưa rõ"}`,
        "Trả tiếng Việt, gồm: Mở đầu / Điểm nói / Tránh / Câu hỏi.",
        `Hồ sơ: ${dossier.displayName}`,
        ...TAB_KEYS.counsel.map((k) => `${fieldLabel(k)}: ${fieldValue(dossier, k) || "—"}`),
      ].join("\n");
      const { answer } = await askChatAi({ question: prompt, dossierName: dossier.displayName });
      return answer;
    },
    onSuccess: (text) => setPrepBrief(text),
    onError: (err) => setError(err instanceof Error ? err.message : t.loadError),
  });

  const after = useMutation({
    mutationFn: async () => {
      if (!afterNote.trim()) throw new Error("Nhập ghi chú sau buổi gặp.");
      const { answer } = await askChatAi({
        question: advisorAfterUserMessage(asCoreDossier(dossier), advisor, afterNote.trim()),
        dossierName: dossier.displayName,
      });
      const parsed = parseAdvisorAfter(answer);
      if (!parsed) throw new Error("Không đọc được ghi chú sau gặp.");
      return fieldsFromPlan(
        { summary: parsed.summary, approach: parsed.next, talkPoints: [], avoid: [], nextQuestions: parsed.learned },
        advisor.name,
      );
    },
    onSuccess: async (fields) => {
      setPlanFields(fields);
      await saveDossier({
        id: dossier.id,
        sourceText: [dossier.sourceText, afterNote.trim()].filter(Boolean).join("\n\n"),
        fields: writeFields(dossier.fields, [
          ...fields,
          { key: "counsel_advisor", value: advisor.name, kind: "hypothesis", excerpt: advisor.lens },
        ]),
        stage: dossier.stage ?? "smart",
      });
      setSaved(true);
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      Alert.alert("Đã cập nhật", "Đã ghi nhận sau buổi gặp vào hồ sơ.");
    },
    onError: (err) => setError(err instanceof Error ? err.message : t.loadError),
  });

  function setModeSafe(next: Mode) {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setMode(next);
    setError(null);
  }

  function onPick(id: ScaAdvisorId) {
    if (mode === "council") {
      setCouncilIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
      return;
    }
    setAdvisorId(id);
    setSteps([]);
    setPlanFields([]);
    setSaved(false);
  }

  const doneCount = steps.filter((s) => s.answer.trim()).length;
  const busy = analyze.isPending || writePlan.isPending || save.isPending || prep.isPending || after.isPending;

  const planValue = (key: string) =>
    planFields.find((f) => f.key === key)?.value || fieldValue(dossier, key);

  return (
    <View style={styles.root}>
      {/* CRM header */}
      <View style={styles.header}>
        <Seal mark="Mưu" />
        <Text style={styles.headerSub} numberOfLines={1}>
          Chọn quân sư · phân tích · lưu bản kế
        </Text>
        <Pressable style={[styles.iconBtn, styles.bronzeBtn]} onPress={() => setHistoryOpen(true)}>
          <History size={18} color="#5C3D1A" />
          {history.length ? <Text style={styles.histCount}>{history.length}</Text> : null}
        </Pressable>
        <Pressable
          style={[styles.iconBtn, planFields.length && !saved ? styles.sealBtn : styles.bronzeBtn]}
          disabled={!planFields.length || save.isPending || saved}
          onPress={() => save.mutate()}
        >
          {save.isPending ? (
            <ActivityIndicator color="#FBF7EE" size="small" />
          ) : saved ? (
            <BookmarkCheck size={18} color="#1F5E4B" />
          ) : (
            <Bookmark size={18} color={planFields.length ? "#FBF7EE" : "#5C3D1A"} />
          )}
        </Pressable>
      </View>

      {/* Mode tabs */}
      <View style={styles.modeRow}>
        {MODES.map((item) => {
          const on = mode === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setModeSafe(item.id)}
              style={[styles.modeTab, on && styles.modeTabOn]}
            >
              <item.Icon size={14} color={on ? "#FBF7EE" : "#5C3D1A"} />
              <Text style={[styles.modeText, on && styles.modeTextOn]} numberOfLines={1}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <Text style={styles.error} role="alert">
          {error}
        </Text>
      ) : null}

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {/* Advisor strip — CRM phone */}
        <View style={styles.strip}>
          <View style={styles.stripAvatars}>
            {stripAdvisors.slice(0, 3).map((item, i) => (
              <AdvisorAvatar
                key={item.id}
                advisor={item}
                size="md"
                round
                style={i > 0 ? { marginLeft: -10 } : undefined}
              />
            ))}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stripName} numberOfLines={1}>
              {stripAdvisors.map((a) => a.name).join(" · ") || "—"}
            </Text>
            <Text style={styles.stripExtra} numberOfLines={1}>
              {mode === "council"
                ? councilIds.length < 2
                  ? "Chọn ít nhất 2 quân sư"
                  : advisor.lens
                : advisor.lens}
            </Text>
          </View>
          <Pressable style={styles.changeBtn} onPress={() => setPickOpen(true)} disabled={busy}>
            <Text style={styles.changeText}>Đổi</Text>
          </Pressable>
        </View>

        {mode === "single" || mode === "council" ? (
          <>
            <View style={styles.card}>
              <View style={styles.stepsHead}>
                <Text style={styles.cardTitle}>
                  5 bước · {mode === "council" ? "Hội đồng" : advisor.name}
                </Text>
                <View style={styles.progressRow}>
                  <Text style={styles.muted}>{doneCount}/5</Text>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${(doneCount / 5) * 100}%` }]} />
                  </View>
                </View>
                <Pressable
                  style={[styles.sealBtnWide, analyze.isPending && styles.disabled]}
                  disabled={busy}
                  onPress={() => analyze.mutate()}
                >
                  {analyze.isPending ? (
                    <ActivityIndicator color="#FBF7EE" size="small" />
                  ) : steps.length ? (
                    <RefreshCw size={14} color="#FBF7EE" />
                  ) : (
                    <Sparkles size={14} color="#FBF7EE" />
                  )}
                  <Text style={styles.sealBtnText}>
                    {analyze.isPending ? "Đang phân tích…" : steps.length ? "Phân tích lại" : "Phân tích"}
                  </Text>
                </Pressable>
              </View>

              {!steps.length && !analyze.isPending ? (
                <Text style={styles.needBox}>
                  Bấm Phân tích để {advisor.name} đọc hồ sơ qua ống kính «{advisor.lens}».
                </Text>
              ) : null}

              {advisor.questions.map((question, index) => {
                const answer = steps[index]?.answer ?? "";
                const analysed = Boolean(answer.trim());
                const expanded = openStep === index;
                return (
                  <View key={question} style={[styles.step, expanded && styles.stepOpen]}>
                    <Pressable
                      style={styles.stepHead}
                      onPress={() => {
                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                        setOpenStep(expanded ? -1 : index);
                      }}
                    >
                      {analysed ? <CheckCircle2 size={18} color="#1F5E4B" /> : null}
                      <View style={styles.stepNum}>
                        <Text style={styles.stepNumText}>{index + 1}</Text>
                      </View>
                      <Text style={styles.stepQ} numberOfLines={expanded ? undefined : 2}>
                        {question}
                      </Text>
                      <ChevronDown
                        size={16}
                        color="#94a3b8"
                        style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
                      />
                    </Pressable>
                    {expanded ? (
                      <View style={styles.stepBody}>
                        <View style={styles.insightRow}>
                          <Lightbulb size={14} color="#8A6A32" />
                          <Text style={styles.insightLabel}>Nhận định</Text>
                        </View>
                        <Text style={styles.insightText}>{answer || "—"}</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>

            {/* Plan scroll frame */}
            <View style={styles.scrollFrame}>
              <View style={styles.scrollLine} />
              <View style={styles.planHead}>
                <Seal mark="Kế" big />
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Gợi ý hành động từ {advisor.name}</Text>
                  <Text style={styles.muted}>THẾ · NÊN · TRÁNH · HỎI</Text>
                </View>
              </View>
              <View style={styles.planActions}>
                <Pressable
                  style={[styles.bronzeBtnWide, (!steps.length || writePlan.isPending) && styles.disabled]}
                  disabled={!steps.length || busy}
                  onPress={() => writePlan.mutate()}
                >
                  {writePlan.isPending ? (
                    <ActivityIndicator color="#5C3D1A" size="small" />
                  ) : (
                    <Sparkles size={14} color="#5C3D1A" />
                  )}
                  <Text style={styles.bronzeBtnText}>{writePlan.isPending ? "Đang viết…" : "Viết bản kế"}</Text>
                </Pressable>
                <Pressable
                  style={[styles.sealBtnWide, (!planFields.length || saved) && styles.disabled]}
                  disabled={!planFields.length || save.isPending || saved}
                  onPress={() => save.mutate()}
                >
                  {saved ? <BookmarkCheck size={14} color="#FBF7EE" /> : <Bookmark size={14} color="#FBF7EE" />}
                  <Text style={styles.sealBtnText}>{saved ? "Đã lưu" : "Lưu hồ sơ"}</Text>
                </Pressable>
              </View>

              {TAB_KEYS.counsel.map((key) => {
                const value = planValue(key);
                return (
                  <View key={key} style={styles.planCard}>
                    <View style={styles.planCardHead}>
                      <Seal mark={SEAL[key] ?? "ẤN"} />
                      <Text style={styles.planCardTitle}>{fieldLabel(key)}</Text>
                    </View>
                    <Text style={[styles.planCardBody, !value && styles.empty]}>{value || t.emptyYet}</Text>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {mode === "prep" ? (
          <View style={styles.card}>
            <View style={styles.prepHero}>
              <AdvisorAvatar advisor={advisor} size="lg" round />
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Chuẩn bị buổi gặp</Text>
                <Text style={styles.muted}>Theo ống kính {advisor.name}</Text>
              </View>
            </View>
            <Field label="Tiêu đề" value={prepTitle} onChange={setPrepTitle} placeholder="Gặp đối tác…" />
            <Field label="Thời gian" value={prepWhen} onChange={setPrepWhen} placeholder="Thứ 5, 14:00" />
            <Field label="Địa điểm" value={prepPlace} onChange={setPrepPlace} placeholder="Văn phòng / Zoom" />
            <Pressable
              style={[styles.sealBtnWide, prep.isPending && styles.disabled]}
              disabled={busy}
              onPress={() => prep.mutate()}
            >
              {prep.isPending ? <ActivityIndicator color="#FBF7EE" /> : <Sparkles size={14} color="#FBF7EE" />}
              <Text style={styles.sealBtnText}>Soạn brief</Text>
            </Pressable>
            {prepBrief ? <Text style={styles.brief}>{prepBrief}</Text> : null}
          </View>
        ) : null}

        {mode === "after" ? (
          <View style={styles.card}>
            <View style={styles.prepHero}>
              <AdvisorAvatar advisor={advisor} size="lg" round />
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Sau buổi gặp</Text>
                <Text style={styles.muted}>Cập nhật THẾ / NÊN / TRÁNH / HỎI</Text>
              </View>
            </View>
            <TextInput
              value={afterNote}
              onChangeText={setAfterNote}
              placeholder="Họ nói gì · phản ứng · bước tiếp…"
              placeholderTextColor="#6B5842"
              multiline
              style={styles.area}
            />
            <Pressable
              style={[styles.sealBtnWide, after.isPending && styles.disabled]}
              disabled={busy}
              onPress={() => after.mutate()}
            >
              {after.isPending ? <ActivityIndicator color="#FBF7EE" /> : <CalendarCheck size={14} color="#FBF7EE" />}
              <Text style={styles.sealBtnText}>Cập nhật hồ sơ</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <AdvisorPickerSheet
        open={pickOpen}
        selected={mode === "council" ? councilIds : advisorId}
        onSelect={onPick}
        onClose={() => setPickOpen(false)}
        title={mode === "council" ? "Chọn hội đồng" : "Chọn quân sư"}
        hint={mode === "council" ? "Chạm để bật/tắt — cần ≥ 2 người." : undefined}
      />

      <Modal visible={historyOpen} animationType="slide" transparent onRequestClose={() => setHistoryOpen(false)}>
        <View style={styles.histBackdrop}>
          <View style={styles.histSheet}>
            <Text style={styles.histTitle}>Lịch sử bản kế</Text>
            <Text style={styles.histSub}>Các lần đã lưu Quân sư trên hồ sơ này.</Text>
            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
              {history.length === 0 ? (
                <Text style={styles.histEmpty}>Chưa có bản kế đã lưu.</Text>
              ) : (
                history.map((entry) => (
                  <Pressable key={entry.id} style={styles.histCard} onPress={() => openHistoryEntry(entry)}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={styles.histName}>{entry.advisor}</Text>
                      <Text style={styles.histWhen}>
                        {new Date(entry.at).toLocaleString("vi-VN")} · {entry.mode === "council" ? "Hội" : "Đơn"}
                      </Text>
                      {entry.move ? (
                        <Text style={styles.histPreview} numberOfLines={2}>
                          {entry.move}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      hitSlop={8}
                      onPress={() => removeHistory.mutate(entry.id)}
                      disabled={removeHistory.isPending}
                    >
                      <Trash2 size={16} color="#9E2A2B" />
                    </Pressable>
                  </Pressable>
                ))
              )}
            </ScrollView>
            <Pressable style={styles.histClose} onPress={() => setHistoryOpen(false)}>
              <Text style={styles.histCloseText}>Đóng</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Seal({ mark, big }: { mark: string; big?: boolean }) {
  return (
    <View style={[styles.seal, big && styles.sealBig]}>
      <Text style={[styles.sealText, big && styles.sealTextBig]}>{mark}</Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#6B5842"
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F6EFE2" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(200,169,110,0.7)",
    backgroundColor: "rgba(243,231,209,0.85)",
  },
  headerSub: { flex: 1, fontSize: 13, color: "#6B5842" },
  modeRow: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(200,169,110,0.7)",
    backgroundColor: "rgba(239,224,200,0.5)",
  },
  modeTab: {
    flex: 1,
    minHeight: 48,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#D8C39A",
    backgroundColor: "#F3E7D1",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 2,
  },
  modeTabOn: { borderColor: "#9E2A2B", backgroundColor: "#9E2A2B" },
  modeText: { fontSize: 10, fontWeight: "700", color: "#5C3D1A" },
  modeTextOn: { color: "#FBF7EE" },
  error: { backgroundColor: "#F9E6E2", color: "#9E2A2B", paddingHorizontal: 14, paddingVertical: 8, fontSize: 13 },
  body: { padding: 12, gap: 12, paddingBottom: 40 },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.8)",
    backgroundColor: "#FBF7EE",
  },
  stripAvatars: { flexDirection: "row", alignItems: "center" },
  stripName: { fontSize: 14, fontWeight: "700", color: "#231B12" },
  stripExtra: { fontSize: 11, color: "#6B5842", marginTop: 2 },
  changeBtn: { paddingHorizontal: 12, height: 44, justifyContent: "center" },
  changeText: { fontSize: 14, fontWeight: "800", color: "#9E2A2B" },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.8)",
    backgroundColor: "#FBF7EE",
    padding: 12,
    gap: 10,
    shadowColor: "rgba(90,50,20,0.4)",
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  stepsHead: { gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: "800", color: "#231B12" },
  muted: { fontSize: 12, color: "#6B5842" },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: "#EFE0C8",
    overflow: "hidden",
  },
  progressFill: { height: "100%", backgroundColor: "#9E2A2B" },
  needBox: {
    backgroundColor: "#F3E7D1",
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: "#6B5842",
    lineHeight: 18,
  },
  step: {
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.7)",
    backgroundColor: "#FBF7EE",
    overflow: "hidden",
  },
  stepOpen: { borderColor: "rgba(158,42,43,0.5)", backgroundColor: "rgba(249,230,226,0.4)" },
  stepHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 10 },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#C8A96E",
    backgroundColor: "#9E2A2B",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { color: "#FBF7EE", fontSize: 11, fontWeight: "800" },
  stepQ: { flex: 1, fontSize: 13, fontWeight: "700", color: "#231B12", lineHeight: 18 },
  stepBody: { paddingHorizontal: 12, paddingBottom: 12, gap: 6 },
  insightRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  insightLabel: { fontSize: 12, fontWeight: "800", color: "#231B12" },
  insightText: { fontSize: 13, lineHeight: 19, color: "#3A2A18" },
  scrollFrame: {
    borderTopWidth: 7,
    borderBottomWidth: 7,
    borderColor: "#8A6A32",
    backgroundColor: "#F3E7D1",
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
    position: "relative",
  },
  scrollLine: {
    position: "absolute",
    left: 12,
    right: 12,
    top: 4,
    height: 1,
    backgroundColor: "rgba(200,169,110,0.8)",
  },
  planHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  planActions: { flexDirection: "row", gap: 8 },
  planCard: {
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.8)",
    backgroundColor: "#FBF7EE",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  planCardHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  planCardTitle: { fontSize: 13, fontWeight: "800", color: "#231B12" },
  planCardBody: { fontSize: 14, lineHeight: 20, color: "#3A2A18" },
  empty: { fontStyle: "italic", color: "#a89378" },
  seal: {
    width: 32,
    height: 32,
    borderWidth: 2,
    borderColor: "#9E2A2B",
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-8deg" }],
  },
  sealBig: { width: 44, height: 44 },
  sealText: { fontSize: 10, fontWeight: "800", color: "#9E2A2B" },
  sealTextBig: { fontSize: 13 },
  iconBtn: {
    minWidth: 44,
    height: 44,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    flexDirection: "row",
    gap: 4,
  },
  histCount: {
    fontSize: 10,
    fontWeight: "800",
    color: "#9E2A2B",
    backgroundColor: "rgba(158,42,43,0.12)",
    paddingHorizontal: 5,
    borderRadius: 999,
    overflow: "hidden",
  },
  histBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(35,27,18,0.45)" },
  histSheet: {
    backgroundColor: "#F6EFE2",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    gap: 8,
  },
  histTitle: { fontSize: 17, fontWeight: "800", color: "#231B12" },
  histSub: { fontSize: 12, color: "#6B5842", marginBottom: 4 },
  histEmpty: { fontSize: 14, color: "#6B5842", fontStyle: "italic", paddingVertical: 16 },
  histCard: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.8)",
    backgroundColor: "#FBF7EE",
  },
  histName: { fontSize: 14, fontWeight: "800", color: "#231B12" },
  histWhen: { fontSize: 11, color: "#6B5842" },
  histPreview: { fontSize: 13, color: "#3A2A18", lineHeight: 18 },
  histClose: { alignItems: "center", paddingVertical: 10 },
  histCloseText: { fontWeight: "700", color: "#6B5842" },
  sealBtn: {
    backgroundColor: "#9E2A2B",
    shadowColor: "#6B1516",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  bronzeBtn: {
    borderWidth: 1,
    borderColor: "#C8A96E",
    backgroundColor: "#FBF7EE",
  },
  sealBtnWide: {
    flex: 1,
    minHeight: 44,
    borderRadius: 4,
    backgroundColor: "#9E2A2B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  sealBtnText: { color: "#FBF7EE", fontWeight: "800", fontSize: 13 },
  bronzeBtnWide: {
    flex: 1,
    minHeight: 44,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#C8A96E",
    backgroundColor: "#FBF7EE",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  bronzeBtnText: { color: "#5C3D1A", fontWeight: "800", fontSize: 13 },
  disabled: { opacity: 0.5 },
  prepHero: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  fieldLabel: { fontSize: 12, fontWeight: "800", color: "#6B5842" },
  input: {
    height: 44,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.8)",
    backgroundColor: "#FBF7EE",
    paddingHorizontal: 12,
    fontSize: 15,
    color: "#231B12",
  },
  area: {
    minHeight: 120,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.8)",
    backgroundColor: "#fff",
    padding: 12,
    fontSize: 15,
    color: "#231B12",
    textAlignVertical: "top",
  },
  brief: {
    fontSize: 14,
    lineHeight: 21,
    color: "#3A2A18",
    backgroundColor: "#F3E7D1",
    borderRadius: 4,
    padding: 12,
  },
});
