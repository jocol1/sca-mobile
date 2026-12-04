import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contact, Gem, StickyNote, ThumbsDown, ThumbsUp } from "lucide-react-native";
import { ContactActions } from "../ContactActions";
import { PortraitStrip } from "../PortraitStrip";
import { saveDossier, writeFields } from "../../lib/api";
import { FACT_ICONS } from "../../lib/chrome";
import { useScaLayout } from "../../lib/layout";
import { dossierHeadline, initialsOf } from "../../lib/sca/core/person";
import { asCoreDossier } from "../../lib/types";
import { fieldLabel, t } from "../../lib/strings";
import { fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier, ScaKind } from "../../lib/types";

const SHORT = ["alias", "full_name", "phone", "email", "birth_date", "company", "title", "introducer", "sector", "hometown", "position"] as const;
const WIDE = ["experience", "capability", "achievement"] as const;
const EDITABLE = new Set(["alias", "full_name", "phone", "email", "company", "title", "personal_note", "strength", "risk"]);

export function ProfilePane({ dossier }: { dossier: ScaDossier }) {
  const { tablet } = useScaLayout();
  const client = useQueryClient();
  const [sourceOpen, setSourceOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const headline = dossierHeadline(asCoreDossier(dossier));
  const strength = fieldValue(dossier, "strength");
  const risk = fieldValue(dossier, "risk");
  const note = fieldValue(dossier, "personal_note");
  const portrait = fieldValue(dossier, "portrait");

  const saveField = useMutation({
    mutationFn: async ({ key, value, kind = "fact" }: { key: string; value: string; kind?: ScaKind }) => {
      const merged = writeFields(dossier.fields, [
        { key, value: value.trim(), kind, excerpt: "profile_edit" },
      ]);
      return saveDossier({
        id: dossier.id,
        sourceText: dossier.sourceText,
        fields: merged,
        stage: dossier.stage ?? "smart",
      });
    },
    onSuccess: () => {
      setEditing(null);
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
    },
    onError: (err) => Alert.alert(t.loadError, err instanceof Error ? err.message : t.loadError),
  });

  function startEdit(key: string, current: string) {
    if (!EDITABLE.has(key)) return;
    setEditing(key);
    setDraft(current);
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.body, tablet && styles.bodyWide]}
      style={{ backgroundColor: tablet ? color.pane : color.white }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.hero, tablet && styles.card]}>
        <View style={styles.avatar}>
          <Text style={styles.initials}>{initialsOf(headline)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroName}>{headline}</Text>
          <PortraitStrip
            value={portrait}
            saving={saveField.isPending}
            onSave={(next) => saveField.mutate({ key: "portrait", value: next, kind: "observation" })}
          />
        </View>
      </View>
      <ContactActions dossier={dossier} />

      <View style={tablet ? styles.card : styles.block}>
        <View style={styles.headRow}>
          <Contact size={16} color={color.faint} />
          <Text style={styles.blockTitle}>{t.profileInfo}</Text>
        </View>
        <View style={tablet ? styles.factGrid : undefined}>
          {[...SHORT, ...WIDE].map((key) => {
            const Icon = FACT_ICONS[key];
            const value = fieldValue(dossier, key);
            const wide = WIDE.includes(key as (typeof WIDE)[number]);
            const isEdit = editing === key;
            return (
              <Pressable
                key={key}
                onPress={() => startEdit(key, value)}
                style={[styles.fact, tablet && styles.factWide, wide && tablet ? styles.factSpan : null]}
              >
                {Icon ? <Icon size={16} color={color.faint} /> : null}
                <View style={{ flex: 1 }}>
                  <Text style={styles.factLabel}>{fieldLabel(key)}</Text>
                  {isEdit ? (
                    <View style={styles.editRow}>
                      <TextInput
                        value={draft}
                        onChangeText={setDraft}
                        style={styles.editInput}
                        autoFocus
                        onSubmitEditing={() => saveField.mutate({ key, value: draft })}
                      />
                      <Pressable
                        style={styles.editSave}
                        onPress={() => saveField.mutate({ key, value: draft })}
                        disabled={saveField.isPending}
                      >
                        {saveField.isPending ? (
                          <ActivityIndicator color={color.white} size="small" />
                        ) : (
                          <Text style={styles.editSaveText}>OK</Text>
                        )}
                      </Pressable>
                    </View>
                  ) : (
                    <Text style={[styles.factValue, !value && styles.empty]}>{value || t.emptyYet}</Text>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={tablet ? styles.card : styles.block}>
        <View style={styles.headRow}>
          <Gem size={16} color={color.faint} />
          <Text style={styles.blockTitle}>{t.profileStrengths}</Text>
        </View>
        <View style={[styles.split, tablet && styles.splitWide]}>
          <EditableCol
            tone="up"
            title={t.field_strength}
            text={strength}
            Icon={ThumbsUp}
            editing={editing === "strength"}
            draft={draft}
            onStart={() => startEdit("strength", strength)}
            onChange={setDraft}
            onSave={() => saveField.mutate({ key: "strength", value: draft, kind: "observation" })}
            busy={saveField.isPending}
          />
          <EditableCol
            tone="down"
            title={t.profileLimits}
            text={risk}
            Icon={ThumbsDown}
            editing={editing === "risk"}
            draft={draft}
            onStart={() => startEdit("risk", risk)}
            onChange={setDraft}
            onSave={() => saveField.mutate({ key: "risk", value: draft, kind: "observation" })}
            busy={saveField.isPending}
          />
        </View>
      </View>

      <View style={tablet ? styles.card : styles.block}>
        <View style={styles.headRow}>
          <StickyNote size={16} color={color.faint} />
          <Text style={styles.blockTitle}>{t.field_personal_note}</Text>
        </View>
        {editing === "personal_note" ? (
          <View style={{ gap: 8 }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              style={[styles.editInput, { minHeight: 88 }]}
              autoFocus
            />
            <Pressable
              style={styles.editSaveWide}
              onPress={() => saveField.mutate({ key: "personal_note", value: draft, kind: "observation" })}
            >
              <Text style={styles.editSaveText}>Lưu ghi chú</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => startEdit("personal_note", note)}>
            <Text style={[styles.source, !note && styles.empty]}>{note || t.emptyYet}</Text>
          </Pressable>
        )}
      </View>

      {dossier.sourceText.trim() ? (
        <Pressable onPress={() => setSourceOpen((open) => !open)} style={tablet ? styles.card : styles.block}>
          <Text style={styles.blockTitle}>{t.sourceNoteTitle}</Text>
          {sourceOpen ? <Text style={styles.source}>{dossier.sourceText}</Text> : null}
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

function EditableCol({
  tone,
  title,
  text,
  Icon,
  editing,
  draft,
  onStart,
  onChange,
  onSave,
  busy,
}: {
  tone: "up" | "down";
  title: string;
  text: string;
  Icon: typeof ThumbsUp;
  editing: boolean;
  draft: string;
  onStart: () => void;
  onChange: (v: string) => void;
  onSave: () => void;
  busy: boolean;
}) {
  const on = tone === "up";
  return (
    <Pressable
      onPress={onStart}
      style={[styles.col, { backgroundColor: on ? color.emerald50 : color.rose50, flex: 1 }]}
    >
      <View style={styles.headRow}>
        <Icon size={14} color={on ? color.emerald : color.rose} />
        <Text style={[styles.colTitle, { color: on ? color.emerald : color.rose }]}>{title}</Text>
      </View>
      {editing ? (
        <View style={{ gap: 8 }}>
          <TextInput value={draft} onChangeText={onChange} multiline style={styles.editInput} autoFocus />
          <Pressable style={styles.editSaveWide} onPress={onSave} disabled={busy}>
            <Text style={styles.editSaveText}>Lưu</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.colBody}>{text || t.emptyYet}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { paddingBottom: 48, backgroundColor: color.white },
  bodyWide: { padding: 16, gap: 14, backgroundColor: color.pane },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.8)",
    backgroundColor: color.white,
    padding: 18,
    shadowColor: "#0f172a",
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(226,232,240,0.8)",
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { color: color.white, fontSize: 18, fontWeight: "800" },
  heroName: { fontSize: 20, fontWeight: "800", color: color.text, lineHeight: 26 },
  block: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  headRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  blockTitle: { fontSize: 15, fontWeight: "800", color: color.text },
  factGrid: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 },
  fact: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    minHeight: 56,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  factWide: { width: "48%", borderBottomWidth: 0, paddingVertical: 12 },
  factSpan: { width: "100%" },
  factLabel: { fontSize: 13, fontWeight: "600", color: color.muted, marginBottom: 4 },
  factValue: { fontSize: 16, fontWeight: "600", color: color.slate700, lineHeight: 22 },
  empty: { fontStyle: "italic", fontWeight: "400", color: color.faint, marginTop: 2 },
  split: { gap: 10 },
  splitWide: { flexDirection: "row" },
  col: { borderRadius: 14, padding: 14, gap: 8 },
  colTitle: { fontSize: 14, fontWeight: "800" },
  colBody: { fontSize: 15, lineHeight: 22, color: color.slate700 },
  source: { fontSize: 15, lineHeight: 24, color: color.slate700, marginTop: 4 },
  editRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  editInput: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.slate200,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 15,
    color: color.text,
    backgroundColor: color.white,
  },
  editSave: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
  },
  editSaveWide: {
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: color.leaf,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  editSaveText: { color: color.white, fontWeight: "800", fontSize: 13 },
});
