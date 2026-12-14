import { ScenicBanner } from "@/src/ui/ScenicBanner";
import { useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { disciplineMessage, greeting } from "@/src/assistant/discipline";
import { TaskGroup } from "@/src/components/TaskGroup";
import { haptic, importanceColor, StatusTag } from "@/src/components/TaskRow";
import { useData } from "@/src/data/store";
import { formatDuration, formatLong, minutesOf, nowMinutes, relativeDay, todayKey } from "@/src/domain/dates";
import { byPriority, dayAgenda, dayProgress, nextItem, overdueTasks, taskState, tasksForDay, upcomingDeadlines } from "@/src/domain/selectors";
import { blocksForDay, findConflicts, freeWindows, len } from "@/src/engine/availability";
import { IMPORTANCE_LABEL } from "@/src/domain/types";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, useTheme } from "@/src/theme";
import { AppText, Feather } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Card, Divider, EmptyState, SectionHeader } from "@/src/ui/Card";
import { IconButton } from "@/src/ui/IconButton";
import { ProgressBar } from "@/src/ui/ProgressBar";
import { useToast } from "@/src/ui/Toast";
import { fonts, radius, spacing } from "@/src/ui/tokens";

export default function Home() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { tasks, projects, sessions, blocks, setting, createTask, startTask, finishTask, toggleComplete } = useData();
  const actionBusyRef = useRef(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [quick, setQuick] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const today = todayKey();

  const agenda = useMemo(() => dayAgenda(tasks, sessions, today), [tasks, sessions, today]);
  const todays = useMemo(() => tasksForDay(tasks, today, sessions), [tasks, today, sessions]);
  const progress = dayProgress(todays);
  // A task already started must remain the primary action even if its planned
  // day has passed. A planned session is not proof of task completion.
  const ongoing = useMemo(() => tasks.filter((t) => t.status === "in_progress").sort(byPriority)[0], [tasks]);
  const nextIt = ongoing
    ? (agenda.find((item) => item.task.id === ongoing.id) ?? {
        key: `ongoing-${ongoing.id}`, task: ongoing, start: null, end: null, part: 1, parts: 1,
      })
    : nextItem(agenda);
  const next = nextIt?.task ?? null;
  const overdue = useMemo(() => overdueTasks(tasks), [tasks]);
  const deadlines = useMemo(() => upcomingDeadlines(tasks, 7).slice(0, 4), [tasks]);
  const message = useMemo(() => {
    const now = nowMinutes();
    const hasFree = blocksForDay(blocks, today).some((b) => b.kind === "free");
    const availableMin = hasFree
      ? len(freeWindows(blocks, today, [], Number(setting("buffer_min")), now))
      : Math.max(0, minutesOf(setting("day_end")) - now);
    const conflicts = findConflicts(sessions.filter((x) => tasks.some((t) => t.id === x.taskId && t.status === "pending")), blocks, today).length;
    return disciplineMessage(tasks, { sessions, availableMin, conflicts });
  }, [tasks, sessions, blocks, setting, today]);
  const showReview = new Date().getHours() >= 18 && setting("last_review") !== today && todays.length > 0;
  const toneColor = { neutral: colors.brandPrimary, warning: colors.warning, critical: colors.error, positive: colors.success }[
    message.tone
  ];
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const addQuick = async () => {
    const title = quick.trim();
    if (!title) return;
    try {
      await createTask({
        title: title.slice(0, 120),
        description: null,
        importance: "medium",
        durationMin: 30,
        deadline: null,
        projectId: null,
        dependsOn: null,
        scheduledDate: today,
        preferredTime: null,
      });
      setQuick("");
      haptic();
      toast("Ajoutée à aujourd'hui");
    } catch {
      toast("Impossible d'enregistrer la tâche", "error");
    }
  };

  const openTask = (id: string) => router.push({ pathname: "/task/[id]", params: { id } });

  const onNextAction = async () => {
    if (!next || actionBusyRef.current) return;
    actionBusyRef.current = true;
    setActionBusy(true);
    try {
      if (next.status === "pending") {
        await startTask(next.id);
        toast("Tâche commencée");
      } else if (next.status === "in_progress") {
        await finishTask(next.id);
        toast("Tâche terminée");
      } else {
        // Defensive fallback: nextItem normally returns only pending or in_progress.
        await toggleComplete(next.id);
        toast("Tâche rouverte");
      }
      haptic();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Impossible de modifier la tâche", "error");
    } finally {
      actionBusyRef.current = false;
      setActionBusy(false);
    }
  };

  return (
    <View style={s.root}>
      <KeyboardAwareScrollView
        testID="home-scroll"
        bottomOffset={spacing.lg}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingTop: insets.top + spacing.md, paddingBottom: bottomChrome + spacing.xl }]}
      >
        <View style={s.header}>
          <View style={s.flex}>
            <AppText variant="overline" tone="muted" testID="home-date">
              {formatLong(today)}
            </AppText>
            <AppText variant="title" style={s.greeting} testID="home-greeting">
              {greeting(setting("user_name"))}
            </AppText>
          </View>
          <IconButton icon="settings" label="Réglages" onPress={() => router.push("/settings")} testID="home-settings-button" filled />
        </View>

        <View style={s.brandHeader}>
          <View style={s.brandMark}><AppText variant="headline" style={s.brandLetter}>S</AppText></View>
          <View style={s.flex}>
            <AppText variant="headline">SHINZO</AppText>
            <AppText variant="caption" tone="muted">Discipline · Organisation · Progression</AppText>
            <AppText variant="caption" tone="muted" style={{ fontSize: 10, opacity: 0.65 }}>Une création de Gad Cirhuza</AppText>
          </View>
        </View>

        <ScenicBanner screen="home" />

        <View style={s.assistant} testID="assistant-message">
          <View style={[s.assistantBar, { backgroundColor: toneColor }]} />
          <View style={s.flex}>
            <AppText variant="overline" style={{ color: toneColor }}>
              Votre cap du jour
            </AppText>
            <AppText variant="body" style={s.assistantText}>
              {message.text}
            </AppText>
          </View>
        </View>

        <View style={[s.block, s.progressCard]} testID="today-progress">
          <View style={s.progressRow}>
            <View>
              <AppText variant="overline" tone="muted">
                Aujourd'hui
              </AppText>
              <View style={s.metricRow}>
                <AppText variant="metric" testID="today-progress-count">
                  {progress.done}
                </AppText>
                <AppText variant="headline" tone="muted" style={s.metricOf}>
                  / {progress.total} tâche{progress.total > 1 ? "s" : ""}
                </AppText>
              </View>
            </View>
            <View style={s.progressSide}>
              <AppText variant="headline">{Math.round(progress.ratio * 100)} %</AppText>
              <AppText variant="caption" tone="muted">
                {progress.remainingMin > 0 ? `${formatDuration(progress.remainingMin)} restantes` : "Rien en attente"}
              </AppText>
            </View>
          </View>
          <ProgressBar value={progress.ratio} color={progress.total && progress.ratio === 1 ? colors.success : undefined} />
        </View>

        <View style={s.block}>
          <SectionHeader title={nextIt?.start ? "Maintenant / ensuite" : "Priorité du jour"} action="Toutes les tâches" onAction={() => router.push("/(tabs)/tasks")} />
          {next ? (
            <Pressable testID="next-task-card" onPress={() => openTask(next.id)} style={({ pressed }) => [s.nextCard, pressed && s.pressed]}>
              <View style={s.nextTop}>
                <AppText variant="label" style={{ color: importanceColor(colors, next.importance) }}>
                  {IMPORTANCE_LABEL[next.importance]}
                </AppText>
                <AppText variant="label" tone="muted">
                  {[
                    next.status === "in_progress" ? "En cours" : next.status === "done" ? "Terminée" : null,
                    nextIt?.start ? `${nextIt.start}–${nextIt.end}` : null,
                    nextIt && nextIt.parts > 1 ? `Session ${nextIt.part}/${nextIt.parts}` : formatDuration(next.durationMin),
                  ]
                    .filter(Boolean)
                    .join("  ·  ")}
                </AppText>
              </View>
              <AppText variant="headline" style={s.nextTitle} numberOfLines={2}>
                {next.title}
              </AppText>
              {next.projectId ? (
                <AppText variant="caption" tone="muted">
                  {projects.find((p) => p.id === next.projectId)?.name}
                </AppText>
              ) : null}
              <View style={s.nextActions}>
                <Button
                  label={next.status === "pending" ? "Commencer" : next.status === "in_progress" ? "Terminer" : "Rouvrir"}
                  icon={next.status === "pending" ? "play" : next.status === "in_progress" ? "check" : "rotate-ccw"}
                  compact
                  onPress={onNextAction}
                  loading={actionBusy}
                  testID="next-task-complete-button"
                  style={s.flex}
                />
                {next.status === "pending" ? (
                  <Button
                    label="Reporter"
                    variant="secondary"
                    compact
                    disabled={actionBusy}
                    onPress={() => router.push({ pathname: "/postpone", params: { id: next.id } })}
                    testID="next-task-postpone-button"
                    style={s.flex}
                  />
                ) : (
                  <Button
                    label="Détails"
                    variant="secondary"
                    compact
                    disabled={actionBusy}
                    onPress={() => openTask(next.id)}
                    testID="next-task-details-button"
                    style={s.flex}
                  />
                )}
              </View>
            </Pressable>
          ) : (
            <Card>
              <EmptyState
                testID="home-empty-today"
                icon="sun"
                title={progress.total ? "Journée terminée" : "Journée libre"}
                body={progress.total ? "Toutes les tâches prévues sont faites." : "Ajoute la première tâche de la journée ci-dessous."}
              />
            </Card>
          )}
        </View>

        <Pressable
          testID="home-create-toggle"
          accessibilityRole="button"
          accessibilityState={{ expanded: showCreate }}
          onPress={() => setShowCreate((current) => !current)}
          style={({ pressed }) => [s.createButton, pressed && s.pressed]}
        >
          <Feather name={showCreate ? "x" : "plus"} size={20} color={colors.onSurface} />
          <AppText variant="bodyStrong" style={s.flex}>{showCreate ? "Fermer la création" : "Ajouter"}</AppText>
          <Feather name={showCreate ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
        </Pressable>
        {showCreate ? (
          <View style={s.createPanel} testID="home-create-panel">
            <View style={s.quick}>
              <Feather name="edit-3" size={17} color={colors.muted} />
              <TextInput
                testID="quick-add-input"
                value={quick}
                onChangeText={setQuick}
                placeholder="Tâche rapide pour aujourd'hui"
                placeholderTextColor={colors.muted}
                selectionColor={colors.brandPrimary}
                style={[s.quickInput, { color: colors.onSurface }]}
                returnKeyType="done"
                maxLength={120}
                onSubmitEditing={addQuick}
              />
              {quick.trim() ? (
                <IconButton icon="arrow-up" label="Ajouter" tone="brand" onPress={addQuick} testID="quick-add-submit-button" />
              ) : (
                <IconButton icon="sliders" label="Création détaillée" tone="muted" onPress={() => router.push({ pathname: "/task-form", params: { date: today } })} testID="quick-add-details-button" />
              )}
            </View>
            <View style={s.createActions}>
              <Button label="Tâche" compact variant="secondary" onPress={() => router.push({ pathname: "/task-form", params: { date: today } })} />
              <Button label="Événement" compact variant="secondary" onPress={() => router.push("/block-form")} />
              <Button label="Projet" compact variant="secondary" onPress={() => router.push("/project-form")} />
            </View>
          </View>
        ) : null}

        {showReview ? (
          <Pressable testID="home-review-card" onPress={() => router.push("/review")} style={({ pressed }) => [s.review, pressed && s.pressed]}>
            <Feather name="moon" size={18} color={colors.brandPrimary} />
            <View style={s.flex}>
              <AppText variant="bodyStrong">Bilan du soir</AppText>
              <AppText variant="caption" tone="muted">
                Confirme ce qui est fait et replanifie le reste.
              </AppText>
            </View>
            <Feather name="chevron-right" size={18} color={colors.muted} />
          </Pressable>
        ) : null}

        <Pressable
          testID="home-toggle-details"
          accessibilityRole="button"
          accessibilityState={{ expanded: showDetails }}
          onPress={() => setShowDetails((previous) => !previous)}
          style={({ pressed }) => [s.detailsToggle, pressed && s.pressed]}
        >
          <View style={s.flex}>
            <AppText variant="bodyStrong">{showDetails ? "Masquer les détails" : "Voir le reste de ma journée"}</AppText>
            <AppText variant="caption" tone="muted">Planning et échéances à venir</AppText>
          </View>
          <Feather name={showDetails ? "chevron-up" : "chevron-down"} size={20} color={colors.brandPrimary} />
        </Pressable>

        {showDetails && todays.length ? (
          <View style={s.block}>
            <SectionHeader title="Déroulé du jour" action="Planning" onAction={() => router.push("/(tabs)/planning")} testID="home-open-planning" />
            <Card testID="today-timeline">
              {agenda.slice(0, 6).map((it, i) => {
                const t = it.task;
                const st = taskState(t);
                return (
                  <View key={it.key}>
                    {i > 0 ? <Divider inset={72} /> : null}
                    <Pressable testID={`timeline-item-${it.key}`} onPress={() => openTask(t.id)} style={s.tlRow}>
                      <AppText variant="label" tone="muted" style={s.tlTime}>
                        {it.start ?? "—"}
                      </AppText>
                      <View
                        style={[
                          s.tlDot,
                          { backgroundColor: st === "done" ? colors.success : st === "in_progress" ? colors.brandPrimary : st === "overdue" ? colors.error : colors.borderStrong },
                        ]}
                      />
                      <AppText
                        variant="body"
                        numberOfLines={1}
                        style={[s.flex, st === "done" && { color: colors.muted, textDecorationLine: "line-through" }]}
                      >
                        {t.title}
                      </AppText>
                      <AppText variant="caption" tone="muted">
                        {formatDuration(t.durationMin)}
                      </AppText>
                    </Pressable>
                  </View>
                );
              })}
            </Card>
          </View>
        ) : null}

        {overdue.length ? (
          <View style={s.block}>
            <SectionHeader title={`En retard · ${overdue.length}`} />
            <TaskGroup tasks={overdue.slice(0, 5)} showDay testID="home-overdue-list" />
          </View>
        ) : null}

        {showDetails ? <View style={s.block}>
          <SectionHeader title="Échéances · 7 jours" action="Toutes" onAction={() => router.push("/(tabs)/tasks")} testID="home-open-tasks" />
          {deadlines.length ? (
            <Card testID="home-deadlines">
              {deadlines.map((t, i) => (
                <View key={t.id}>
                  {i > 0 ? <Divider inset={spacing.md} /> : null}
                  <Pressable testID={`deadline-item-${t.id}`} onPress={() => openTask(t.id)} style={s.dlRow}>
                    <View style={s.flex}>
                      <AppText variant="bodyStrong" numberOfLines={1}>
                        {t.title}
                      </AppText>
                      <AppText variant="caption" tone="muted">
                        {IMPORTANCE_LABEL[t.importance]} · {formatDuration(t.durationMin)}
                      </AppText>
                    </View>
                    <StatusTag
                      label={relativeDay(t.deadline as string)}
                      color={t.deadline === today ? colors.warning : colors.muted}
                    />
                  </Pressable>
                </View>
              ))}
            </Card>
          ) : (
            <AppText variant="body" tone="muted" testID="home-no-deadlines">
              Aucune échéance dans les sept prochains jours.
            </AppText>
          )}
        </View> : null}
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  header: { flexDirection: "row", alignItems: "flex-start", marginBottom: spacing.md },
  brandHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.lg },
  brandMark: { width: 38, height: 38, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: c.brandTertiary },
  brandLetter: { color: c.brandPrimary, fontSize: 24 },
  progressCard: { backgroundColor: c.surfaceSecondary, padding: spacing.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border },
  createButton: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: c.surfaceSecondary, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm },
  createPanel: { marginBottom: spacing.lg, gap: spacing.sm },
  createActions: { flexDirection: "row", gap: spacing.sm, justifyContent: "space-between" },
  flex: { flex: 1 },
  greeting: { marginTop: spacing.xs },
  assistant: {
    flexDirection: "row",
    gap: spacing.md,
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  assistantBar: { width: 3, borderRadius: 2 },
  assistantText: { marginTop: spacing.xs },
  block: { marginBottom: spacing.lg, gap: spacing.sm },
  detailsToggle: { flexDirection: "row", alignItems: "center", backgroundColor: c.surfaceSecondary, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.lg },
  progressRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: spacing.xs },
  metricRow: { flexDirection: "row", alignItems: "baseline", gap: spacing.sm },
  metricOf: { marginBottom: 6 },
  progressSide: { alignItems: "flex-end", paddingBottom: 6 },
  nextCard: {
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    padding: spacing.md,
  },
  pressed: { opacity: 0.9 },
  nextTop: { flexDirection: "row", justifyContent: "space-between" },
  nextTitle: { marginTop: spacing.sm, marginBottom: spacing.xs, fontSize: 19, lineHeight: 25 },
  nextActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  quick: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.border,
    borderStyle: "dashed",
    marginBottom: spacing.lg,
  },
  quickInput: { flex: 1, minHeight: 44, fontFamily: fonts.regular, fontSize: 15, paddingHorizontal: spacing.sm, paddingVertical: 12 },
  tlRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, minHeight: 48 },
  review: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: c.brandTertiary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.brandSecondary,
  },
  tlTime: { width: 40, fontVariant: ["tabular-nums"] },
  tlDot: { width: 8, height: 8, borderRadius: 4, marginRight: spacing.xs },
  dlRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 12 },
}));
