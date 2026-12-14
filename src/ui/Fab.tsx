import { Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usesNativeTabs } from "@/src/navigation";
import { useTheme } from "@/src/theme";
import { Feather } from "./AppText";
import { radius, spacing } from "./tokens";

/** Floating add button for tab screens: sits 16pt above the tab bar. */
export function Fab({ onPress, testID, label }: { onPress: () => void; testID: string; label: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.fab,
        { bottom: bottomChrome + spacing.md, backgroundColor: colors.brandPrimary, opacity: pressed ? 0.88 : 1 },
        pressed && styles.pressed,
      ]}
    >
      <Feather name="plus" size={22} color={colors.onBrandPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: spacing.md,
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  pressed: { transform: [{ scale: 0.96 }] },
});
