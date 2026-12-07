import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../lib/auth";
import { listMyPhones, myPhonesKey } from "../lib/sca/myPhones";
import { t } from "../lib/strings";
import { color } from "../lib/theme";
import { MyPhoneForm } from "./MyPhoneForm";

/** Every account needs a verified phone so the people who saved it can find it; nothing else opens until then. */
export function MyPhonesGate({ children }: { children: ReactNode }) {
  const { session, signOut } = useAuth();
  const queryClient = useQueryClient();
  const key = myPhonesKey(session?.user.id);
  const phones = useQuery({ queryKey: key, queryFn: listMyPhones });

  if (phones.data && phones.data.length > 0) return <>{children}</>;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {phones.isPending ? (
          <ActivityIndicator color={color.blue700} />
        ) : phones.isError ? (
          <View style={styles.card}>
            <Text style={styles.error}>{t.myPhonesLoadFailed}</Text>
            <Text style={styles.muted}>{phones.error instanceof Error ? phones.error.message : ""}</Text>
            <Pressable style={styles.retry} onPress={() => void phones.refetch()}>
              <Text style={styles.retryText}>{t.retry}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.title}>{t.myPhonesRequiredTitle}</Text>
            <Text style={styles.muted}>{t.myPhonesRequiredBody}</Text>
            <MyPhoneForm onSaved={(list) => queryClient.setQueryData(key, list)} />
          </View>
        )}
        <Pressable onPress={() => void signOut()} hitSlop={8} style={styles.signOut}>
          <Text style={styles.signOutText}>{t.signOut}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.pane },
  body: { flexGrow: 1, justifyContent: "center", padding: 20, gap: 16, maxWidth: 480, width: "100%", alignSelf: "center" },
  card: { backgroundColor: color.white, borderRadius: 20, borderWidth: 1, borderColor: color.slate200, padding: 18, gap: 12 },
  title: { fontSize: 20, fontWeight: "700", color: color.text },
  muted: { fontSize: 14, color: color.muted, lineHeight: 20 },
  error: { fontSize: 15, fontWeight: "600", color: color.danger },
  retry: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: color.slate200, alignItems: "center", justifyContent: "center" },
  retryText: { fontSize: 15, fontWeight: "600", color: color.text },
  signOut: { alignSelf: "center", padding: 8 },
  signOutText: { color: color.danger, fontWeight: "600" },
});
