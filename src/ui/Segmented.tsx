import { Pressable, StyleSheet, View } from "react-native";

import { useTheme } from "@/src/theme";
import { AppText } from "./AppText";
import { radius } from "./tokens";

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  testIDPrefix,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  testIDPrefix: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: colors.surfaceTertiary }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={`${testIDPrefix}-${o.value}`}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={[
              styles.item,
              active && {
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
                borderWidth: StyleSheet.hairlineWidth,
              },
            ]}
          >
            <AppText variant="label" style={{ color: active ? colors.onSurface : colors.muted }} numberOfLines={1}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", borderRadius: radius.md, padding: 3, gap: 3 },
  item: { flex: 1, minHeight: 40, borderRadius: radius.md - 3, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
});
