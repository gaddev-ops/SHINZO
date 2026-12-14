import { Platform, Pressable, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";

import { formatDuration, relativeDay } from "@/src/domain/dates";
import { taskState } from "@/src/domain/selectors";
import { IMPORTANCE_LABEL, Importance, Task } from "@/src/domain/types";
import { ThemeColors, useTheme } from "@/src/theme";
import { AppText, Feather } from "@/src/ui/AppText";
import { spacing } from "@/src/ui/tokens";

export const importanceColor = (c: ThemeColors, i: Importance) =>
  ({ low: c.impLow, medium: c.impMedium, high: c.impHigh, critical: c.impCritical })[i];

export function haptic() {
  if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

interface Props {
  task: Task;
  projectName?: string | null;
  onPress: () => void;
  onAction: () => void;
  actionBusy?: boolean;
  showDay?: boolean;
}

export function TaskRow({ task, projectName, onPress, onAction, actionBusy = false, showDay }: Props) {
  const { colors } = useTheme();
  const state = taskState(task);
  const done = state === "done";
  const inProgress = state === "in_progress";
  const actionLabel = done ? "Rouvrir" : inProgress ? "Terminer" : "Commencer";
  const actionIcon = done ? "rotate-ccw" : inProgress ? "check" : "play";
  const ring = importanceColor(colors, task.importance);

  const meta = [
    task.preferredTime,
    formatDuration(task.durationMin),
    showDay && task.scheduledDate ? relativeDay(task.scheduledDate) : null,
    projectName,
  ].filter(Boolean) as string[];

  return (
    <Pressable
      testID={`task-row-${task.id}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceTertiary }]}
    >
      <View style={styles.checkHit} accessibilityLabel={done ? "Terminée" : inProgress ? "En cours" : "Planifiée"}>
        <View
          style={[
            styles.check,
            done ? { backgroundColor: colors.success, borderColor: colors.success } : { borderColor: inProgress ? colors.brandPrimary : ring },
          ]}
        >
          {done ? <Feather name="check" size={13} color={colors.onSuccess} /> : inProgress ? <Feather name="play" size={11} color={colors.brandPrimary} /> : null}
        </View>
      </View>

      <View style={styles.body}>
        <AppText
          variant="bodyStrong"
          numberOfLines={2}
          style={done ? { color: colors.muted, textDecorationLine: "line-through" } : undefined}
        >
          {task.title}
        </AppText>
        <View style={styles.metaRow}>
          <AppText variant="caption" tone="muted" numberOfLines={1} style={styles.meta}>
            {[IMPORTANCE_LABEL[task.importance], ...meta].join("  ·  ")}
          </AppText>
        </View>
      </View>

      <View style={styles.actionColumn}>
        {inProgress ? <StatusTag label="En cours" color={colors.brandPrimary} /> : null}
        <Pressable
          testID={`task-action-${task.id}`}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel} : ${task.title}`}
          accessibilityState={{ disabled: actionBusy }}
          disabled={actionBusy}
          onPress={() => {
            haptic();
            onAction();
          }}
          style={({ pressed }) => [
            styles.actionButton,
            { borderColor: inProgress ? colors.success : colors.brandPrimary, opacity: actionBusy ? 0.45 : pressed ? 0.7 : 1 },
          ]}
        >
          <Feather name={actionIcon} size={13} color={inProgress ? colors.success : colors.brandPrimary} />
          <AppText variant="caption" style={{ color: inProgress ? colors.success : colors.brandPrimary }}>
            {actionBusy ? "Patientez" : actionLabel}
          </AppText>
        </Pressable>
        {state === "overdue" ? (
          <StatusTag label="En retard" color={colors.error} />
        ) : state === "unconfirmed" ? (
          <StatusTag label="À confirmer" color={colors.warning} />
        ) : null}
      </View>
    </Pressable>
  );
}

export function StatusTag({ label, color }: { label: string; color: string }) {
  return (
    <View style={styles.tag}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="caption" style={{ color }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: spacing.md,
    paddingVertical: 12,
    minHeight: 64,
  },
  checkHit: { width: 52, height: 44, alignItems: "center", justifyContent: "center" },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, gap: 3 },
  metaRow: { flexDirection: "row", alignItems: "center" },
  meta: { flexShrink: 1 },
  actionColumn: { marginLeft: spacing.sm, alignItems: "flex-end", gap: 5 },
  actionButton: { minWidth: 84, minHeight: 34, paddingHorizontal: 9, paddingVertical: 6, borderWidth: 1, borderRadius: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  tag: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
