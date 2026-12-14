import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useData } from "@/src/data/store";
import { formatDuration, formatLong, localDay, relativeDay, todayKey } from "@/src/domain/dates";
import { dayProgress, tasksForDay, unconfirmedTasks } from "@/src/domain/selectors";
import { POSTPONE_REASONS, Task } from "@/src/domain/types";
import { makeStyles, useTheme } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Card, Divider, EmptyState, SectionHeader } from "@/src/ui/Card";
import { Chip } from "@/src/ui/Chip";
import { Field } from "@/src/ui/Field";
import { StackHeader } from "@/src/ui/Headers";
import { useToast } from "@/src/ui/Toast";
import { radius, spacing } from "@/src/ui/tokens";

type Decision = { status: "missed"; reason: string | null; note: string };

export default function Review() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { tasks, sessions, events, startTask, finishTask, recordMissed, setSetting } = useData();
  const today = todayKey();
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [saving, setSaving] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const dayTasks = useMemo(() => tasksForDay(tasks, today, sessions), [tasks, today, sessions]);
  const prog = dayProgress(dayTasks);
  const done = dayTasks.filter((t) => t.status === "done");
  // Ongoing work must remain accessible even if it began on a previous day.
  const inProgress = useMemo(() => tasks.filter((t) => t.status === "in_progress"), [tasks]);
  const toConfirm = useMemo(() => {
    const list = [...dayTasks.filter((t) => t.status === "pending"), ...unconfirmedTasks(tasks, today)];
    const seen = new Set<string>();
    return list.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
  }, [dayTasks, tasks, today]);
  const postponedToday = events.filter((e) => (e.type === "postponed" || e.type === "missed") && localDay(e.createdAt) === today);

  const set = (id: string, d: Decision | null) =>
    setDecisions((prev) => {
      const n = { ...prev };
      if (d) n[id] = d;
      else delete n[id];
      return n;
    });

  const missing = Object.entries(decisions).some(([id, d]) => tasks.find((t) => t.id === id)?.status === "pending" && !d.reason);

  const changeLifecycle = async (task: Task) => {
    if (saving || activeTaskId !== null) return;
    setActiveTaskId(task.id);
    try {
      if (task.status === "pending") await startTask(task.id);
      else if (task.status === "in_progress") await finishTask(task.id);
      else return;
      // Clear any stale decision after a successful transition.
      set(task.id, null);
      toast(task.status === "pending" ? "Tâche commencée" : "Tâche terminée");
    } catch {
      toast("Impossible de modifier cette tâche", "error");
    } finally {
      setActiveTaskId(null);
    }
  };

  const submit = async () => {
    if (saving || activeTaskId !== null || missing) return;
    setSaving(true);
    try {
      const missed: Record<string, string> = {};
      for (const [id, d] of Object.entries(decisions)) {
        // Never mark started or completed work as missed based on a stale choice.
        if (tasks.find((t) => t.id === id)?.status !== "pending") continue;
        if (d.reason) {
          await recordMissed(id, d.reason, d.note.trim() || null);
          missed[id] = d.reason;
        }
      }
      await setSetting("last_review", today);
      const ids = Object.keys(missed);
      if (ids.length) {
        router.replace({ pathname: "/plan", params: { ids: ids.join(","), from: "tomorrow", reasons: JSON.stringify(missed) } });
      } else {
        toast("Bilan enregistré");
        router.back();
      }
    } catch {
      toast("Impossible d'enregistrer le bilan", "error");
    } finally {
      setSaving(false);
    }
  };

  const decidedCount = Object.keys(decisions).length;

  return (
    <View style={s.root}>
      <StackHeader title="Bilan du soir" testIDPrefix="review" />
      <KeyboardAwareScrollView bottomOffset={120} keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
        <AppText variant="overline" tone="muted" style={s.cap}>
          {formatLong(today)}
        </AppText>
        <View style={s.hero} testID="review-rate">
          <AppText variant="metric">{Math.round(prog.ratio * 100)} %</AppText>
          <AppText variant="body" tone="muted">
            {prog.done} sur {prog.total} tâche{prog.total > 1 ? "s" : ""} · {formatDuration(prog.doneMin)} estimées pour les tâches terminées
          </AppText>
        </View>

        <View style={s.kpis}>
          <Kpi label="Terminées" value={String(done.length)} color={colors.success} />
          <Kpi label="En cours" value={String(inProgress.length)} color={colors.brandPrimary} />
          <Kpi label="À confirmer" value={String(toConfirm.length)} color={colors.warning} />
          <Kpi label="Reportées" value={String(postponedToday.length)} color={colors.muted} />
        </View>

        {inProgress.length ? (
          <View style={s.block}>
            <SectionHeader title={`En cours · ${inProgress.length}`} />
            <AppText variant="caption" tone="muted" style={s.hint}>
              Ces tâches restent en cours tant que tu ne les termines pas explicitement.
            </AppText>
            <View style={s.list}>
              {inProgress.map((t) => (
                <View key={t.id} style={s.card} testID={`review-progress-${t.id}`}>
                  <AppText variant="bodyStrong" numberOfLines={2}>{t.title}</AppText>
                  <AppText variant="caption" tone="muted">{formatDuration(t.durationMin)} prévues</AppText>
                  <Button
                    label="Terminer"
                    onPress={() => void changeLifecycle(t)}
                    loading={activeTaskId === t.id}
                    disabled={saving || activeTaskId !== null}
                    compact
                    testID={`review-finish-${t.id}`}
                  />
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {toConfirm.length ? (
          <View style={s.block}>
            <SectionHeader title="À confirmer" />
            <AppText variant="caption" tone="muted" style={s.hint}>
              Commence une tâche pour enregistrer son travail, ou indique pourquoi elle n&apos;a pas été réalisée. Sans réponse, elle reste en attente.
            </AppText>
            <View style={s.list}>
              {toConfirm.map((t) => (
                <ConfirmCard
                  key={t.id}
                  task={t}
                  decision={decisions[t.id]}
                  onChange={(d) => set(t.id, d)}
                  onStart={() => void changeLifecycle(t)}
                  busy={saving || activeTaskId !== null}
                  starting={activeTaskId === t.id}
                  today={today}
                />
              ))}
            </View>
          </View>
        ) : (
          <Card style={s.block}>
            <EmptyState testID="review-all-done" icon="check-circle" title="Tout est confirmé" body="Aucune tâche du jour n'attend de réponse." />
          </Card>
        )}

        {done.length ? (
          <View style={s.block}>
            <SectionHeader title={`Terminées · ${done.length}`} />
            <Card testID="review-done-list">
              {done.map((t, i) => (
                <View key={t.id}>
                  {i > 0 ? <Divider inset={spacing.md} /> : null}
                  <View style={s.simpleRow}>
                    <AppText variant="body" style={s.flex} numberOfLines={1}>
                      {t.title}
                    </AppText>
                    <AppText variant="caption" tone="muted">
                      {formatDuration(t.durationMin)}
                    </AppText>
                  </View>
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        {postponedToday.length ? (
          <View style={s.block}>
            <SectionHeader title="Reportées aujourd'hui" />
            <Card testID="review-postponed-list">
              {postponedToday.map((e, i) => (
                <View key={e.id}>
                  {i > 0 ? <Divider inset={spacing.md} /> : null}
                  <View style={s.simpleRow}>
                    <AppText variant="body" style={s.flex} numberOfLines={1}>
                      {tasks.find((t) => t.id === e.taskId)?.title ?? "Tâche"}
                    </AppText>
                    <AppText variant="caption" tone="muted">
                      {e.reason}
                    </AppText>
                  </View>
                </View>
              ))}
            </Card>
          </View>
        ) : null}
      </KeyboardAwareScrollView>
      <KeyboardStickyView offset={{ opened: insets.bottom - spacing.sm }}>
        <View style={[s.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Button
            label={missing ? "Indique une raison pour chaque tâche non terminée" : decidedCount ? "Valider le bilan" : "Terminer le bilan"}
            onPress={submit}
            disabled={missing || activeTaskId !== null}
            loading={saving}
            testID="review-submit-button"
          />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

function ConfirmCard({ task, decision, onChange, onStart, busy, starting, today }: {
  task: Task;
  decision?: Decision;
  onChange: (d: Decision | null) => void;
  onStart: () => void;
  busy: boolean;
  starting: boolean;
  today: string;
}) {
  const s = useStyles();
  return (
    <View style={s.card} testID={`review-item-${task.id}`}>
      <AppText variant="bodyStrong" numberOfLines={2}>
        {task.title}
      </AppText>
      <AppText variant="caption" tone="muted">
        {task.scheduledDate && task.scheduledDate !== today ? `${relativeDay(task.scheduledDate)} · ` : ""}
        {formatDuration(task.durationMin)}
      </AppText>
      <View style={s.choiceRow}>
        <View style={s.flex}>
          <Button
            label="Commencer"
            onPress={onStart}
            disabled={busy}
            loading={starting}
            compact
            testID={`review-start-${task.id}`}
          />
        </View>
        <Chip
          label="Non terminée"
          selected={decision?.status === "missed"}
          onPress={() => onChange(decision?.status === "missed" ? null : { status: "missed", reason: null, note: "" })}
          testID={`review-missed-${task.id}`}
        />
      </View>
      {decision?.status === "missed" ? (
        <View style={s.missed}>
          <View style={s.reasons}>
            {POSTPONE_REASONS.map((r, i) => (
              <Chip
                key={r}
                label={r}
                selected={decision.reason === r}
                onPress={() => onChange({ ...decision, reason: r })}
                testID={`review-reason-${task.id}-${i}`}
              />
            ))}
          </View>
          <Field
            testID={`review-note-${task.id}`}
            placeholder="Précision (facultatif)"
            value={decision.note}
            onChangeText={(note) => onChange({ ...decision, note })}
            maxLength={300}
          />
        </View>
      ) : null}
    </View>
  );
}

function Kpi({ label, value, color }: { label: string; value: string; color: string }) {
  const s = useStyles();
  return (
    <View style={s.kpi}>
      <AppText variant="headline" style={{ color }}>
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
  content: { padding: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.xl },
  cap: { textTransform: "uppercase" },
  hero: { marginTop: spacing.xs, marginBottom: spacing.lg },
  kpis: {
    flexDirection: "row",
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    marginBottom: spacing.lg,
  },
  kpi: { flex: 1, padding: spacing.md, gap: 2 },
  block: { marginBottom: spacing.lg },
  hint: { marginBottom: spacing.sm },
  list: { gap: spacing.sm },
  card: {
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  choiceRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  missed: { marginTop: spacing.sm, gap: spacing.sm },
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  simpleRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 48 },
  flex: { flex: 1 },
  footer: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.divider },
}));
