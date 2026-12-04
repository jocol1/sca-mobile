import { Check, ChevronDown, FileText, Gem, Minus, Sparkles, ThumbsDown, ThumbsUp, X, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useContainerWidth } from "@/hooks/sca/useContainerWidth";
import { SCA_VALUE_MAX } from "@/lib/sca/constants";
import { editCardFields, editFieldAt } from "@/lib/sca/core/inlineEdit";
import { dossierHeadline, dossierMeta } from "@/lib/sca/core/person";
import { splitNoteLines } from "@/lib/sca/core/portrait";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaAiAnalysis, ScaDossier, ScaFieldKey, ScaSavedField } from "@/lib/sca/types";
import { IconAction } from "./IconAction";
import { InlineIdentityCard } from "./inline/InlineIdentityCard";
import { PersonAvatar } from "./PersonAvatar";
import { PortraitStrip } from "./PortraitStrip";
import { ScaTextInput } from "./ScaTextInput";

type ProfileTabProps = {
  dossier: ScaDossier;
  analysis: ScaAiAnalysis | null;
  saving: boolean;
  onSaveFields: (fields: ScaSavedField[]) => Promise<boolean>;
  onAnalyze: () => void;
};

const valueOf = (fields: ScaSavedField[], key: ScaFieldKey) => fields.find((field) => field.key === key)?.value ?? "";

