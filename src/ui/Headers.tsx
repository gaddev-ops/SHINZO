import { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import { useTheme } from "@/src/theme";
import { AppText } from "./AppText";
import { IconButton } from "./IconButton";
import { spacing } from "./tokens";

/** Large title header for tab screens. */
export function TabHeader({ overline, title, right }: { overline?: string; title: string; right?: ReactNode }) {
  return (
    <View style={styles.tabHeader}>
      <View style={styles.flex}>
        {overline ? (
          <AppText variant="overline" tone="muted" style={styles.overline}>
            {overline}
          </AppText>
        ) : null}
        <AppText variant="title" numberOfLines={1}>
          {title}
        </AppText>
      </View>
      {right}
    </View>
  );
}

/** Compact header for stack / modal screens. Pads the top inset itself. */
export function StackHeader({
  title,
  left = "back",
  right,
  testIDPrefix,
}: {
  title?: string;
  left?: "back" | "close";
  right?: ReactNode;
  testIDPrefix: string;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return (
    <View style={[styles.stack, { paddingTop: insets.top + spacing.xs, backgroundColor: colors.surface, borderBottomColor: colors.divider }]}>
      <IconButton
        icon={left === "back" ? "arrow-left" : "x"}
        label={left === "back" ? "Retour" : "Fermer"}
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        testID={`${testIDPrefix}-${left}-button`}
      />
      <AppText variant="headline" numberOfLines={1} style={styles.stackTitle}>
        {title ?? ""}
      </AppText>
      <View style={styles.stackRight}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  flex: { flex: 1 },
  overline: { marginBottom: spacing.sm },
  stack: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stackTitle: { flex: 1, textAlign: "center" },
  stackRight: { minWidth: 44, alignItems: "flex-end", flexDirection: "row", justifyContent: "flex-end" },
});
