import React from "react";
import { Text, TextInput, TextInputProps, View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { colors, radius } from "../../theme";

interface FieldProps extends TextInputProps {
  label: string;
  hint?: string;
  error?: string | null;
  containerStyle?: StyleProp<ViewStyle>;
}

/** Labelled text input with an optional hint and an inline error. */
export function Field({ label, hint, error, containerStyle, style, ...input }: FieldProps) {
  return (
    <View style={[styles.field, containerStyle]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        {...input}
        style={[inputStyle, error ? styles.inputError : null, input.multiline && styles.multiline, style]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function FieldLabel({ children }: { children: string }) {
  return <Text style={styles.label}>{children}</Text>;
}

/** Shared look of every text input. */
export const inputStyle = {
  backgroundColor: colors.surfaceSoft,
  borderWidth: 1,
  borderColor: colors.borderStrong,
  borderRadius: radius.md,
  paddingHorizontal: 12,
  paddingVertical: 9,
  fontSize: 15,
  color: colors.text,
};

const styles = StyleSheet.create({
  field: { gap: 5 },
  label: { fontSize: 13, fontWeight: "500", color: colors.textSecondary },
  inputError: { borderColor: colors.danger },
  multiline: { minHeight: 80, textAlignVertical: "top" },
  hint: { fontSize: 12, color: colors.textMuted },
  error: { fontSize: 12, color: colors.dangerText },
});
