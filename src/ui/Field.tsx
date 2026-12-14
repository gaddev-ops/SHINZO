import { forwardRef, useState } from "react";
import { StyleSheet, TextInput, TextInputProps, View } from "react-native";

import { useTheme } from "@/src/theme";
import { AppText } from "./AppText";
import { fonts, radius, spacing } from "./tokens";

interface Props extends TextInputProps {
  label?: string;
  error?: string | null;
  testID: string;
}

export const Field = forwardRef<any, Props>(function Field({ label, error, style, multiline, ...rest }, ref) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      {label ? (
        <AppText variant="label" tone="muted">
          {label}
        </AppText>
      ) : null}
      <TextInput
        ref={ref}
        placeholderTextColor={colors.muted}
        selectionColor={colors.brandPrimary}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        {...rest}
        style={[
          styles.input,
          multiline && styles.multiline,
          {
            color: colors.onSurface,
            backgroundColor: colors.surfaceSecondary,
            borderColor: error ? colors.error : focused ? colors.brandPrimary : colors.border,
          },
          style,
        ]}
      />
      {error ? (
        <AppText testID={`${rest.testID}-error`} variant="caption" tone="error">
          {error}
        </AppText>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  input: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontFamily: fonts.regular,
    fontSize: 16,
  },
  multiline: { minHeight: 96, textAlignVertical: "top" },
});
