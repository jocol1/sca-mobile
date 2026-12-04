import { Redirect, Tabs } from "expo-router";
import { StyleSheet, View } from "react-native";
import { ModuleRail } from "../../components/ModuleRail";
import { ModuleTabBar } from "../../components/ModuleTabBar";
import { useAuth } from "../../lib/auth";
import { useScaLayout } from "../../lib/layout";
import { color } from "../../lib/theme";

export default function AppModuleLayout() {
  const { session, ready } = useAuth();
  const { ipad } = useScaLayout();
  if (!ready) return <View style={styles.boot} />;
  if (!session) return <Redirect href="/login" />;

  const tabs = (
    <Tabs
      tabBar={ipad ? () => null : (props) => <ModuleTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        // Avoid native transition crashes on release APKs built without cmake.
        animation: "none",
        lazy: true,
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: "Tổng quan" }} />
      <Tabs.Screen name="smart" options={{ title: "Smart Contact" }} />
      <Tabs.Screen name="meetings" options={{ title: "Lịch gặp gỡ" }} />
      <Tabs.Screen name="settings" options={{ title: "Cài đặt" }} />
      {/* Old screens read tables the new schema renamed or dropped; unreachable until they are ported. */}
      <Tabs.Protected guard={false}>
        <Tabs.Screen name="sources" />
        <Tabs.Screen name="messages" />
      </Tabs.Protected>
    </Tabs>
  );

  if (!ipad) return tabs;
  return (
    <View style={styles.split}>
      <ModuleRail />
      <View style={styles.main}>{tabs}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  boot: { flex: 1, backgroundColor: color.white },
  split: { flex: 1, flexDirection: "row", backgroundColor: color.white },
  main: { flex: 1 },
});
