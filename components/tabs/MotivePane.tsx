import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Check, ChevronLeft, Ellipsis } from "lucide-react-native";
import { saveDossier } from "../../lib/api";
import { mergeDraftIntoFields } from "../../lib/mergeFields";
import {
  MOTIVE_LEVELS,
  MOTIVE_SHOWN,
  formatMotiveFields,
  parseMotiveFields,
  storedMotiveLabel,
  type MotiveLevelId,
  type MotiveTagId,
} from "../../lib/motiveNeeds";
import { fieldLabel, t } from "../../lib/strings";
import { fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import { SCA_VALUE_MAX, type ScaDossier, type ScaKind } from "../../lib/types";
import { FieldBlock, TabTitle } from "./FieldBlock";

const LEVEL_LOOK: Record<MotiveLevelId, { from: string; to: string; check: string }> = {
  transcend: { from: "#7C6BF6", to: "#9B6CFF", check: "#7C5CE0" },
  actualize: { from: "#3B82F6", to: "#5B9DEF", check: "#3B82F6" },
  esteem: { from: "#14B8A6", to: "#2DD4BF", check: "#0D9488" },
  belong: { from: "#4ADE80", to: "#86EFAC", check: "#22C55E" },
  safety: { from: "#F5C14D", to: "#FBBF24", check: "#D97706" },
  material: { from: "#F07167", to: "#FB7185", check: "#EF4444" },
};

const NARROW_WIDTH: Record<MotiveLevelId, `${number}%`> = {
  transcend: "80%",
  actualize: "84%",
  esteem: "88%",
  belong: "92%",
  safety: "96%",
  material: "100%",
};

const EXTRA_KEYS = ["driver", "priority"] as const;

export function MotivePane({ dossier }: { dossier: ScaDossier }) {
  const client = useQueryClient();
  const motive = fieldValue(dossier, "motive");
  const benefit = fieldValue(dossier, "benefit");
  const remoteKey = `${motive}\u0000${benefit}`;
  const remote = parseMotiveFields(motive, benefit);
  const [syncKey, setSyncKey] = useState(remoteKey);
  const [tags, setTags] = useState<MotiveTagId[]>(remote.tags);
  const [note, setNote] = useState(remote.note);
  const [openLevel, setOpenLevel] = useState<MotiveLevelId | null>(null);
  const [editingExtra, setEditingExtra] = useState<string | null>(null);
  const [extraDraft, setExtraDraft] = useState("");

  if (remoteKey !== syncKey) {
    setSyncKey(remoteKey);
    setTags(remote.tags);
    setNote(remote.note);
  }

  const savePyramid = useMutation({
    mutationFn: async (next: { tags: MotiveTagId[]; note: string }) => {
      const formatted = formatMotiveFields(next.tags, next.note);
      const without = dossier.fields.filter((f) => f.key !== "motive" && f.key !== "benefit");
      const fields = [...without];
      if (formatted.motive.trim()) {
        fields.push({ key: "motive", value: formatted.motive, kind: "hypothesis", excerpt: "motive_pyramid" });
      }
      if (formatted.benefit.trim()) {
        fields.push({ key: "benefit", value: formatted.benefit, kind: "hypothesis", excerpt: "motive_pyramid" });
      }
      return saveDossier({
        id: dossier.id,
        sourceText: dossier.sourceText,
        fields,
        stage: dossier.stage ?? "smart",
      });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
    },
    onError: (err) => Alert.alert(t.loadError, err instanceof Error ? err.message : t.loadError),
  });

  const saveExtra = useMutation({
    mutationFn: async ({ key, value, kind = "hypothesis" }: { key: string; value: string; kind?: ScaKind }) => {
      const merged = mergeDraftIntoFields(dossier.fields, [
        { key, value: value.trim(), kind, excerpt: "motive_edit" },
      ]);
      return saveDossier({
        id: dossier.id,
        sourceText: dossier.sourceText,
        fields: merged,
        stage: dossier.stage ?? "smart",
      });
    },
    onSuccess: () => {
      setEditingExtra(null);
      void client.invalidateQueries({ queryKey: ["sca-people"] });
      void client.invalidateQueries({ queryKey: ["sca-people-all"] });
    },
    onError: (err) => Alert.alert(t.loadError, err instanceof Error ? err.message : t.loadError),
  });

  function emit(nextTags: MotiveTagId[], nextNote: string) {
    setTags(nextTags);
    setNote(nextNote);
    savePyramid.mutate({ tags: nextTags, note: nextNote });
  }

  function toggle(id: MotiveTagId) {
    if (savePyramid.isPending) return;
    emit(tags.includes(id) ? tags.filter((tag) => tag !== id) : [...tags, id], note);
  }

  function levelTags(level: (typeof MOTIVE_LEVELS)[number]) {
    const expanded = openLevel === level.id;
    const ticked = level.tags.filter((id) => tags.includes(id));
    const room = Math.max(MOTIVE_SHOWN - ticked.length, 0);
    const folded = new Set([...ticked, ...level.tags.filter((id) => !tags.includes(id)).slice(0, room)]);
    const shown = expanded ? level.tags : level.tags.filter((id) => folded.has(id));
    const hidden = level.tags.filter((id) => !folded.has(id));
    const hiddenOn = hidden.filter((id) => tags.includes(id)).length;
    const look = LEVEL_LOOK[level.id];

    return (
      <View style={[styles.tagRow, expanded && styles.tagRowOpen]}>
        {shown.map((id) => {
          const on = tags.includes(id);
          return (
            <Pressable
              key={id}
              disabled={savePyramid.isPending}
              onPress={() => toggle(id)}
              style={[
                styles.tag,
                on && { backgroundColor: look.check, borderColor: look.check },
              ]}
            >
              <View style={[styles.check, on && styles.checkOn]}>
                {on ? <Check size={10} color={look.check} strokeWidth={3} /> : null}
              </View>
              <Text style={[styles.tagText, on && styles.tagTextOn]} numberOfLines={2}>
                {storedMotiveLabel(id)}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => setOpenLevel(expanded ? null : level.id)}
          style={[styles.moreBtn, hiddenOn > 0 && !expanded && styles.moreBtnHit]}
          accessibilityLabel={expanded ? t.motiveLess : t.motiveMore}
        >
          {expanded ? <ChevronLeft size={16} color={color.slate600} /> : <Ellipsis size={16} color={color.slate600} />}
          {!expanded && hiddenOn > 0 ? <Text style={styles.moreCount}>+{hiddenOn}</Text> : null}
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.body}
      style={styles.root}
      keyboardShouldPersistTaps="handled"
    >
      <TabTitle>{t.tab_motive}</TabTitle>

      <View style={styles.card}>
        <View style={styles.axisRow}>
          <View style={styles.axisLeft}>
            <ArrowUp size={12} color="#8B5CF6" />
            <Text style={styles.axisUp}>{t.motiveNeedsUp}</Text>
          </View>
          <View style={styles.axisRight}>
            <Text style={styles.axisDown}>{t.motiveNeedsDown}</Text>
            <ArrowDown size={12} color={color.faint} />
          </View>
        </View>

        {MOTIVE_LEVELS.map((level) => {
          const look = LEVEL_LOOK[level.id];
          return (
            <View key={level.id} style={styles.levelBlock}>
              <View style={{ width: NARROW_WIDTH[level.id], alignSelf: "center" }}>
                <View
                  style={[
                    styles.band,
                    { backgroundColor: look.from },
                  ]}
                >
                  <View style={styles.bandBadge}>
                    <Text style={styles.bandN}>{level.n}</Text>
                  </View>
                  <Text style={styles.bandLabel}>{t[`motiveLevel_${level.id}` as keyof typeof t]}</Text>
                </View>
              </View>
              {levelTags(level)}
            </View>
          );
        })}

        <Text style={styles.noteLabel}>{t.motiveNeedsNote}</Text>
        <TextInput
          value={note}
          editable={!savePyramid.isPending}
          onChangeText={(next) => setNote(next.slice(0, SCA_VALUE_MAX))}
          onBlur={() => emit(tags, note)}
          placeholder={t.motiveNeedsNoteHint}
          placeholderTextColor={color.faint}
          multiline
          style={styles.noteInput}
        />
        {savePyramid.isPending ? (
          <View style={styles.saving}>
            <ActivityIndicator size="small" color={color.leaf} />
            <Text style={styles.savingText}>{t.saving}</Text>
          </View>
        ) : null}
      </View>

      {EXTRA_KEYS.map((key) => {
        const value = fieldValue(dossier, key);
        if (editingExtra === key) {
          return (
            <View key={key} style={styles.extraEdit}>
              <Text style={styles.extraLabel}>{fieldLabel(key)}</Text>
              <TextInput
                value={extraDraft}
                onChangeText={setExtraDraft}
                multiline
                style={styles.noteInput}
                autoFocus
              />
              <View style={styles.extraActions}>
                <Pressable onPress={() => setEditingExtra(null)}>
                  <Text style={styles.cancelText}>{t.close}</Text>
                </Pressable>
                <Pressable
                  onPress={() => saveExtra.mutate({ key, value: extraDraft })}
                  disabled={saveExtra.isPending}
                >
                  <Text style={styles.saveText}>{t.save}</Text>
                </Pressable>
              </View>
            </View>
          );
        }
        return (
          <Pressable
            key={key}
            onPress={() => {
              setEditingExtra(key);
              setExtraDraft(value);
            }}
          >
            <FieldBlock label={fieldLabel(key)} value={value} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f7f9fc" },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 12 },
  card: {
    borderRadius: 24,
    backgroundColor: "#f7f9fc",
    padding: 12,
    gap: 8,
  },
  axisRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  axisLeft: { flexDirection: "row", alignItems: "center", gap: 4 },
  axisRight: { flexDirection: "row", alignItems: "center", gap: 4 },
  axisUp: { fontSize: 11, fontWeight: "600", color: "#8B5CF6" },
  axisDown: { fontSize: 11, fontWeight: "500", color: color.faint },
  levelBlock: { gap: 6, marginBottom: 4 },
  band: {
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  bandBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  bandN: { color: color.white, fontSize: 12, fontWeight: "800" },
  bandLabel: { color: color.white, fontSize: 13, fontWeight: "800", flex: 1 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
  tagRowOpen: {},
  tag: {
    flexGrow: 1,
    flexBasis: "28%",
    minHeight: 40,
    maxWidth: "48%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  check: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: "#cbd5e1",
    backgroundColor: color.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { borderColor: color.white, backgroundColor: color.white },
  tagText: { flex: 1, fontSize: 12, lineHeight: 15, color: color.slate700 },
  tagTextOn: { color: color.white, fontWeight: "700" },
  moreBtn: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    paddingHorizontal: 8,
  },
  moreBtnHit: { borderColor: "#7dd3fc" },
  moreCount: { fontSize: 11, fontWeight: "700", color: "#0369a1", marginLeft: 2 },
  noteLabel: { marginTop: 8, fontSize: 14, fontWeight: "800", color: color.text },
  noteInput: {
    minHeight: 72,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 20,
    color: color.text,
    textAlignVertical: "top",
  },
  saving: { flexDirection: "row", alignItems: "center", gap: 6 },
  savingText: { fontSize: 12, color: color.muted },
  extraEdit: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    padding: 14,
    gap: 8,
  },
  extraLabel: { fontSize: 13, fontWeight: "700", color: color.muted },
  extraActions: { flexDirection: "row", justifyContent: "flex-end", gap: 16 },
  cancelText: { fontSize: 14, fontWeight: "600", color: color.muted },
  saveText: { fontSize: 14, fontWeight: "800", color: color.leaf },
});
