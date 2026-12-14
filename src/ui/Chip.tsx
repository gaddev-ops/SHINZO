import { useRef } from "react";
import { LayoutChangeEvent, Pressable, ScrollView, StyleSheet } from "react-native";

import { useTheme } from "@/src/theme";
import { AppText } from "./AppText";
import { radius, spacing } from "./tokens";

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
  count?: number;
  onLayout?: (e: LayoutChangeEvent) => void;
}

export function Chip({ label, selected, onPress, testID, count, onLayout }: ChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      onLayout={onLayout}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.surfaceInverse : colors.surfaceSecondary,
          borderColor: selected ? colors.surfaceInverse : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <AppText variant="label" style={{ color: selected ? colors.onSurfaceInverse : colors.onSurface }}>
        {label}
        {count !== undefined ? (
          <AppText variant="label" style={{ color: selected ? colors.onSurfaceInverse : colors.muted }}>
            {"  "}
            {count}
          </AppText>
        ) : null}
      </AppText>
    </Pressable>
  );
}

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function ChipRow<T extends string>({
  options,
  value,
  onChange,
  testIDPrefix,
  inset = spacing.md,
}: {
  options: ChipOption<T>[];
  value: T;
  onChange: (v: T) => void;
  testIDPrefix: string;
  inset?: number;
}) {
  const ref = useRef<any>(null);
  const scrolled = useRef(false);
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.row}
      contentContainerStyle={[styles.rowContent, { paddingHorizontal: inset }]}
      keyboardShouldPersistTaps="handled"
    >
      {options.map((o) => (
        <Chip
          key={o.value}
          label={o.label}
          count={o.count}
          selected={o.value === value}
          onLayout={
            o.value === value
              ? (e) => {
                  if (scrolled.current) return;
                  scrolled.current = true;
                  const x = e.nativeEvent.layout.x;
                  if (x > 200) ref.current?.scrollTo({ x: x - 80, animated: false });
                }
              : undefined
          }
          onPress={() => onChange(o.value)}
          testID={`${testIDPrefix}-${o.value}`}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  row: { flexGrow: 0, height: 56 },
  rowContent: { gap: spacing.sm, alignItems: "center" },
});
