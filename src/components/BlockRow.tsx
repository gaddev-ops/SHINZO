import { Pressable, StyleSheet, View } from "react-native";

import { BLOCK_KIND_LABEL, BlockKind } from "@/src/domain/types";
import { ThemeColors, useTheme } from "@/src/theme";
import { AppText, Feather } from "@/src/ui/AppText";
import { spacing } from "@/src/ui/tokens";

export const kindColor = (c: ThemeColors, k: BlockKind) =>
  ({ free: c.success, course: c.brandPrimary, fixed: c.onSurface, sleep: c.muted, flexible: c.warning })[k];

export function BlockRow({
  kind,
  title,
  start,
  end,
  onPress,
  testID,
  right,
  dimmed,
}: {
  kind: BlockKind;
  title: string;
  start: string;
  end: string;
  onPress?: () => void;
  testID: string;
  right?: React.ReactNode;
  dimmed?: boolean;
}) {
  const { colors } = useTheme();
  const overnight = end <= start && end !== "00:00";
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceTertiary }, dimmed && styles.dimmed]}
    >
      <View style={[styles.bar, { backgroundColor: kindColor(colors, kind) }]} />
      <View style={styles.time}>
        <AppText variant="label" style={styles.tabular}>
          {start}
        </AppText>
        <AppText variant="caption" tone="muted" style={styles.tabular}>
          {end === "00:00" ? "24:00" : end}
          {overnight ? " +1" : ""}
        </AppText>
      </View>
      <View style={styles.body}>
        <AppText variant="bodyStrong" numberOfLines={1} style={dimmed ? { textDecorationLine: "line-through" } : undefined}>
          {title || BLOCK_KIND_LABEL[kind]}
        </AppText>
        <AppText variant="caption" tone="muted">
          {BLOCK_KIND_LABEL[kind]}
        </AppText>
      </View>
      {right ?? (onPress ? <Feather name="chevron-right" size={18} color={colors.muted} /> : null)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingRight: spacing.md, minHeight: 60 },
  bar: { width: 3, alignSelf: "stretch" },
  time: { width: 52 },
  tabular: { fontVariant: ["tabular-nums"] },
  body: { flex: 1, gap: 2, paddingVertical: 10 },
  dimmed: { opacity: 0.5 },
});
