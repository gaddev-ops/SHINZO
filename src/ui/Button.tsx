import { ActivityIndicator, Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";

import { useTheme } from "@/src/theme";
import { AppText, Feather, IconName } from "./AppText";
import { radius, spacing } from "./tokens";

type Variant = "primary" | "secondary" | "ghost" | "danger";

interface Props {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  testID: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, variant = "primary", icon, disabled, loading, compact, testID, style }: Props) {
  const { colors } = useTheme();
  const palette = {
    primary: { bg: colors.brandPrimary, fg: colors.onBrandPrimary, border: colors.brandPrimary },
    secondary: { bg: colors.surfaceSecondary, fg: colors.onSurface, border: colors.borderStrong },
    ghost: { bg: "transparent", fg: colors.brandPrimary, border: "transparent" },
    danger: { bg: colors.errorSoft, fg: colors.error, border: colors.errorSoft },
  }[variant];

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: disabled ? 0.45 : pressed ? 0.82 : 1 },
        pressed && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Feather name={icon} size={16} color={palette.fg} /> : null}
          <AppText variant="bodyStrong" style={{ color: palette.fg }}>
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  compact: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.sm + 2 },
  pressed: { transform: [{ scale: 0.985 }] },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
