import { Pressable, StyleSheet } from "react-native";

import { useTheme } from "@/src/theme";
import { Feather, IconName } from "./AppText";

interface Props {
  icon: IconName;
  onPress: () => void;
  testID: string;
  label: string;
  tone?: "default" | "muted" | "brand" | "error";
  filled?: boolean;
}

export function IconButton({ icon, onPress, testID, label, tone = "default", filled }: Props) {
  const { colors } = useTheme();
  const color = { default: colors.onSurface, muted: colors.muted, brand: colors.brandPrimary, error: colors.error }[tone];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.btn,
        filled && { backgroundColor: colors.surfaceSecondary, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
        pressed && { backgroundColor: colors.surfaceTertiary },
      ]}
    >
      <Feather name={icon} size={20} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
