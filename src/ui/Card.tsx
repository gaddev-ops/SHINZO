import { ReactNode } from "react";
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";

import { makeStyles, useTheme } from "@/src/theme";
import { AppText, Feather, IconName } from "./AppText";
import { radius, spacing } from "./tokens";

/** Grouped surface used for lists and blocks. Hairline border, no heavy shadow. */
export function Card({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const s = useStyles();
  return (
    <View testID={testID} style={[s.card, style]}>
      {children}
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const s = useStyles();
  return <View style={[s.divider, { marginLeft: inset }]} />;
}

export function SectionHeader({
  title,
  action,
  onAction,
  testID,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  testID?: string;
}) {
  const s = useStyles();
  return (
    <View style={s.section}>
      <AppText variant="overline" tone="muted">
        {title}
      </AppText>
      {action && onAction ? (
        <Pressable testID={testID} onPress={onAction} hitSlop={12} style={s.sectionAction}>
          <AppText variant="label" tone="brand">
            {action}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  testID,
}: {
  icon: IconName;
  title: string;
  body: string;
  action?: ReactNode;
  testID: string;
}) {
  const s = useStyles();
  const { colors } = useTheme();
  return (
    <View testID={testID} style={s.empty}>
      <View style={s.emptyIcon}>
        <Feather name={icon} size={20} color={colors.muted} />
      </View>
      <AppText variant="headline" style={s.center}>
        {title}
      </AppText>
      <AppText variant="body" tone="muted" style={[s.center, s.emptyBody]}>
        {body}
      </AppText>
      {action}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: {
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    overflow: "hidden",
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.divider },
  section: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
    minHeight: 24,
  },
  sectionAction: { paddingVertical: 2 },
  empty: { alignItems: "center", paddingVertical: spacing.xl, paddingHorizontal: spacing.lg, gap: spacing.sm },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  center: { textAlign: "center" },
  emptyBody: { maxWidth: 300, marginBottom: spacing.sm },
}));
