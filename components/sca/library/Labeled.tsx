import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { font, tw } from "@/lib/sca/theme";

/** A form label above its control. */
export function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.box}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 4 },
  label: { fontFamily: font.medium, fontSize: 14, color: tw.slate600 },
});
