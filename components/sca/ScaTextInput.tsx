import { useState } from "react";
import { Platform, StyleSheet, TextInput, type TextInputProps } from "react-native";
import { font, radius, tw } from "@/lib/sca/theme";

type ScaTextInputProps = TextInputProps & {
  /** Rows shown before the text makes the box taller (`ScaGrowTextarea`). Omit for a one-line input. */
  minRows?: number;
};

const LINE = 24;

/** `scaInputClass` + `ScaGrowTextarea`: text in, full height out — a long note is never clipped. */
export function ScaTextInput({ minRows, style, onFocus, onBlur, value, ...rest }: ScaTextInputProps) {
  const [focused, setFocused] = useState(false);
  // Native multiline inputs grow by themselves; the web textarea has to be told its content height.
  const [content, setContent] = useState(0);
  const multiline = minRows !== undefined;
  const min = multiline ? minRows * LINE + 18 : 44;
  return (
    <TextInput
      {...rest}
      value={value}
      multiline={multiline}
      placeholderTextColor={tw.slate400}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      onContentSizeChange={multiline && Platform.OS === "web" ? (event) => setContent(event.nativeEvent.contentSize.height) : undefined}
      textAlignVertical={multiline ? "top" : "center"}
      style={[styles.input, { minHeight: min }, multiline && Platform.OS === "web" && { height: Math.max(min, content) }, focused && styles.focused, style]}
    />
  );
}

const styles = StyleSheet.create({
  input: { borderRadius: radius.xl, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 14, paddingVertical: 9, fontFamily: font.regular, fontSize: 16, lineHeight: 22, color: tw.slate900 },
  focused: { borderColor: tw.blue600 },
});
