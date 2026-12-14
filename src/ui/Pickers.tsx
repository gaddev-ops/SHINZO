import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { addDays, formatDayNum, formatShort, formatWeekday, todayKey } from "@/src/domain/dates";
import { useTheme } from "@/src/theme";
import { AppText } from "./AppText";
import { ChipRow } from "./Chip";
import { radius, spacing } from "./tokens";

/** Horizontal day picker (no native dialog, works offline on every platform). */
export function DateStrip({
  value,
  onChange,
  days = 60,
  allowNone = true,
  testIDPrefix,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  days?: number;
  allowNone?: boolean;
  testIDPrefix: string;
}) {
  const { colors } = useTheme();
  const today = todayKey();
  const list = Array.from({ length: days }, (_, i) => addDays(today, i));
  if (value && !list.includes(value)) list.unshift(value);

  const cell = (key: string | null, top: string, bottom: string) => {
    const selected = key === value;
    return (
      <Pressable
        key={key ?? "none"}
        testID={`${testIDPrefix}-${key ?? "none"}`}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => onChange(key)}
        style={[
          styles.cell,
          {
            backgroundColor: selected ? colors.surfaceInverse : colors.surfaceSecondary,
            borderColor: selected ? colors.surfaceInverse : colors.border,
          },
        ]}
      >
        <AppText variant="caption" style={{ color: selected ? colors.onSurfaceInverse : colors.muted }}>
          {top}
        </AppText>
        <AppText variant="bodyStrong" style={{ color: selected ? colors.onSurfaceInverse : colors.onSurface }}>
          {bottom}
        </AppText>
      </Pressable>
    );
  };

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        keyboardShouldPersistTaps="handled"
      >
        {allowNone ? cell(null, "Aucune", "—") : null}
        {list.map((k) => cell(k, k === today ? "Auj." : formatWeekday(k), formatDayNum(k)))}
      </ScrollView>
      <AppText variant="caption" tone="muted" style={styles.hint}>
        {value ? formatShort(value) : "Non définie"}
      </AppText>
    </View>
  );
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const TIMES = Array.from({ length: 36 }, (_, i) => hhmm(6 * 60 + i * 30));
const ALL_TIMES = Array.from({ length: 96 }, (_, i) => hhmm(i * 15));

export function TimeStrip({
  value,
  onChange,
  testIDPrefix,
  allowNone = true,
  full = false,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  testIDPrefix: string;
  allowNone?: boolean;
  full?: boolean;
}) {
  const options = [
    ...(allowNone ? [{ value: "none", label: "Aucune" }] : []),
    ...(full ? ALL_TIMES : TIMES).map((t) => ({ value: t, label: t })),
  ];
  return (
    <ChipRow
      options={options}
      value={value ?? "none"}
      onChange={(v) => onChange(v === "none" ? null : v)}
      testIDPrefix={testIDPrefix}
      inset={0}
    />
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  cell: {
    width: 52,
    height: 60,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  hint: { marginTop: spacing.sm },
});
