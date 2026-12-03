import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../lib/strings";
import { color } from "../../lib/theme";

/** Khối field rộng, dễ đọc — dùng chung 8 mục hồ sơ. */
export function FieldBlock({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  const filled = Boolean(value.trim());
  return (
    <View style={styles.block}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, !filled && styles.empty]}>{filled ? value : t.emptyYet}</Text>
      {hint && !filled ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function TabScrollBody({ children }: { children: ReactNode }) {
  return <View style={styles.body}>{children}</View>;
}

export function TabTitle({ children }: { children: string }) {
  return <Text style={styles.title}>{children}</Text>;
}

const styles = StyleSheet.create({
  body: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 48,
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: color.text,
    marginBottom: 4,
    letterSpacing: -0.2,
  },
  block: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
    minHeight: 72,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: color.muted,
    letterSpacing: 0.2,
  },
  value: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "500",
    color: color.text,
  },
  empty: {
    fontStyle: "italic",
    fontWeight: "400",
    color: color.faint,
  },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    color: color.faint,
  },
});
