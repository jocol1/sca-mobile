import { ScrollView, StyleSheet, Text, View } from "react-native";
import { bandHits, motiveTags, tagsOnBand } from "../../lib/motive";
import { fieldLabel, t } from "../../lib/strings";
import { TAB_KEYS, fieldValue } from "../../lib/tabFields";
import { color, motiveBand } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";
import { FieldBlock, TabTitle } from "./FieldBlock";

export function MotivePane({ dossier }: { dossier: ScaDossier }) {
  const tags = motiveTags(fieldValue(dossier, "motive"));
  const hits = bandHits(tags);

  return (
    <ScrollView contentContainerStyle={styles.body} style={styles.root}>
      <TabTitle>{t.tab_motive}</TabTitle>
      <Text style={styles.lead}>Kim tự tháp nhu cầu + các field động cơ đầy đủ.</Text>

      <View style={styles.pyramid}>
        {motiveBand.map((band, index) => {
          const on = hits.has(band.id);
          const selected = tagsOnBand(tags, band.id);
          return (
            <View
              key={band.id}
              style={[
                styles.band,
                {
                  width: `${76 + index * 4.5}%`,
                  backgroundColor: on ? band.color : `${band.color}28`,
                },
              ]}
            >
              <Text style={[styles.bandLabel, { color: on ? color.white : color.ink }]}>{band.label}</Text>
              <Text style={[styles.bandTags, { color: on ? color.white : color.slate700 }]}>
                {selected.join(" · ") || band.tags.slice(0, 3).join(" · ")}
              </Text>
            </View>
          );
        })}
      </View>

      {TAB_KEYS.motive.map((key) => (
        <FieldBlock key={key} label={fieldLabel(key)} value={fieldValue(dossier, key)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f7f9fc" },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 12 },
  lead: { fontSize: 14, lineHeight: 20, color: color.muted, marginBottom: 4 },
  pyramid: { alignItems: "center", gap: 6, paddingVertical: 8 },
  band: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 58,
    justifyContent: "center",
  },
  bandLabel: { fontSize: 13, fontWeight: "800" },
  bandTags: { fontSize: 14, lineHeight: 20, marginTop: 4 },
});
