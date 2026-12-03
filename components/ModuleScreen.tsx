import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { color } from "../lib/theme";

export function ModuleScreen({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {action}
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.white },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.slate200,
    backgroundColor: color.leafSofter,
  },
  title: { fontSize: 22, fontWeight: "800", color: color.leafText },
  subtitle: { marginTop: 4, fontSize: 13, color: color.muted, lineHeight: 18 },
  body: { flex: 1 },
});
