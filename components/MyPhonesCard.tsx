import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../lib/auth";
import { MY_PHONES_MAX } from "../lib/sca/core/myPhones";
import { listMyPhones, myPhonesKey, removeMyPhone, type MyPhone } from "../lib/sca/myPhones";
import { t } from "../lib/strings";
import { color } from "../lib/theme";
import { MyPhoneForm } from "./MyPhoneForm";

function askRemove(phone: string, onYes: () => void) {
  if (Platform.OS === "web") {
    if (globalThis.confirm?.(`${t.myPhonesRemoveAsk}\n${phone}`)) onYes();
    return;
  }
  Alert.alert(t.myPhonesRemoveAsk, phone, [
    { text: t.myPhonesCancel, style: "cancel" },
    { text: t.myPhonesRemove, style: "destructive", onPress: onYes },
  ]);
}

/** Settings: the account's verified numbers; add more (OTP) or remove all but the last. */
export function MyPhonesCard() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const key = myPhonesKey(session?.user.id);
  const phones = useQuery({ queryKey: key, queryFn: listMyPhones });
  const [adding, setAdding] = useState(false);
  const save = (list: MyPhone[]) => queryClient.setQueryData(key, list);
  const remove = useMutation({ mutationFn: removeMyPhone, onSuccess: save });
  const list = phones.data ?? [];

  return (
    <View style={styles.card}>
      <Text style={styles.section}>{t.myPhonesTitle}</Text>
      <Text style={styles.hint}>{t.myPhonesHint}</Text>
      {list.map((item) => (
        <View key={item.phone} style={styles.row}>
          <Text style={styles.phone}>{item.phone}</Text>
          {item.isPrimary ? <Text style={styles.badge}>{t.myPhonesPrimary}</Text> : null}
          <View style={styles.grow} />
          {list.length > 1 ? (
            <Pressable
              hitSlop={8}
              disabled={remove.isPending}
              onPress={() => askRemove(item.phone, () => remove.mutate(item.phone))}
            >
              <Text style={styles.remove}>{t.myPhonesRemove}</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
      {remove.error ? <Text style={styles.error}>{remove.error.message}</Text> : null}
      {phones.isError ? <Text style={styles.error}>{t.myPhonesLoadFailed}</Text> : null}
      {adding ? (
        <MyPhoneForm
          onSaved={(next) => {
            save(next);
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : list.length < MY_PHONES_MAX ? (
        <Pressable style={styles.add} onPress={() => setAdding(true)}>
          <Text style={styles.addText}>+ {t.myPhonesAdd}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: color.slate200, borderRadius: 16, padding: 14, backgroundColor: color.white, gap: 8 },
  section: { fontSize: 14, fontWeight: "700", color: color.leafText },
  hint: { fontSize: 13, color: color.muted },
  row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  phone: { fontSize: 16, color: color.text, fontVariant: ["tabular-nums"] },
  badge: {
    fontSize: 12,
    fontWeight: "600",
    color: color.blue700,
    backgroundColor: color.blue50,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
  },
  grow: { flex: 1 },
  remove: { color: color.danger, fontWeight: "600", fontSize: 14 },
  error: { color: color.danger, fontSize: 14 },
  add: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: color.leafBorder, alignItems: "center", justifyContent: "center" },
  addText: { color: color.blue700, fontWeight: "600", fontSize: 15 },
});
