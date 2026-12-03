import { ScrollView, StyleSheet, Text, View } from "react-native";
import { ContactActions } from "../ContactActions";
import { bandHits, motiveTags, tagsOnBand } from "../../lib/motive";
import { fieldLabel, t } from "../../lib/strings";
import { fieldValue } from "../../lib/tabFields";
import { color, motiveBand } from "../../lib/theme";
import type { ScaDossier } from "../../lib/types";

export function MotivePane({ dossier }: { dossier: ScaDossier }) {
  const tags = motiveTags(fieldValue(dossier, "motive"));
  const hits = bandHits(tags);
  const benefit = fieldValue(dossier, "benefit");
  const driver = fieldValue(dossier, "driver");
  const priority = fieldValue(dossier, "priority");

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.actions}>
        <ContactActions dossier={dossier} compact />
      </View>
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
                  width: `${78 + index * 4}%`,
                  backgroundColor: on ? band.color : `${band.color}33`,
                },
              ]}
            >
              <Text style={[styles.bandLabel, { color: on ? color.white : color.ink }]}>{band.label}</Text>
              <Text style={[styles.bandTags, { color: on ? color.white : color.slate700 }]} numberOfLines={1}>
                {selected.join(" · ") || band.tags.slice(0, 3).join(" · ")}
              </Text>
            </View>
          );
        })}
      </View>
      <Note label={fieldLabel("benefit")} value={benefit} />
      <Note label={fieldLabel("driver")} value={driver} />
      <Note label={fieldLabel("priority")} value={priority} />
    </ScrollView>
  );
}

function Note({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.note}>
      <Text style={styles.noteLabel}>{label}</Text>
      <Text style={styles.noteValue}>{value || t.emptyYet}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 12, paddingBottom: 40, gap: 10, backgroundColor: "#f7f9fc" },
  actions: { alignItems: "flex-end" },
  pyramid: { alignItems: "center", gap: 4, paddingVertical: 8 },
  band: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, minHeight: 52, justifyContent: "center" },
  bandLabel: { fontSize: 12, fontWeight: "700" },
  bandTags: { fontSize: 13, marginTop: 2 },
  note: { borderRadius: 16, backgroundColor: color.white, padding: 12, borderWidth: 1, borderColor: color.slate200 },
  noteLabel: { fontSize: 12, fontWeight: "600", color: color.muted, marginBottom: 4 },
  noteValue: { fontSize: 15, lineHeight: 22, color: color.slate700 },
});
