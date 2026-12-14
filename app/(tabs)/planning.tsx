import { ScenicBanner } from "@/src/ui/ScenicBanner";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TaskGroup } from "@/src/components/TaskGroup";
import { useData } from "@/src/data/store";
import { addDays, formatDayNum, formatDuration, formatLong, formatShort, formatWeekday, minutesOf, todayKey, weekStart } from "@/src/domain/dates";
import { AgendaItem, dayAgenda, dayProgress, taskState, tasksForDay } from "@/src/domain/selectors";
import { BLOCK_KIND_LABEL } from "@/src/domain/types";
import { blocksForDay, DayBlock, findConflicts, toHHMM } from "@/src/engine/availability";
import { kindColor } from "@/src/components/BlockRow";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, useTheme } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Card, EmptyState, SectionHeader } from "@/src/ui/Card";
import { Fab } from "@/src/ui/Fab";
import { TabHeader } from "@/src/ui/Headers";
import { IconButton } from "@/src/ui/IconButton";
import { radius, spacing } from "@/src/ui/tokens";

export default function Planning() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { tasks, projects, sessions, blocks } = useData();
  const today = todayKey();
  const [selected, setSelected] = useState(today);
  const [week, setWeek] = useState(weekStart(today));
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const dayTasks = useMemo(() => tasksForDay(tasks, selected, sessions), [tasks, selected, sessions]);
  const agenda = useMemo(() => dayAgenda(tasks, sessions, selected), [tasks, sessions, selected]);
  const dayBlocks = useMemo(() => blocksForDay(blocks, selected), [blocks, selected]);
  const untimed = agenda.filter((a) => !a.start).map((a) => a.task);
  const prog = dayProgress(dayTasks);
  const conflicts = useMemo(
    () => findConflicts(sessions.filter((x) => tasks.some((t) => t.id === x.taskId && t.status === "pending")), blocks, today),
    [sessions, blocks, tasks, today],
  );
  type Entry = { key: string; start: number; end: number; block?: DayBlock; item?: AgendaItem };
  const entries: Entry[] = useMemo(() => {
    const list: Entry[] = [
      ...dayBlocks.map((b) => ({ key: b.key, start: b.start, end: b.end, block: b })),
      ...agenda
        .filter((a) => a.start)
        .map((a) => ({ key: a.key, start: minutesOf(a.start as string), end: a.end ? minutesOf(a.end === "24:00" ? "23:59" : a.end) : 0, item: a })),
    ];
    return list.sort((a, b) => a.start - b.start || (a.block ? -1 : 1));
  }, [dayBlocks, agenda]);

  const shiftWeek = (n: number) => {
    const w = addDays(week, n * 7);
    setWeek(w);
    setSelected(n === 0 ? today : w);
  };

  return (
    <View style={s.root}>
      <View style={[s.top, { paddingTop: insets.top }]}>
        <TabHeader
          overline={`Semaine du ${formatShort(week)}`}
          title="Planning"
          right={
            <View style={s.weekNav}>
              <IconButton icon="chevron-left" label="Semaine précédente" onPress={() => shiftWeek(-1)} testID="planning-prev-week" />
              <IconButton icon="chevron-right" label="Semaine suivante" onPress={() => shiftWeek(1)} testID="planning-next-week" />
            </View>
          }
        />
        <ScenicBanner screen="planning" compact />
        <View style={s.days}>
          {days.map((d) => {
            const active = d === selected;
            const count = tasksForDay(tasks, d, sessions).filter((t) => t.status === "pending").length;
            return (
              <Pressable
                key={d}
                testID={`planning-day-${d}`}
                onPress={() => setSelected(d)}
                style={[s.day, active && { backgroundColor: colors.surfaceInverse }]}
              >
                <AppText variant="caption" style={{ color: active ? colors.onSurfaceInverse : colors.muted }}>
                  {formatWeekday(d)}
                </AppText>
                <AppText
                  variant="bodyStrong"
                  style={{ color: active ? colors.onSurfaceInverse : d === today ? colors.brandPrimary : colors.onSurface }}
                >
                  {formatDayNum(d)}
                </AppText>
                <View style={[s.dayDot, { backgroundColor: count ? (active ? colors.onSurfaceInverse : colors.brandPrimary) : "transparent" }]} />
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView testID="planning-scroll" contentContainerStyle={[s.content, { paddingBottom: bottomChrome + 96 }]}>
        <View style={s.summary}>
          <AppText variant="headline" style={s.capitalize} testID="planning-day-title">
            {formatLong(selected)}
          </AppText>
          <AppText variant="label" tone="muted" testID="planning-day-summary">
            {prog.total} tâche{prog.total > 1 ? "s" : ""} · {formatDuration(prog.totalMin)}
          </AppText>
        </View>

        <View style={s.tools}>
          <Button label="Planifier" icon="zap" compact onPress={() => router.push("/plan")} testID="planning-auto-button" style={s.flex} />
          <Button
            label="Ce jour"
            icon="edit-3"
            variant="secondary"
            compact
            onPress={() => router.push({ pathname: "/day-edit", params: { date: selected } })}
            testID="planning-edit-day-button"
            style={s.flex}
          />
          <IconButton icon="layers" label="Semaine type" onPress={() => router.push("/week")} testID="planning-week-button" filled />
        </View>

        {conflicts.length ? (
          <View style={s.alert} testID="planning-conflicts">
            <AppText variant="label" tone="warning">
              {conflicts.length} session{conflicts.length > 1 ? "s sont" : " est"} en conflit avec tes engagements ou hors de tes plages libres.
            </AppText>
            <Button
              label="Proposer une replanification"
              compact
              onPress={() => router.push({ pathname: "/plan", params: { ids: [...new Set(conflicts.map((c) => c.taskId))].join(","), from: "today" } })}
              testID="planning-replan-button"
            />
          </View>
        ) : null}

        {dayTasks.length === 0 && dayBlocks.length === 0 ? (
          <Card>
            <EmptyState
              testID="planning-empty"
              icon="calendar"
              title="Aucune tâche prévue"
              body="Planifie le travail de cette journée pour garder une vue claire de ta semaine."
              action={
                <Button
                  label="Planifier une tâche"
                  compact
                  onPress={() => router.push({ pathname: "/task-form", params: { date: selected } })}
                  testID="planning-empty-add-button"
                />
              }
            />
          </Card>
        ) : null}

        {entries.length ? (
          <View style={s.block}>
            <SectionHeader title="Déroulé" />
            <View testID="planning-timeline">
              {entries.map((en, i) => {
                const last = i === entries.length - 1;
                if (en.block) {
                  const b = en.block;
                  const kc = kindColor(colors, b.kind);
                  return (
                    <View key={en.key} style={s.tlRow}>
                      <View style={s.tlLeft}>
                        <AppText variant="label" tone="muted" style={s.tabular}>
                          {toHHMM(b.start)}
                        </AppText>
                        <AppText variant="caption" tone="muted" style={s.tabular}>
                          {toHHMM(b.end)}
                        </AppText>
                      </View>
                      <View style={s.tlRail}>
                        <View style={[s.tlSquare, { backgroundColor: kc }]} />
                        {!last ? <View style={s.tlLine} /> : null}
                      </View>
                      <View
                        testID={`planning-block-${en.key}`}
                        style={[s.blockCard, b.kind === "free" || b.kind === "flexible" ? { borderStyle: "dashed", borderColor: kc } : null]}
                      >
                        <AppText variant="label" numberOfLines={1}>
                          {b.title || BLOCK_KIND_LABEL[b.kind]}
                        </AppText>
                        <AppText variant="caption" tone="muted">
                          {BLOCK_KIND_LABEL[b.kind]}
                          {b.oneOff ? " · ponctuel" : ""}
                        </AppText>
                      </View>
                    </View>
                  );
                }
                const it = en.item as AgendaItem;
                const t = it.task;
                const st = taskState(t);
                const dot = st === "done" ? colors.success : st === "overdue" ? colors.error : st === "unconfirmed" ? colors.warning : colors.brandPrimary;
                return (
                  <View key={en.key} style={s.tlRow}>
                    <View style={s.tlLeft}>
                      <AppText variant="label" style={s.tabular}>
                        {it.start}
                      </AppText>
                      <AppText variant="caption" tone="muted" style={s.tabular}>
                        {it.end}
                      </AppText>
                    </View>
                    <View style={s.tlRail}>
                      <View style={[s.tlDot, { borderColor: dot, backgroundColor: st === "done" ? dot : colors.surface }]} />
                      {!last ? <View style={s.tlLine} /> : null}
                    </View>
                    <Pressable
                      testID={`planning-item-${en.key}`}
                      onPress={() => router.push({ pathname: "/task/[id]", params: { id: t.id } })}
                      style={({ pressed }) => [s.tlCard, pressed && { backgroundColor: colors.surfaceTertiary }]}
                    >
                      <AppText
                        variant="bodyStrong"
                        numberOfLines={2}
                        style={st === "done" ? { color: colors.muted, textDecorationLine: "line-through" } : undefined}
                      >
                        {t.title}
                      </AppText>
                      {t.projectId || it.parts > 1 ? (
                        <AppText variant="caption" tone="muted" numberOfLines={1}>
                          {[it.parts > 1 ? `Session ${it.part}/${it.parts}` : null, projects.find((p) => p.id === t.projectId)?.name]
                            .filter(Boolean)
                            .join(" · ")}
                        </AppText>
                      ) : null}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {untimed.length ? (
          <View style={s.block}>
            <SectionHeader title="Sans horaire" />
            <TaskGroup tasks={untimed} testID="planning-untimed" />
          </View>
        ) : null}
      </ScrollView>
      <Fab
        label="Planifier une tâche"
        onPress={() => router.push({ pathname: "/task-form", params: { date: selected } })}
        testID="planning-add-fab"
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  top: { backgroundColor: c.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.divider, paddingBottom: spacing.sm },
  weekNav: { flexDirection: "row" },
  days: { flexDirection: "row", paddingHorizontal: spacing.sm, gap: spacing.xs },
  day: { flex: 1, alignItems: "center", paddingVertical: spacing.sm, borderRadius: radius.md, gap: 2 },
  dayDot: { width: 4, height: 4, borderRadius: 2, marginTop: 2 },
  content: { padding: spacing.md },
  summary: { marginBottom: spacing.lg, gap: 2 },
  capitalize: { textTransform: "capitalize" },
  block: { marginBottom: spacing.lg },
  tlRow: { flexDirection: "row", minHeight: 72 },
  tlLeft: { width: 56, paddingTop: 2 },
  tabular: { fontVariant: ["tabular-nums"] },
  tlRail: { width: 20, alignItems: "center" },
  tlDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, marginTop: 5 },
  tlLine: { flex: 1, width: StyleSheet.hairlineWidth * 2, backgroundColor: c.borderStrong, marginVertical: 4 },
  tlCard: {
    flex: 1,
    marginLeft: spacing.sm,
    marginBottom: spacing.sm,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: c.surfaceSecondary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    gap: 2,
  },
  template: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: c.borderStrong,
  },
  tools: { flexDirection: "row", gap: spacing.sm, alignItems: "center", marginBottom: spacing.lg },
  alert: { padding: spacing.md, gap: spacing.sm, borderRadius: radius.md, backgroundColor: c.warningSoft, marginBottom: spacing.lg },
  tlSquare: { width: 8, height: 8, borderRadius: 2, marginTop: 6 },
  blockCard: {
    flex: 1,
    marginLeft: spacing.sm,
    marginBottom: spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: c.surfaceTertiary,
    borderWidth: 1,
    borderColor: c.surfaceTertiary,
  },
  flex: { flex: 1, gap: 2 },
}));
