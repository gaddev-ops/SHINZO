import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TaskGroup } from "@/src/components/TaskGroup";
import { useData } from "@/src/data/store";
import { formatDuration, formatShort, todayKey } from "@/src/domain/dates";
import { byPriority, projectProgress } from "@/src/domain/selectors";
import { makeStyles, useTheme } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Card, EmptyState, SectionHeader } from "@/src/ui/Card";
import { ConfirmSheet } from "@/src/ui/ConfirmSheet";
import { StackHeader } from "@/src/ui/Headers";
import { IconButton } from "@/src/ui/IconButton";
import { ProgressBar } from "@/src/ui/ProgressBar";
import { useToast } from "@/src/ui/Toast";
import { radius, spacing } from "@/src/ui/tokens";

export default function ProjectDetail() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { projects, tasks, deleteProject } = useData();
  const [confirm, setConfirm] = useState(false);
  const project = projects.find((p) => p.id === id);
  const today = todayKey();

  const prog = useMemo(() => (project ? projectProgress(project, tasks) : null), [project, tasks]);

  if (!project || !prog) {
    return (
      <View style={s.root}>
        <StackHeader testIDPrefix="project-detail" />
        <EmptyState testID="project-not-found" icon="alert-circle" title="Projet introuvable" body="Il a peut-être été supprimé." />
      </View>
    );
  }

  const pending = prog.tasks.filter((t) => t.status === "pending");
  const sessions = pending
    .filter((t) => t.scheduledDate && t.scheduledDate >= today)
    .sort((a, b) => (a.scheduledDate as string).localeCompare(b.scheduledDate as string) || (a.preferredTime ?? "").localeCompare(b.preferredTime ?? ""));
  const others = pending.filter((t) => !sessions.includes(t)).sort(byPriority);
  const done = prog.tasks.filter((t) => t.status === "done");
  const daysLabel =
    prog.daysLeft === null ? "—" : prog.daysLeft < 0 ? `Dépassée de ${-prog.daysLeft} j` : prog.daysLeft === 0 ? "Aujourd'hui" : `${prog.daysLeft} j`;

  return (
    <View style={s.root}>
      <StackHeader
        testIDPrefix="project-detail"
        right={
          <>
            <IconButton icon="edit-2" label="Modifier" onPress={() => router.push({ pathname: "/project-form", params: { id: project.id } })} testID="project-detail-edit-button" />
            <IconButton icon="trash-2" label="Supprimer" tone="error" onPress={() => setConfirm(true)} testID="project-detail-delete-button" />
          </>
        }
      />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        <AppText variant="overline" tone="muted">
          Projet
        </AppText>
        <AppText variant="title" style={s.title} testID="project-detail-name">
          {project.name}
        </AppText>
        {project.description ? (
          <AppText variant="body" tone="muted" style={s.desc}>
            {project.description}
          </AppText>
        ) : null}

        <View style={s.progress} testID="project-detail-progress">
          <View style={s.progressTop}>
            <AppText variant="metric">{Math.round(prog.ratio * 100)} %</AppText>
            <AppText variant="label" tone="muted">
              {prog.done}/{prog.total} tâche{prog.total > 1 ? "s" : ""}
            </AppText>
          </View>
          <ProgressBar value={prog.ratio} color={prog.total && prog.done === prog.total ? colors.success : undefined} />
        </View>

        <View style={s.kpis}>
          <Kpi label="Temps restant" value={formatDuration(prog.remainingMin)} />
          <Kpi label="Échéance" value={project.deadline ? formatShort(project.deadline) : "—"} />
          <Kpi label="Délai" value={daysLabel} danger={prog.daysLeft !== null && prog.daysLeft < 0 && pending.length > 0} />
        </View>

        <Button
          label="Ajouter une tâche"
          icon="plus"
          variant="secondary"
          onPress={() => router.push({ pathname: "/task-form", params: { projectId: project.id } })}
          testID="project-detail-add-task-button"
          style={s.block}
        />

        {sessions.length ? (
          <View style={s.block}>
            <SectionHeader title="Sessions planifiées" />
            <TaskGroup tasks={sessions} showDay testID="project-sessions" />
          </View>
        ) : null}
        {others.length ? (
          <View style={s.block}>
            <SectionHeader title="À organiser" />
            <TaskGroup tasks={others} showDay testID="project-unplanned" />
          </View>
        ) : null}
        {done.length ? (
          <View style={s.block}>
            <SectionHeader title={`Terminées · ${done.length}`} />
            <TaskGroup tasks={done} testID="project-done" />
          </View>
        ) : null}
        {!prog.total ? (
          <Card style={s.block}>
            <EmptyState
              testID="project-empty"
              icon="list"
              title="Aucune tâche"
              body="Découpe ce projet en tâches concrètes, chacune avec une durée réaliste."
            />
          </Card>
        ) : null}
      </ScrollView>

      <ConfirmSheet
        visible={confirm}
        onClose={() => setConfirm(false)}
        title="Supprimer ce projet ?"
        message={prog.total ? `Il contient ${prog.total} tâche${prog.total > 1 ? "s" : ""}. Choisis ce qu'elles deviennent.` : "Cette action est définitive."}
        actions={[
          {
            label: prog.total ? "Supprimer et conserver les tâches" : "Supprimer le projet",
            variant: prog.total ? "secondary" : "danger",
            testID: "confirm-delete-project-keep-tasks",
            onPress: async () => {
              setConfirm(false);
              await deleteProject(project.id, false);
              toast("Projet supprimé");
              router.back();
            },
          },
          ...(prog.total
            ? [
                {
                  label: "Supprimer avec ses tâches",
                  variant: "danger" as const,
                  testID: "confirm-delete-project-with-tasks",
                  onPress: async () => {
                    setConfirm(false);
                    await deleteProject(project.id, true);
                    toast("Projet et tâches supprimés");
                    router.back();
                  },
                },
              ]
            : []),
        ]}
      />
    </View>
  );
}

function Kpi({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  const s = useStyles();
  return (
    <View style={s.kpi}>
      <AppText variant="bodyStrong" tone={danger ? "error" : "default"} numberOfLines={1}>
        {value}
      </AppText>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, paddingTop: spacing.lg },
  title: { marginTop: spacing.xs },
  desc: { marginTop: spacing.sm },
  progress: { marginTop: spacing.lg, gap: spacing.sm },
  progressTop: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  kpis: {
    flexDirection: "row",
    marginTop: spacing.lg,
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
  },
  kpi: { flex: 1, padding: spacing.md, gap: 2, borderRightWidth: StyleSheet.hairlineWidth, borderColor: c.divider },
  block: { marginTop: spacing.lg },
}));
