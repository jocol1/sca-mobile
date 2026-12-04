import { Alert, Platform } from "react-native";

/** `window.confirm`: react-native-web's Alert is a no-op, so the browser dialog is used there. */
export function scaConfirm(message: string, okLabel: string, cancelLabel: string, destructive = false): Promise<boolean> {
  if (Platform.OS === "web") return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => {
    Alert.alert(
      "",
      message,
      [
        { text: cancelLabel, style: "cancel", onPress: () => resolve(false) },
        { text: okLabel, style: destructive ? "destructive" : "default", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** `window.alert`. */
export function scaAlert(message: string): void {
  if (Platform.OS === "web") window.alert(message);
  else Alert.alert("", message);
}
