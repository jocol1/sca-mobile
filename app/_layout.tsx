import "react-native-gesture-handler";
import { BeVietnamPro_400Regular, BeVietnamPro_500Medium, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold } from "@expo-google-fonts/be-vietnam-pro";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { useEffect, useState } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ScaAssistantHost } from "../components/sca/assistant/ScaAssistantHost";
import { AuthProvider } from "../lib/auth";
import { loadAppLang, useAppLang } from "../lib/sca/i18n/lang";

const queryClient = new QueryClient();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
  });
  const lang = useAppLang();
  const [langReady, setLangReady] = useState(false);
  useEffect(() => {
    void loadAppLang().finally(() => setLangReady(true));
  }, []);
  // A font that fails to load falls back to the system face; it must not keep the app blank.
  if ((!fontsLoaded && !fontError) || !langReady) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <QueryClientProvider client={queryClient}>
            <StatusBar style="dark" />
            {/* Screens read texts at render time: a new key redraws every screen in the chosen language. */}
            <Stack key={lang} screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
            <ScaAssistantHost />
          </QueryClientProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
