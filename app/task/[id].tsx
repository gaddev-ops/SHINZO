import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { haptic, importanceColor, StatusTag } from "@/src/components/TaskRow";
import { useData } from "@/src/data/store";
import { formatDuration, formatShort, localDay, relativeDay } from "@/src/domain/dates";
import { taskState } from "@/src/domain/selectors";
import { IMPORTANCE_LABEL, TaskEvent } from "@/src/domain/types";
import { makeStyles, useTheme } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Card, Divider, EmptyState, SectionHeader } from "@/src/ui/Card";
import { ConfirmSheet } from "@/src/ui/ConfirmSheet";
import { StackHeader } from "@/src/ui/Headers";
import { IconButton } from "@/src/ui/IconButton";
import { useToast } from "@/src/ui/Toast";
import { spacing } from "@/src/ui/tokens";

const EVENT_LABEL: Record<TaskEvent["type"], string> = {
  created: "Créée",
  started: "Commencée",
  completed: "Terminée",
  reopened: "Rouverte",
  postponed: "Reportée",
  edited: "Modifiée",
  missed: "Non terminée",
  planned: "Planifiée",
};

const fmtDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${formatShort(localDay(iso))} · ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export default function TaskDetail() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tasks, projects, events, sessions, startTask, finishTask, toggleComplete, deleteTask } = useData();
  const [confirm, setConfirm] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const task = tasks.find((t) => t.id === id);
  const mySessions = useMemo(
    () => sessions.filter((x) => x.taskId === id).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
    [sessions, id],
  );
  const history = useMemo(() => events.filter((e) => e.taskId === id && e.type !== "edited"), [events, id]);

  if (!task) {
    return (
      <View style={s.root}>
        <StackHeader testIDPrefix="task-detail" />
        <EmptyState testID="task-not-found" icon="alert-circle" title="Tâche introuvable" body="Elle a peut-être été supprimée." />
      </View>
    );
  }

  const st = taskState(task);
  const project = projects.find((p) => p.id === task.projectId);
  const statusTag = {
    done: { label: "Terminée", color: colors.success },
    in_progress: { label: "En cours", color: colors.brandPrimary },
    overdue: { label: "En retard", color: colors.error },
    unconfirmed: { label: "À confirmer", color: colors.warning },
    pending: { label: "En attente", color: colors.brandPrimary },
  }[st];

  const rows: [string, string, string?][] = [
    ["Importance", IMPORTANCE_LABEL[task.importance], importanceColor(colors, task.importance)],
    ["Durée estimée", formatDuration(task.durationMin)],
    ...(task.startedAt ? [["Début réel", fmtDateTime(task.startedAt)] as [string, string]] : []),
    ...(task.completedAt ? [["Fin réelle", fmtDateTime(task.completedAt)] as [string, string]] : []),
    ["Jour prévu", task.scheduledDate ? relativeDay(task.scheduledDate) : "Non planifiée"],
    ["Heure préférée", task.preferredTime ?? "—"],
    ["Échéance", task.deadline ? `${formatShort(task.deadline)} · ${relativeDay(task.deadline)}` : "—"],
    ["Projet", project?.name ?? "—"],
    ["Dépend de", tasks.find((t) => t.id === task.dependsOn)?.title ?? "—"],
    ["Reports", String(task.postponeCount)],
  ];

  return (
    <View style={s.root}>
      <StackHeader
        testIDPrefix="task-detail"
        right={
          <IconButton
            icon="edit-2"
            label="Modifier"
            onPress={() => router.push({ pathname: "/task-form", params: { id: task.id } })}
            testID="task-detail-edit-button"
          />
        }
      />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        <StatusTag label={statusTag.label} color={statusTag.color} />
        <AppText variant="title" style={s.title} testID="task-detail-title">
          {task.title}
        </AppText>
        {task.description ? (
          <AppText variant="body" tone="muted" style={s.desc} testID="task-detail-description">
            {task.description}
          </AppText>
        ) : null}

        {task.postponeCount >= 2 && task.status === "pending" ? (
          <View style={s.alert} testID="task-detail-postpone-warning">
            <AppText variant="label" tone="error">
              Cette tâche a déjà été reportée {task.postponeCount} fois. Une nouvelle organisation est nécessaire : découpe-la ou fixe un créneau ferme.
            </AppText>
          </View>
        ) : null}

        <Card style={s.block}>
          {rows.map(([k, v, c], i) => (
            <View key={k}>
              {i > 0 ? <Divider inset={spacing.md} /> : null}
              <View style={s.row}>
                <AppText variant="body" tone="muted">
                  {k}
                </AppText>
                <AppText variant="bodyStrong" style={c ? { color: c } : undefined} numberOfLines={1}>
                  {v}
                </AppText>
              </View>
            </View>
          ))}
        </Card>

        <View style={s.actions}>
          <Button
            testID={task.status === "pending" ? "task-detail-start-button" : task.status === "in_progress" ? "task-detail-finish-button" : "task-detail-reopen-button"}
            label={task.status === "pending" ? "Commencer" : task.status === "in_progress" ? "Terminer" : "Rouvrir la tâche"}
            icon={task.status === "pending" ? "play" : task.status === "in_progress" ? "check" : "rotate-ccw"}
            variant={task.status === "done" ? "secondary" : "primary"}
            loading={actionPending}
            disabled={actionPending}
            onPress={async () => {
              if (actionPending) return;
              setActionPending(true);
              try {
                haptic();
                if (task.status === "pending") {
                  await startTask(task.id);
                  toast("Tâche commencée");
                } else if (task.status === "in_progress") {
                  await finishTask(task.id);
                  toast("Tâche terminée");
                } else {
                  await toggleComplete(task.id);
                  toast("Tâche rouverte");
                }
              } catch (e) {
                toast(e instanceof Error ? e.message : "Impossible de modifier la tâche", "error");
              } finally {
                setActionPending(false);
              }
            }}
          />
          {task.status === "pending" ? (
            <Button
              testID="task-detail-postpone-button"
              label="Reporter"
              icon="clock"
              variant="secondary"
              onPress={() => router.push({ pathname: "/postpone", params: { id: task.id } })}
            />
          ) : null}
          <Button testID="task-detail-delete-button" label="Supprimer" icon="trash-2" variant="danger" onPress={() => setConfirm(true)} />
        </View>

        {mySessions.length ? (
          <View style={s.block}>
            <SectionHeader title={`Sessions · ${mySessions.length}`} />
            <Card testID="task-sessions">
              {mySessions.map((x, i) => (
                <View key={x.id}>
                  {i > 0 ? <Divider inset={spacing.md} /> : null}
                  <View style={s.row}>
                    <AppText variant="body">{relativeDay(x.date)}</AppText>
                    <AppText variant="bodyStrong">
                      {x.start}–{x.end}
                    </AppText>
                  </View>
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        <View style={s.block}>
          <SectionHeader title="Historique" />
          <Card testID="task-history">
            {history.map((e, i) => (
              <View key={e.id}>
                {i > 0 ? <Divider inset={spacing.md} /> : null}
                <View style={s.event}>
                  <View style={s.eventTop}>
                    <AppText variant="bodyStrong">{EVENT_LABEL[e.type]}</AppText>
                    <AppText variant="caption" tone="muted">
                      {fmtDateTime(e.createdAt)}
                    </AppText>
                  </View>
                  {e.type === "postponed" || e.type === "missed" || e.type === "planned" ? (
                    <AppText variant="caption" tone="muted">
                      {[e.reason, e.toDate ? `vers ${formatShort(e.toDate)}` : null, e.note].filter(Boolean).join(" · ")}
                    </AppText>
                  ) : null}
                </View>
              </View>
            ))}
          </Card>
        </View>
      </ScrollView>

      <ConfirmSheet
        visible={confirm}
        onClose={() => setConfirm(false)}
        title="Supprimer cette tâche ?"
        message="La tâche et son historique seront définitivement supprimés de cet appareil."
        actions={[
          {
            label: "Supprimer",
            variant: "danger",
            testID: "confirm-delete-task-button",
            onPress: async () => {
              setConfirm(false);
              await deleteTask(task.id);
              toast("Tâche supprimée");
              router.back();
            },
          },
        ]}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, paddingTop: spacing.lg },
  title: { marginTop: spacing.sm },
  desc: { marginTop: spacing.sm },
  alert: { marginTop: spacing.md, padding: spacing.md, borderRadius: 12, backgroundColor: c.errorSoft },
  block: { marginTop: spacing.lg },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 48 },
  actions: { gap: spacing.sm, marginTop: spacing.lg },
  event: { paddingHorizontal: spacing.md, paddingVertical: 12, gap: 2 },
  eventTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
}));

