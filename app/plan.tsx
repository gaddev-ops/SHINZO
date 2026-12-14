import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useData } from "@/src/data/store";
import { addDays, formatDuration, formatLong, nowMinutes, relativeDay, todayKey } from "@/src/domain/dates";
import { flexibleMinutes } from "@/src/engine/availability";
import { planOptions } from "@/src/engine/options";
import { buildPlan } from "@/src/engine/scheduler";
import { makeStyles, useTheme } from "@/src/theme";
import { AppText, Feather } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Card, Divider, EmptyState, SectionHeader } from "@/src/ui/Card";
import { StackHeader } from "@/src/ui/Headers";
import { Segmented } from "@/src/ui/Segmented";
import { useToast } from "@/src/ui/Toast";
import { radius, spacing } from "@/src/ui/tokens";

type Mode = "new" | "all";

export default function Plan() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ ids?: string; from?: string; reasons?: string }>();
  const { tasks, sessions, blocks, setting, applyPlan } = useData();
  const [mode, setMode] = useState<Mode>("new");
  const [applying, setApplying] = useState(false);
  const today = todayKey();
  const fromDate = params.from === "tomorrow" ? addDays(today, 1) : today;
  const fromMin = params.from === "tomorrow" ? 0 : nowMinutes();
  const ids = params.ids ? params.ids.split(",").filter(Boolean) : null;
  const reasons: Record<string, string> = params.reasons ? JSON.parse(params.reasons) : {};
  const hasFree = blocks.some((b) => b.kind === "free" && b.op === "add");

  const toPlan = useMemo(() => {
    const pending = tasks.filter((t) => t.status === "pending");
    if (ids) return pending.filter((t) => ids.includes(t.id));
    const future = new Set(sessions.filter((x) => x.date >= today).map((x) => x.taskId));
    return pending.filter((t) => !(t.preferredTime && t.scheduledDate && t.scheduledDate >= today) && (mode === "all" || !future.has(t.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, sessions, mode, params.ids, today]);

  const plan = useMemo(
    () =>
      buildPlan({
        tasks,
        toPlan,
        blocks,
        sessions,
        fromDate,
        fromMin,
        opts: planOptions(setting),
        flexibleMinFor: (d) => flexibleMinutes(blocks, d),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, toPlan, blocks, sessions, fromDate, setting],
  );

  const byDay = useMemo(() => {
    const m = new Map<string, typeof plan.sessions>();
    plan.sessions.forEach((x) => m.set(x.date, [...(m.get(x.date) ?? []), x]));
    return [...m.entries()];
  }, [plan]);
  const title = (id: string) => tasks.find((t) => t.id === id)?.title ?? "";
  const placedIds = [...new Set(plan.sessions.map((x) => x.taskId))];

  const apply = async () => {
    setApplying(true);
    try {
      await applyPlan({ proposed: plan.sessions, taskIds: placedIds, fromDate, reasons });
      toast(`${placedIds.length} tâche${placedIds.length > 1 ? "s" : ""} planifiée${placedIds.length > 1 ? "s" : ""}`);
      router.back();
    } catch {
      toast("Impossible d'appliquer le plan", "error");
    } finally {
      setApplying(false);
    }
  };

  return (
    <View style={s.root}>
      <StackHeader title="Proposition de planning" left="close" testIDPrefix="plan" />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: spacing.xl }]}>
        {!ids ? (
          <View style={s.mb}>
            <Segmented
              testIDPrefix="plan-mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: "new", label: "Non planifiées" },
                { value: "all", label: "Tout replanifier" },
              ]}
            />
          </View>
        ) : null}

        {!hasFree ? (
          <Card>
            <EmptyState
              testID="plan-no-free-time"
              icon="layers"
              title="Aucune plage libre définie"
              body="Le moteur ne place du travail que dans tes plages libres. Définis d'abord ta semaine type."
              action={<Button label="Définir ma semaine type" compact onPress={() => router.replace("/week")} testID="plan-open-week-button" />}
            />
          </Card>
        ) : toPlan.length === 0 ? (
          <Card>
            <EmptyState testID="plan-nothing" icon="check" title="Rien à planifier" body="Toutes les tâches en attente ont déjà un créneau." />
          </Card>
        ) : (
          <>
            <View style={s.kpis} testID="plan-summary">
              <Kpi label="À placer" value={formatDuration(plan.requiredMin)} />
              <Kpi label="Placé" value={formatDuration(plan.plannedMin)} />
              <Kpi label="Libre · 14 j" value={formatDuration(plan.availableMin)} />
            </View>

            {plan.issues.length ? (
              <View style={s.block}>
                <SectionHeader title={`À arbitrer · ${plan.issues.length}`} />
                <Card testID="plan-issues">
                  {plan.issues.map((iss, i) => (
                    <View key={i}>
                      {i > 0 ? <Divider inset={spacing.md} /> : null}
                      <View style={s.issue}>
                        <Feather
                          name={iss.kind === "overload" || iss.kind === "no_slot" ? "alert-triangle" : "info"}
                          size={16}
                          color={iss.kind === "overload" || iss.kind === "no_slot" || iss.kind === "deadline_passed" ? colors.error : colors.warning}
                        />
                        <AppText variant="body" style={s.flex}>
                          {iss.message}
                        </AppText>
                      </View>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}

            {byDay.map(([day, list]) => (
              <View key={day} style={s.block}>
                <SectionHeader title={formatLong(day)} />
                <Card testID={`plan-day-${day}`}>
                  {list.map((x, i) => (
                    <View key={`${x.taskId}-${x.part}`}>
                      {i > 0 ? <Divider inset={spacing.md} /> : null}
                      <View style={s.row}>
                        <AppText variant="label" style={s.time}>
                          {x.start}
                          {"\n"}
                          <AppText variant="caption" tone="muted">
                            {x.end}
                          </AppText>
                        </AppText>
                        <View style={s.flex}>
                          <AppText variant="bodyStrong" numberOfLines={2}>
                            {title(x.taskId)}
                          </AppText>
                          {x.parts > 1 ? (
                            <AppText variant="caption" tone="muted">
                              Session {x.part}/{x.parts}
                            </AppText>
                          ) : null}
                          {(() => {
                            const t = tasks.find((k) => k.id === x.taskId);
                            return t?.scheduledDate && t.scheduledDate !== x.date && x.part === 1 ? (
                              <AppText variant="caption" tone="warning">
                                Prévue initialement : {relativeDay(t.scheduledDate)}
                              </AppText>
                            ) : null;
                          })()}
                        </View>
                      </View>
                    </View>
                  ))}
                </Card>
              </View>
            ))}
          </>
        )}
      </ScrollView>
      {hasFree && plan.sessions.length ? (
        <View style={[s.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <AppText variant="caption" tone="muted" style={s.footNote}>
            Rien n&apos;est modifié avant ta confirmation. Les échéances ne sont jamais déplacées.
          </AppText>
          <Button label="Appliquer ce planning" icon="check" onPress={apply} loading={applying} testID="plan-apply-button" />
        </View>
      ) : null}
    </View>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  const s = useStyles();
  return (
    <View style={s.kpi}>
      <AppText variant="bodyStrong">{value}</AppText>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md },
  mb: { marginBottom: spacing.lg },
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
  issue: { flexDirection: "row", gap: spacing.md, padding: spacing.md, alignItems: "flex-start" },
  row: { flexDirection: "row", gap: spacing.md, padding: spacing.md, alignItems: "center" },
  time: { width: 48, fontVariant: ["tabular-nums"] },
  flex: { flex: 1 },
  footer: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.divider, gap: spacing.sm },
  footNote: { textAlign: "center" },
}));
