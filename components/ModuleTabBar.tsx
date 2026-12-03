import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MODULE_NAV } from "../lib/nav";
import { color } from "../lib/theme";

type TabBarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
};

export function ModuleTabBar({ state }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={styles.row}>
        {MODULE_NAV.map((item) => {
          const routeIndex = state.routes.findIndex((r) => r.name === item.key);
          const focused = routeIndex >= 0 && state.index === routeIndex;
          const Icon = item.Icon;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              onPress={() => {
                if (!focused) router.navigate(item.href);
              }}
              style={[styles.item, focused && styles.itemActive]}
            >
              <Icon size={18} color={focused ? color.leafText : color.muted} strokeWidth={focused ? 2.4 : 2} />
              <Text numberOfLines={1} style={[styles.label, focused && styles.labelActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.slate200,
    backgroundColor: color.white,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  row: { flexDirection: "row", gap: 4 },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 14,
  },
  itemActive: { backgroundColor: color.leafSoft },
  label: { fontSize: 9, color: color.muted, fontWeight: "600", textAlign: "center" },
  labelActive: { color: color.leafText },
});