export function ProfileTab({ dossier, analysis, saving, onSaveFields, onAnalyze }: ProfileTabProps) {
  const { t } = useTranslation();
  const [sourceOpen, setSourceOpen] = useState(false);
  const fields = dossier.fields;
  const meta = dossierMeta(dossier);
  const headline = dossierHeadline(dossier);
  const hintText = [
    headline,
    meta.title,
    meta.company,
    meta.sector,
    valueOf(fields, "capability"),
    valueOf(fields, "position"),
    valueOf(fields, "experience"),
    valueOf(fields, "achievement"),
    dossier.sourceText,
    analysis?.counsel.summary ?? "",
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 800);

  function saveKey(key: ScaFieldKey, next: string) {
    const index = fields.findIndex((field) => field.key === key);
    return onSaveFields(editFieldAt(fields, { key, index: index >= 0 ? index : null }, next));
  }

  return (
    <View style={styles.stack}>
      <View style={styles.card}>
        <View style={styles.hero}>
          <PersonAvatar dossier={dossier} name={headline} size={56} textSize={16} tone={{ bg: tw.blue700, fg: tw.white }} />
          <Text accessibilityRole="header" style={styles.name}>
            {headline}
          </Text>
        </View>
        <PortraitStrip value={valueOf(fields, "portrait")} hintText={hintText} onSave={(next) => void saveKey("portrait", next)} />
      </View>

      <InlineIdentityCard dossier={dossier} saving={saving} onSave={(values) => onSaveFields(editCardFields(fields, values))} />

      <StrengthCard
        strength={valueOf(fields, "strength")}
        risk={valueOf(fields, "risk")}
        aiStrengths={analysis?.strengthLimits.strengths ?? []}
        aiLimits={[...(analysis?.strengthLimits.limits ?? []), ...(analysis?.strengthLimits.risks ?? [])]}
        saving={saving}
        onAnalyze={onAnalyze}
        onSave={saveKey}
      />

      <NotesCard summary={analysis?.counsel.summary ?? ""} note={valueOf(fields, "personal_note")} saving={saving} onSave={(next) => saveKey("personal_note", next)} />

      {dossier.sourceText.trim() ? (
        <View style={styles.card}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: sourceOpen }} onPress={() => setSourceOpen((next) => !next)} style={styles.summaryRow}>
            <Text style={styles.sourceTitle}>{t("sca", "sourceNoteTitle")}</Text>
            <ChevronDown size={16} color={tw.slate400} style={sourceOpen ? styles.flipped : undefined} />
          </Pressable>
          {sourceOpen ? (
            <Text selectable style={styles.body}>
              {dossier.sourceText}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function StrengthCard({
  strength,
  risk,
  aiStrengths,
  aiLimits,
  saving,
  onAnalyze,
  onSave,
}: {
  strength: string;
  risk: string;
  aiStrengths: string[];
  aiLimits: string[];
  saving: boolean;
  onAnalyze: () => void;
  onSave: (key: "strength" | "risk", next: string) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [onLayout, width] = useContainerWidth();
  const [editing, setEditing] = useState<"strength" | "risk" | null>(null);
  const [draft, setDraft] = useState("");
  const strong = uniqueLines(splitNoteLines(strength));
  const weak = uniqueLines(splitNoteLines(risk));
  const aiStrong = uniqueLines(aiStrengths).filter((item) => !strong.some((row) => row.toLowerCase() === item.toLowerCase()));
  const aiWeak = uniqueLines(aiLimits).filter((item) => !weak.some((row) => row.toLowerCase() === item.toLowerCase()));

  const column = (key: "strength" | "risk", Icon: LucideIcon, title: string, items: string[], aiItems: string[]) => {
    const good = key === "strength";
    const ink = good ? "#065f46" : "#9f1239";
    return (
      <View style={[styles.column, good ? styles.columnGood : styles.columnWeak, width >= 560 && styles.half]}>
        <View style={styles.columnHead}>
          <View style={styles.titleRow}>
            <Icon size={16} color={ink} />
            <Text style={[styles.columnTitle, { color: ink }]}>{title}</Text>
          </View>
          {editing === key ? (
            <View style={styles.row}>
              <IconAction Icon={X} label={t("sca", "inlineCancel")} onPress={() => setEditing(null)} />
              <IconAction
                Icon={Check}
                label={t("sca", "inlineSave")}
                color={tw.blue700}
                busy={saving}
                onPress={() => void onSave(key, draft).then((ok) => ok && setEditing(null))}
              />
            </View>
          ) : null}
        </View>
        {editing === key ? (
          <ScaTextInput autoFocus accessibilityLabel={title} value={draft} onChangeText={setDraft} minRows={3} maxLength={SCA_VALUE_MAX} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={title}
            onPress={() => {
              setDraft(good ? strength : risk);
              setEditing(key);
            }}
            style={styles.tapArea}
          >
            {items.length ? <Lines good={good} items={items} /> : <Text style={styles.empty}>{t("sca", "emptyYet")}</Text>}
          </Pressable>
        )}
        {aiItems.length ? <Lines good={good} items={aiItems} ai /> : null}
      </View>
    );
  };

  return (
    <View style={styles.card}>
      <View style={styles.columnHead}>
        <View style={styles.titleRow}>
          <Gem size={16} color={tw.slate400} />
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t("sca", "profileStrengths")}
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onAnalyze} hitSlop={8} style={({ pressed }) => [styles.analyze, pressed && styles.pressed]}>
          <Sparkles size={14} color="#5b21b6" />
          <Text style={styles.analyzeText}>{t("sca", "aiAnalyze")}</Text>
        </Pressable>
      </View>
      <View onLayout={onLayout} style={styles.columns}>
        {column("strength", ThumbsUp, t("sca", "field_strength"), strong, aiStrong)}
        {column("risk", ThumbsDown, t("sca", "profileLimits"), weak, aiWeak)}
      </View>
    </View>
  );
}

function NotesCard({ summary, note, saving, onSave }: { summary: string; note: string; saving: boolean; onSave: (next: string) => Promise<boolean> }) {
  const { t } = useTranslation();
  const [onLayout, width] = useContainerWidth();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note);
  const summaryLines = splitNoteLines(summary);
  const noteLines = splitNoteLines(note);
  const half = width >= 560 && styles.half;

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Sparkles size={16} color={tw.violet600} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t("sca", "profileNotes")}
        </Text>
      </View>
      <View onLayout={onLayout} style={styles.columns}>
        <View style={[styles.column, styles.summary, half]}>
          <View style={styles.titleRow}>
            <View style={styles.aiBadge}>
              <Text style={styles.aiBadgeText}>AI</Text>
            </View>
            <Text style={[styles.columnTitle, { color: "#312e81" }]}>{t("sca", "profileAiSummary")}</Text>
          </View>
          {summaryLines.length ? (
            summaryLines.map((line, index) => (
              <Text key={`${index}-${line}`} style={styles.body}>
                • {line}
              </Text>
            ))
          ) : (
            <Text style={styles.empty}>{t("sca", "aiEmpty")}</Text>
          )}
        </View>
        <View style={[styles.column, styles.note, half]}>
          <View style={styles.columnHead}>
            <View style={styles.titleRow}>
              <FileText size={16} color="#78350f" />
              <Text style={[styles.columnTitle, { color: "#78350f" }]}>{t("sca", "field_personal_note")}</Text>
            </View>
            {editing ? (
              <View style={styles.row}>
                <IconAction Icon={X} label={t("sca", "inlineCancel")} onPress={() => setEditing(false)} />
                <IconAction
                  Icon={Check}
                  label={t("sca", "inlineSave")}
                  color={tw.blue700}
                  busy={saving}
                  // The editor stays open when saving fails, so what was typed is not lost.
                  onPress={() => void onSave(draft).then((ok) => ok && setEditing(false))}
                />
              </View>
            ) : null}
          </View>
          {editing ? (
            <ScaTextInput autoFocus accessibilityLabel={t("sca", "field_personal_note")} value={draft} onChangeText={setDraft} minRows={3} maxLength={SCA_VALUE_MAX} />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("sca", "field_personal_note")}
              onPress={() => {
                setDraft(note);
                setEditing(true);
              }}
              style={styles.tapArea}
            >
              {noteLines.length ? (
                noteLines.map((line, index) => (
                  <Text key={`${index}-${line}`} style={styles.body}>
                    {line}
                  </Text>
                ))
              ) : (
                <Text style={styles.empty}>{t("sca", "emptyYet")}</Text>
              )}
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

function Lines({ good, items, ai }: { good: boolean; items: string[]; ai?: boolean }) {
  return (
    <View style={styles.lines}>
      {items.map((item) => (
        <View key={item} style={styles.line}>
          <View style={[styles.mark, good ? styles.markGood : styles.markWeak]}>
            {good ? <Check size={12} color={tw.white} strokeWidth={3} /> : <Minus size={12} color={tw.rose600} strokeWidth={3} />}
          </View>
          <Text style={styles.lineText}>{item}</Text>
          {ai ? <Text style={styles.aiTag}>AI</Text> : null}
        </View>
      ))}
    </View>
  );
}

function uniqueLines(lines: string[]): string[] {
  const seen = new Set<string>();
  return lines.filter((text) => {
    if (!text.trim() || seen.has(text.toLowerCase())) return false;
    seen.add(text.toLowerCase());
    return true;
  });
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  card: { gap: 8, borderWidth: 1, borderColor: tw.slate200, borderRadius: radius.x2, backgroundColor: tw.white, paddingHorizontal: 12, paddingVertical: 10 },
  hero: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { flex: 1, minWidth: 0, fontFamily: font.bold, fontSize: 17, lineHeight: 24, color: tw.slate900 },
  row: { flexDirection: "row" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  sectionTitle: { fontFamily: font.bold, fontSize: 14, color: tw.slate900 },
  columns: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  column: { width: "100%", gap: 6, borderWidth: 1, borderRadius: radius.xl, padding: 10 },
  half: { width: "auto", flexGrow: 1, flexBasis: "45%" },
  columnGood: { borderColor: "#d1fae5", backgroundColor: tw.emerald50 },
  columnWeak: { borderColor: "#ffe4e6", backgroundColor: tw.rose50 },
  columnHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  columnTitle: { fontFamily: font.bold, fontSize: 14 },
  tapArea: { minHeight: 32, justifyContent: "center", gap: 4 },
  empty: { fontFamily: font.regular, fontStyle: "italic", fontSize: 14, color: tw.slate400 },
  analyze: { minHeight: 32, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.full, backgroundColor: "#ede9fe", paddingHorizontal: 10 },
  analyzeText: { fontFamily: font.semibold, fontSize: 12, color: "#5b21b6" },
  pressed: { opacity: 0.7 },
  lines: { gap: 6 },
  line: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  mark: { marginTop: 1, height: 20, width: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  markGood: { backgroundColor: "#10b981" },
  markWeak: { borderWidth: 2, borderColor: "#fb7185" },
  lineText: { flex: 1, minWidth: 0, fontFamily: font.body, fontSize: 14, lineHeight: 22, color: tw.slate800 },
  aiTag: { overflow: "hidden", borderRadius: radius.full, backgroundColor: tw.white, paddingHorizontal: 6, fontFamily: font.semibold, fontSize: 10, color: "#4338ca" },
  summary: { borderColor: "#e0e7ff", backgroundColor: "#eef2ff" },
  note: { borderColor: "#fde68a", backgroundColor: tw.amber50 },
  aiBadge: { height: 24, width: 24, borderRadius: radius.sm, backgroundColor: "#4f46e5", alignItems: "center", justifyContent: "center" },
  aiBadgeText: { fontFamily: font.bold, fontSize: 10, color: tw.white },
  body: { fontFamily: font.body, fontSize: 14, lineHeight: 22, color: tw.slate700 },
  summaryRow: { minHeight: 32, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  sourceTitle: { fontFamily: font.bold, fontSize: 13, color: tw.slate900 },
  flipped: { transform: [{ rotate: "180deg" }] },
});
