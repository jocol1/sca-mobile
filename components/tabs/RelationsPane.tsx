import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Network, Users } from "lucide-react-native";
import { ROLE_ICONS } from "../../lib/chrome";
import { parseNameRole } from "../../lib/parse";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";
import { TabTitle } from "./FieldBlock";

export function RelationsPane({ dossier }: { dossier: ScaDossier }) {
  const filled = TAB_KEYS.relations.filter((key) => fieldValue(dossier, key).trim()).length;

  return (
    <ScrollView contentContainerStyle={styles.body} style={styles.root}>
      <TabTitle>{t.tab_relations}</TabTitle>
      <Text style={styles.lead}>Tám vai xung quanh người này — mở bản đồ để xem mạng đầy đủ.</Text>

      <Pressable style={styles.mapCard} onPress={() => router.push(`/power-map?id=${dossier.id}`)}>
        <View style={styles.mapIcon}>
          <Network size={22} color={color.leafText} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.mapTitle}>Bản đồ ảnh hưởng</Text>
          <Text style={styles.mapSub}>
            {filled}/8 vai đã có · xem graph quan hệ quanh {dossier.displayName}
          </Text>
        </View>
        <Text style={styles.mapCta}>Mở</Text>
      </Pressable>

      {TAB_KEYS.relations.map((key) => {
        const Icon = ROLE_ICONS[key] ?? Users;
        const raw = fieldValue(dossier, key);
        const parsed = parseNameRole(raw);
        const has = Boolean(raw.trim());
        return (
          <View key={key} style={[styles.card, !has && styles.cardEmpty]}>
            <View style={styles.icon}>
              <Icon size={18} color={color.leafText} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.role}>{fieldLabel(key)}</Text>
              <Text style={[styles.name, !has && styles.empty]}>{parsed.name || t.emptyYet}</Text>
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
  lead: { fontSize: 14, lineHeight: 20, color: color.muted, marginBottom: 4 },
  mapCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: color.leafSofter,
    borderWidth: 1,
    borderColor: color.leafBorder,
  },
  mapIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: color.white,
    alignItems: "center",
    justifyContent: "center",
  },
  mapTitle: { fontSize: 16, fontWeight: "800", color: color.leafText },
  mapSub: { fontSize: 13, color: color.muted, lineHeight: 18 },
  mapCta: { fontSize: 14, fontWeight: "800", color: color.leafText },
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
  sub: { fontSize: 13, color: color.muted },
});
