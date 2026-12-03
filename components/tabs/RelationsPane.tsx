import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Users } from "lucide-react-native";
import { ROLE_ICONS } from "../../lib/chrome";
import { parseNameRole } from "../../lib/parse";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { color } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";

export function RelationsPane({ dossier }: { dossier: ScaDossier }) {
  return (
    <ScrollView contentContainerStyle={styles.body}>
      {TAB_KEYS.relations.map((key) => {
        const Icon = ROLE_ICONS[key] ?? Users;
        const raw = fieldValue(dossier, key);
        const parsed = parseNameRole(raw);
        return (
          <View key={key} style={styles.card}>
            <View style={styles.icon}>
              <Icon size={16} color={color.blue700} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.role}>{fieldLabel(key)}</Text>
              <Text style={styles.name}>{parsed.name || t.emptyYet}</Text>
              {parsed.role ? <Text style={styles.sub}>{parsed.role}</Text> : null}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: 12, paddingBottom: 40, gap: 8, backgroundColor: color.pane },
  card: {
    flexDirection: "row",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: color.white,
    borderWidth: 1,
    borderColor: color.slate200,
  },
  icon: { width: 36, height: 36, borderRadius: 10, backgroundColor: color.blue50, alignItems: "center", justifyContent: "center" },
  role: { fontSize: 12, fontWeight: "600", color: color.muted },
  name: { fontSize: 15, fontWeight: "700", color: color.text, marginTop: 2 },
  sub: { fontSize: 13, lineHeight: 18, color: color.slate600, marginTop: 2 },
});
