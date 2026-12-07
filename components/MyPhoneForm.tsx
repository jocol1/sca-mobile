import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { confirmMyPhone, sendMyPhoneCode, type MyPhone } from "../lib/sca/myPhones";
import { t } from "../lib/strings";
import { color } from "../lib/theme";

/** Phone → WhatsApp code → saved on the account. */
export function MyPhoneForm({ onSaved, onCancel }: { onSaved: (phones: MyPhone[]) => void; onCancel?: () => void }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    const err = await sendMyPhoneCode(phone);
    setBusy(false);
    if (err) setError(err);
    else setSent(true);
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await confirmMyPhone(phone, code));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.form}>
      <TextInput
        value={phone}
        onChangeText={setPhone}
        placeholder={t.myPhonesInput}
        keyboardType="phone-pad"
        autoComplete="tel"
        editable={!sent && !busy}
        style={[styles.input, sent && styles.inputDone]}
      />
      {sent ? (
        <>
          <Text style={styles.note}>{t.myPhonesCodeSent}</Text>
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder={t.myPhonesCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            maxLength={6}
            editable={!busy}
            style={styles.input}
          />
        </>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => void (sent ? confirm() : send())}
        disabled={busy || (sent ? code.replace(/\D/g, "").length < 6 : !phone.trim())}
        style={[styles.btn, (busy || (sent ? code.replace(/\D/g, "").length < 6 : !phone.trim())) && styles.btnOff]}
      >
        {busy ? <ActivityIndicator color={color.white} /> : <Text style={styles.btnText}>{sent ? t.myPhonesConfirm : t.myPhonesSendCode}</Text>}
      </Pressable>
      <View style={styles.links}>
        {sent ? (
          <Pressable
            onPress={() => {
              setSent(false);
              setCode("");
              setError(null);
            }}
            hitSlop={8}
          >
            <Text style={styles.link}>{t.myPhonesChangeNumber}</Text>
          </Pressable>
        ) : null}
        {onCancel ? (
          <Pressable onPress={onCancel} hitSlop={8}>
            <Text style={styles.link}>{t.myPhonesCancel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.slate50,
    paddingHorizontal: 14,
    fontSize: 16,
    color: color.text,
  },
  inputDone: { color: color.muted },
  note: { fontSize: 13, color: color.muted },
  error: { color: color.danger, fontSize: 14 },
  btn: { height: 48, borderRadius: 12, backgroundColor: color.blue700, alignItems: "center", justifyContent: "center" },
  btnOff: { opacity: 0.55 },
  btnText: { color: color.white, fontSize: 16, fontWeight: "600" },
  links: { flexDirection: "row", justifyContent: "space-between" },
  link: { color: color.blue700, fontSize: 14, fontWeight: "600" },
});
