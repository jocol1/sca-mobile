import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "../lib/auth";
import { color } from "../lib/theme";

export default function Index() {
  const { ready, session } = useAuth();
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.white }}>
        <ActivityIndicator color={color.blue700} />
      </View>
    );
  }
  return <Redirect href={session ? "/(app)/dashboard" : "/login"} />;
}
