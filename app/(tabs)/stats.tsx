import { ScenicBanner } from "@/src/ui/ScenicBanner";
import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useData } from "@/src/data/store";
import { addDays, formatDuration, formatShort, formatWeekday, todayKey, weekStart } from "@/src/domain/dates";
import { completionRate, dailyStats, projectProgress } from "@/src/domain/selectors";
import { workStatsByDay } from "@/src/domain/workStats";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, useTheme } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Card, Divider, EmptyState, SectionHeader } from "@/src/ui/Card";
import { TabHeader } from "@/src/ui/Headers";
import { ProgressBar } from "@/src/ui/ProgressBar";
import { radius, spacing } from "@/src/ui/tokens";

const pct = (r: number | null) => (r === null ? "—" : `${Math.round(r * 100)} %`);

export default function Stats() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { tasks, events, projects, sessions } = useData();
  const today = todayKey();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const data = useMemo(() => {
    const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const daily = dailyStats(tasks, events, last7);
    const workDaily = workStatsByDay(tasks, last7, sessions);
    const trackedActualMin = workDaily.reduce((sum, d) => sum + d.actualMin, 0);
    const trackedEstimatedMin = workDaily.reduce((sum, d) => sum + d.estimatedMin, 0);
    const started = workDaily.reduce((sum, d) => sum + d.started, 0);
    const lateStarts = workDaily.reduce((sum, d) => sum + d.lateStarts, 0);
    const inProgress = tasks.filter((t) => t.status === "in_progress").length;
    const maxWorkMin = Math.max(1, ...workDaily.map((d) => d.actualMin));
    const ws = weekStart(today);
    const week = completionRate(tasks, ws, today);
    const todayRate = completionRate(tasks, today, today);
    const done = daily.reduce((a, d) => a + d.done, 0);
    const postponed = daily.reduce((a, d) => a + d.postponed, 0);
    const plannedMin = daily.reduce((a, d) => a + d.plannedMin, 0);
    const doneMin = daily.reduce((a, d) => a + d.doneMin, 0);
    const maxMin = Math.max(60, ...daily.map((d) => Math.max(d.plannedMin, d.doneMin)));
    const weeks = Array.from({ length: 4 }, (_, i) => {
      const from = addDays(ws, (i - 3) * 7);
      const to = addDays(from, 6);
      return { from, ...completionRate(tasks, from, to < today ? to : today) };
    });
    return { daily, workDaily, trackedActualMin, trackedEstimatedMin, started, lateStarts, inProgress, maxWorkMin, week, todayRate, done, postponed, plannedMin, doneMin, maxMin, weeks };
  }, [tasks, events, sessions, today]);

  const hasData = tasks.length > 0;

  return (
    <View style={s.root}>
      <View style={{ paddingTop: insets.top }}>
        <TabHeader overline="Données locales" title="Statistiques" />
        <ScenicBanner screen="stats" compact />
      </View>
      <ScrollView testID="stats-scroll" contentContainerStyle={[s.content, { paddingBottom: bottomChrome + spacing.xl }]}>
        {!hasData ? (
          <Card>
            <EmptyState
              testID="stats-empty"
              icon="bar-chart-2"
              title="Pas encore de données"
              body="Les statistiques se construisent à partir de tes tâches planifiées, terminées et reportées."
            />
          </Card>
        ) : (
          <>
            <View style={s.hero} testID="stats-week-rate">
              <AppText variant="overline" tone="muted">
                Taux de réalisation · semaine en cours
              </AppText>
              <AppText variant="metric">{pct(data.week.rate)}</AppText>
              <AppText variant="caption" tone="muted">
                {data.week.done} sur {data.week.planned} tâche{data.week.planned > 1 ? "s" : ""} planifiée{data.week.planned > 1 ? "s" : ""} · aujourd&apos;hui {pct(data.todayRate.rate)}
              </AppText>
            </View>

            <View style={s.kpis}>
              <Kpi label="Terminées" value={String(data.done)} testID="stats-kpi-done" />
              <Kpi label="Reportées" value={String(data.postponed)} testID="stats-kpi-postponed" tone={data.postponed > data.done ? "warning" : undefined} />
              <Kpi label="Durée estimée terminée" value={formatDuration(data.doneMin)} testID="stats-kpi-time" />
            </View>

            <View style={s.block}>
              <SectionHeader title="Travail réellement effectué · 7 jours" />
              <Card style={s.chartCard} testID="stats-actual-work">
                <View style={s.kpisCompact}>
                  <View style={s.workMetric}>
                    <AppText variant="headline">{formatDuration(data.trackedActualMin)}</AppText>
                    <AppText variant="caption" tone="muted">Temps réel</AppText>
                  </View>
                  <View style={s.workMetric}>
                    <AppText variant="headline">{formatDuration(data.trackedEstimatedMin)}</AppText>
                    <AppText variant="caption" tone="muted">Prévu pour ces tâches</AppText>
                  </View>
                </View>
                <View style={s.kpisCompact}>
                  <View style={s.workMetric}>
                    <AppText variant="bodyStrong">{data.started}</AppText>
                    <AppText variant="caption" tone="muted">Démarrages</AppText>
                  </View>
                  <View style={s.workMetric}>
                    <AppText variant="bodyStrong">{data.inProgress}</AppText>
                    <AppText variant="caption" tone="muted">En cours maintenant</AppText>
                  </View>
                  <View style={s.workMetric}>
                    <AppText variant="bodyStrong">{data.lateStarts}</AppText>
                    <AppText variant="caption" tone="muted">Départs en retard</AppText>
                  </View>
                </View>
                <View style={s.chart}>
                  {data.workDaily.map((d) => (
                    <View key={d.day} style={s.col}>
                      <View style={s.colBars}>
                        <View style={[s.bar, { height: `${(d.actualMin / data.maxWorkMin) * 100}%`, backgroundColor: colors.brandPrimary }]} />
                      </View>
                      <AppText variant="caption" tone={d.day === today ? "default" : "muted"}>
                        {formatWeekday(d.day).slice(0, 2)}
                      </AppText>
                    </View>
                  ))}
                </View>
                <AppText variant="caption" tone="muted" style={s.note}>
                  Le temps réel est mesuré entre « Commencer » et « Terminer » et compté au jour de fin.
                  Les anciennes tâches sans heure de début ne sont pas comptées. Les tâches en cours
                  ne contribuent pas encore au total. Les retards nécessitent une date et une heure prévues (manuelles ou planifiées).
                </AppText>
              </Card>
            </View>

            <View style={s.block}>
              <SectionHeader title="Prévu / réalisé · 7 derniers jours" />
              <Card style={s.chartCard} testID="stats-daily-chart">
                <View style={s.chart}>
                  {data.daily.map((d) => (
                    <View key={d.day} style={s.col}>
                      <View style={s.colBars}>
                        <View style={[s.bar, { height: `${(d.plannedMin / data.maxMin) * 100}%`, backgroundColor: colors.surfaceTertiary }]} />
                        <View style={[s.bar, { height: `${(d.doneMin / data.maxMin) * 100}%`, backgroundColor: colors.brandPrimary }]} />
                      </View>
                      <AppText variant="caption" tone={d.day === today ? "default" : "muted"}>
                        {formatWeekday(d.day).slice(0, 2)}
                      </AppText>
                    </View>
                  ))}
                </View>
                <View style={s.legend}>
                  <Legend color={colors.surfaceTertiary} label={`Prévu · ${formatDuration(data.plannedMin)}`} />
                  <Legend color={colors.brandPrimary} label={`Terminé (estimé) · ${formatDuration(data.doneMin)}`} />
                </View>
                <AppText variant="caption" tone="muted" style={s.note}>
                  Ce graphique compare les durées planifiées et les durées estimées des tâches achevées. Le graphique « Travail réellement effectué » ci-dessus utilise les heures réelles.
                </AppText>
              </Card>
            </View>

            <View style={s.block}>
              <SectionHeader title="Terminées / reportées · 7 jours" />
              <Card style={s.pad} testID="stats-done-vs-postponed">
                <CompareRow label="Terminées" value={data.done} max={Math.max(1, data.done + data.postponed)} color={colors.success} />
                <View style={s.gap} />
                <CompareRow label="Reportées" value={data.postponed} max={Math.max(1, data.done + data.postponed)} color={colors.warning} />
              </Card>
            </View>

            <View style={s.block}>
              <SectionHeader title="Tendance · 4 semaines" />
              <Card style={s.chartCard} testID="stats-trend">
                <View style={[s.chart, s.trend]}>
                  {data.weeks.map((w) => (
                    <View key={w.from} style={s.col}>
                      <AppText variant="caption" tone="muted">
                        {pct(w.rate)}
                      </AppText>
                      <View style={s.colBars}>
                        <View
                          style={[
                            s.trendBar,
                            { height: `${Math.max(2, (w.rate ?? 0) * 100)}%`, backgroundColor: w.rate === null ? colors.surfaceTertiary : colors.brandPrimary },
                          ]}
                        />
                      </View>
                      <AppText variant="caption" tone="muted">
                        {formatShort(w.from)}
                      </AppText>
                    </View>
                  ))}
                </View>
              </Card>
            </View>

            {projects.length ? (
              <View style={s.block}>
                <SectionHeader title="Progression des projets" />
                <Card testID="stats-projects">
                  {projects.map((p, i) => {
                    const pr = projectProgress(p, tasks);
                    return (
                      <View key={p.id}>
                        {i > 0 ? <Divider inset={spacing.md} /> : null}
                        <View style={s.projRow}>
                          <View style={s.projTop}>
                            <AppText variant="bodyStrong" numberOfLines={1} style={s.flex}>
                              {p.name}
                            </AppText>
                            <AppText variant="label" tone="muted">
                              {pr.done}/{pr.total} · {Math.round(pr.ratio * 100)} %
                            </AppText>
                          </View>
                          <ProgressBar value={pr.ratio} height={4} />
                        </View>
                      </View>
                    );
                  })}
                </Card>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Kpi({ label, value, testID, tone }: { label: string; value: string; testID: string; tone?: "warning" }) {
  const s = useStyles();
  return (
    <View style={s.kpi} testID={testID}>
      <AppText variant="headline" tone={tone ?? "default"} numberOfLines={1}>
        {value}
      </AppText>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const s = useStyles();
  return (
    <View style={s.legendItem}>
      <View style={[s.legendSwatch, { backgroundColor: color }]} />
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

function CompareRow({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const s = useStyles();
  return (
    <View style={s.cmp}>
      <View style={s.projTop}>
        <AppText variant="label">{label}</AppText>
        <AppText variant="label" tone="muted">
          {value}
        </AppText>
      </View>
      <ProgressBar value={value / max} color={color} height={6} />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, paddingTop: spacing.sm },
  hero: { marginBottom: spacing.lg, gap: 2 },
  kpisCompact: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md },
  workMetric: { flex: 1, gap: 2 },
  kpis: {
    flexDirection: "row",
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    marginBottom: spacing.lg,
  },
  kpi: { flex: 1, padding: spacing.md, gap: 2, borderRightWidth: StyleSheet.hairlineWidth, borderColor: c.divider },
  block: { marginBottom: spacing.lg },
  chartCard: { padding: spacing.md },
  chart: { flexDirection: "row", height: 140, gap: spacing.sm },
  trend: { height: 150 },
  col: { flex: 1, alignItems: "center", gap: spacing.xs },
  colBars: { flex: 1, width: "100%", flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 3 },
  bar: { width: 10, borderRadius: 3, minHeight: 2 },
  trendBar: { width: 22, borderRadius: 4 },
  legend: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendSwatch: { width: 10, height: 10, borderRadius: 2 },
  note: { marginTop: spacing.sm },
  pad: { padding: spacing.md },
  gap: { height: spacing.md },
  cmp: { gap: spacing.sm },
  projRow: { padding: spacing.md, gap: spacing.sm },
  projTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  flex: { flex: 1 },
}));
