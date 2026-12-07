import { Redirect, Tabs } from "expo-router";
import { StyleSheet, View } from "react-native";
import { ModuleRail } from "../../components/ModuleRail";
import { ModuleTabBar } from "../../components/ModuleTabBar";
import { MyPhonesGate } from "../../components/MyPhonesGate";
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
      <Tabs.Screen name="sources" options={{ title: "Danh bạ" }} />
      <Tabs.Screen name="smart" options={{ title: "Smart Contact" }} />
      <Tabs.Screen name="meetings" options={{ title: "Lịch gặp gỡ" }} />
      <Tabs.Screen name="messages" options={{ title: "Tin nhắn" }} />
      <Tabs.Screen name="settings" options={{ title: "Cài đặt" }} />
    </Tabs>
  );

  if (!ipad) return <MyPhonesGate>{tabs}</MyPhonesGate>;
  return (
    <MyPhonesGate>
      <View style={styles.split}>
        <ModuleRail />
        <View style={styles.main}>{tabs}</View>
      </View>
    </MyPhonesGate>
  );
}

const styles = StyleSheet.create({
  boot: { flex: 1, backgroundColor: color.white },
  split: { flex: 1, flexDirection: "row", backgroundColor: color.white },
  main: { flex: 1 },
});
