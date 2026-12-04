import { StyleSheet, Text, View } from "react-native";
import { initialsOf } from "@/lib/sca/core/person";
import type { PowerSlotKey } from "@/lib/sca/core/powerMap";
import { font, tw } from "@/lib/sca/theme";
import type { ScaDossier } from "@/lib/sca/types";

/** `powerSlotStyle.ts` of the web: navy + soft pastels, with the Tailwind text colours written out. */
export const SLOT_FILL: Record<PowerSlotKey, { fill: string; ring: string; text: string }> = {
  approver: { fill: "#e8eefc", ring: "#1e3a8a", text: "#312e81" },
  respected: { fill: "#eef2f6", ring: "#64748b", text: "#1e293b" },
  advisor: { fill: "#f3e8ff", ring: "#7c3aed", text: "#5b21b6" },
  aligned: { fill: "#e7f8ef", ring: "#059669", text: "#065f46" },
  introducer: { fill: "#e6f3ff", ring: "#2563eb", text: "#1e40af" },
  rival: { fill: "#fde8ee", ring: "#e11d48", text: "#9f1239" },
  trusted: { fill: "#e6f6fb", ring: "#0284c7", text: "#075985" },
  influences: { fill: "#fff6e5", ring: "#d97706", text: "#92400e" },
};

/** Open the people already on the map. Making a contact from a name waits for Quick Add (T6.2). */
export type PowerMapContacts = {
  find: (name: string) => ScaDossier | undefined;
  /** Smart contacts to choose from when filling a role. */
  dossiers: ScaDossier[];
  onOpen: (dossier: ScaDossier) => void;
};

export function Initials({ name, size = 36, fill = tw.slate100, color = tw.slate700 }: { name: string; size?: number; fill?: string; color?: string }) {
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.initials, { height: size, width: size, borderRadius: size / 2, backgroundColor: fill }]}>
      <Text style={[styles.initialsText, { color, fontSize: size >= 48 ? 14 : 11 }]}>{initialsOf(name || "?")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  initials: { alignItems: "center", justifyContent: "center" },
  initialsText: { fontFamily: font.bold },
});
