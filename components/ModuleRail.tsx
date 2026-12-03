import { Pressable, StyleSheet, Text, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { MODULE_NAV } from "../lib/nav";
import { color } from "../lib/theme";

export function ModuleRail() {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <View style={styles.rail}>
      <Text style={styles.brand}>Smart Contact</Text>
      <View style={styles.list}>
        {MODULE_NAV.map((item) => {
          const active = pathname.includes(`/${item.key}`);
          const Icon = item.Icon;
          return (
            <Pressable
              key={item.key}
              onPress={() => router.navigate(item.href)}
              style={[styles.item, active && styles.itemActive]}
            >
              <Icon size={18} color={active ? color.leafText : color.slate600} strokeWidth={active ? 2.4 : 2} />
              <Text style={[styles.label, active && styles.labelActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    width: 220,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: color.slate200,
    backgroundColor: color.leafSofter,
    paddingTop: 18,
    paddingHorizontal: 12,
  },
  brand: {
    fontSize: 15,
    fontWeight: "800",
    color: color.leafText,
    marginBottom: 14,
    paddingHorizontal: 10,
  },
  list: { gap: 6 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  itemActive: { backgroundColor: color.leafSoft },
  label: { fontSize: 14, fontWeight: "600", color: color.slate700 },
  labelActive: { color: color.leafText },
});
