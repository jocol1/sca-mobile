import { Check, Minus } from "lucide-react-native";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { tw } from "@/lib/sca/theme";

/** The browser's `<input type="checkbox">`; `mixed` is its indeterminate state. */
export function CheckBox({
  checked,
  mixed,
  disabled,
  label,
  onPress,
  style,
}: {
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const on = checked || mixed;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: mixed ? "mixed" : checked, disabled }}
      aria-checked={mixed ? "mixed" : checked}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={[styles.hit, style]}
    >
      <CheckMark checked={checked} mixed={mixed} off={disabled && !on} />
    </Pressable>
  );
}

/** The box alone, for a row that is itself the checkbox. */
export function CheckMark({ checked, mixed, off }: { checked: boolean; mixed?: boolean; off?: boolean }) {
  return (
    <View style={[styles.box, (checked || mixed) && styles.on, off && styles.off]}>
      {mixed ? <Minus size={13} color={tw.white} strokeWidth={3} /> : checked ? <Check size={13} color={tw.white} strokeWidth={3} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { height: 40, width: 32, alignItems: "center", justifyContent: "center" },
  box: { height: 18, width: 18, borderRadius: 4, borderWidth: 1, borderColor: tw.slate300, backgroundColor: tw.white, alignItems: "center", justifyContent: "center" },
  on: { borderColor: tw.blue700, backgroundColor: tw.blue700 },
  off: { backgroundColor: tw.slate100 },
});
