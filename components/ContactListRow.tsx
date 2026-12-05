import { Pressable, StyleSheet, Text, View } from "react-native";
import { Check, Star } from "lucide-react-native";
import { dossierHeadline, dossierMeta, initialsOf } from "../lib/sca/core/person";
import { asCoreDossier } from "../lib/types";
import { color } from "../lib/theme";
import type { ScaDossier } from "../lib/types";

const PHONE_TONES = [
  { bg: "#ecfdf5", fg: "#047857" },
  { bg: "#eff6ff", fg: "#1d4ed8" },
  { bg: "#f0fdfa", fg: "#0f766e" },
  { bg: "#fffbeb", fg: "#b45309" },
  { bg: "#f0f9ff", fg: "#0369a1" },
] as const;

function toneOf(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PHONE_TONES[hash % PHONE_TONES.length];
}

export function ContactListRow({
  dossier,
  badge,
  onPress,
  onLongPress,
  selected,
}: {
  dossier: ScaDossier;
  badge?: string;
  /** `undefined` = not in select mode; boolean shows the tick box. */
  selected?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const meta = dossierMeta(asCoreDossier(dossier));
  const headline = dossierHeadline(asCoreDossier(dossier));
  const phoneLine = [meta.title || meta.company, meta.phone].filter(Boolean).join(" · ");
  const tone = toneOf(headline || "?");
  const favorite = dossier.isFavorite === true;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={280}
      style={({ pressed }) => [styles.row, (pressed || selected) && styles.rowPressed]}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
    >
      {selected !== undefined ? (
        <View style={[styles.tick, selected && styles.tickOn]}>
          {selected ? <Check size={14} color={color.white} strokeWidth={3} /> : null}
        </View>
      ) : null}
      <View style={styles.avatarWrap}>
        <View style={[styles.avatar, { backgroundColor: tone.bg }]}>
          <Text style={[styles.avatarText, { color: tone.fg }]}>{initialsOf(headline)}</Text>
        </View>
        {favorite ? (
          <View style={styles.starBadge}>
            <Star size={12} color="#f59e0b" fill="#fbbf24" />
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {headline || "—"}
        </Text>
        {phoneLine ? (
          <Text style={styles.sub} numberOfLines={1}>
            {phoneLine}
          </Text>
        ) : null}
      </View>
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 4,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  rowPressed: { backgroundColor: color.slate50 },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: color.slate200,
    alignItems: "center",
    justifyContent: "center",
  },
  tickOn: { backgroundColor: color.blue700, borderColor: color.blue700 },
  avatarWrap: { position: "relative" },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 15, fontWeight: "600" },
  starBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: color.white,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, minWidth: 0 },
  name: { fontSize: 15, fontWeight: "600", color: "#0f172a" },
  sub: { marginTop: 2, fontSize: 13, color: "#64748b" },
  badge: {
    borderRadius: 999,
    backgroundColor: color.slate100,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 11, fontWeight: "600", color: color.slate600 },
});
