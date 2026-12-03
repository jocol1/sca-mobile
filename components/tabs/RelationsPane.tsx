import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Users } from "lucide-react-native";
import { ROLE_ICONS } from "../../lib/chrome";
import { parseNameRole } from "../../lib/parse";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";
import { TabTitle } from "./FieldBlock";

export function RelationsPane({ dossier }: { dossier: ScaDossier }) {
  return (
    <ScrollView contentContainerStyle={styles.body} style={styles.root}>
      <View style={styles.head}>
        <TabTitle>{t.tab_relations}</TabTitle>
        <Pressable style={styles.mapBtn} onPress={() => router.push("/power-map")}>
          <Text style={styles.mapText}>Bản đồ</Text>
        </Pressable>
      </View>
      <Text style={styles.lead}>Tám vai xung quanh người này — mỗi ô một quan hệ, không cắt chữ.</Text>
      {TAB_KEYS.relations.map((key) => {
        const Icon = ROLE_ICONS[key] ?? Users;
        const raw = fieldValue(dossier, key);
        const parsed = parseNameRole(raw);
        const filled = Boolean(raw.trim());
        return (
          <View key={key} style={[styles.card, !filled && styles.cardEmpty]}>
            <View style={styles.icon}>
              <Icon size={18} color={color.leafText} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.role}>{fieldLabel(key)}</Text>
              <Text style={[styles.name, !filled && styles.empty]}>{parsed.name || t.emptyYet}</Text>
              {parsed.role ? <Text style={styles.sub}>{parsed.role}</Text> : null}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.pane },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  mapBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.leafBorder,
    backgroundColor: color.leafSofter,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  mapText: { fontSize: 13, fontWeight: "800", color: color.leafText },
  lead: { fontSize: 14, lineHeight: 20, color: color.muted, marginBottom: 4 },
  card: {
    flexDirection: "row",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: color.white,
    borderWidth: 1,
    borderColor: color.slate200,
    minHeight: 84,
    alignItems: "flex-start",
  },
  cardEmpty: { backgroundColor: color.slate50 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: color.leafSofter,
    alignItems: "center",
    justifyContent: "center",
  },
  role: { fontSize: 13, fontWeight: "700", color: color.muted },
  name: { fontSize: 17, fontWeight: "700", color: color.text, lineHeight: 24 },
  empty: { fontStyle: "italic", fontWeight: "400", color: color.faint },
  sub: { fontSize: 14, lineHeight: 20, color: color.slate600 },
});
