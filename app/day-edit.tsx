import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { ScrollView, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BlockRow } from "@/src/components/BlockRow";
import { useData } from "@/src/data/store";
import { formatLong, todayKey } from "@/src/domain/dates";
import { findConflicts, weekdayOf } from "@/src/engine/availability";
import { makeStyles, useTheme } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Card, Divider, SectionHeader } from "@/src/ui/Card";
import { StackHeader } from "@/src/ui/Headers";
import { radius, spacing } from "@/src/ui/tokens";

export default function DayEdit() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { date = todayKey() } = useLocalSearchParams<{ date?: string }>();
  const { blocks, sessions, tasks, setBlockCancelled } = useData();
  const wd = weekdayOf(date);

  const template = blocks.filter((b) => b.op === "add" && b.weekday === wd).sort((a, b) => a.start.localeCompare(b.start));
  const cancelled = new Set(blocks.filter((b) => b.op === "cancel" && b.date === date).map((b) => b.refId));
  const oneOff = blocks.filter((b) => b.op === "add" && b.date === date).sort((a, b) => a.start.localeCompare(b.start));
  const conflicts = useMemo(
    () =>
      findConflicts(
        sessions.filter((x) => x.date === date && tasks.some((t) => t.id === x.taskId && t.status === "pending")),
        blocks,
        todayKey(),
      ),
    [sessions, blocks, tasks, date],
  );

  return (
    <View style={s.root}>
      <StackHeader title="Modifier ce jour" testIDPrefix="day-edit" />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        <AppText variant="headline" style={s.cap}>
          {formatLong(date)}
        </AppText>
        <AppText variant="body" tone="muted" style={s.lead}>
          Les changements ne concernent que cette date. Ta semaine type reste intacte.
        </AppText>

        {conflicts.length ? (
          <View style={s.alert} testID="day-edit-conflicts">
            <AppText variant="label" tone="warning">
              {conflicts.length} session{conflicts.length > 1 ? "s ne tiennent" : " ne tient"} plus dans les plages disponibles de ce jour.
            </AppText>
            <Button
              label="Proposer une replanification"
              compact
              onPress={() =>
                router.push({ pathname: "/plan", params: { ids: [...new Set(conflicts.map((c) => c.taskId))].join(","), from: "today" } })
              }
              testID="day-edit-replan-button"
            />
          </View>
        ) : null}

        <View style={s.block}>
          <SectionHeader title="Imprévus et blocs ponctuels" />
          {oneOff.length ? (
            <Card testID="day-edit-oneoff-list">
              {oneOff.map((b, i) => (
                <View key={b.id}>
                  {i > 0 ? <Divider inset={spacing.md} /> : null}
                  <BlockRow
                    testID={`day-edit-oneoff-${b.id}`}
                    kind={b.kind}
                    title={b.title}
                    start={b.start}
                    end={b.end}
                    onPress={() => router.push({ pathname: "/block-form", params: { id: b.id } })}
                  />
                </View>
              ))}
            </Card>
          ) : (
            <AppText variant="caption" tone="muted">
              Aucun bloc ponctuel.
            </AppText>
          )}
          <Button
            label="Ajouter un imprévu ou un bloc"
            icon="plus"
            variant="secondary"
            onPress={() => router.push({ pathname: "/block-form", params: { date } })}
            testID="day-edit-add-button"
            style={s.mt}
          />
        </View>

        <View style={s.block}>
          <SectionHeader title="Semaine type ce jour" action="Modifier" onAction={() => router.push("/week")} testID="day-edit-open-week" />
          {template.length ? (
            <Card testID="day-edit-template-list">
              {template.map((b, i) => (
                <View key={b.id}>
                  {i > 0 ? <Divider inset={spacing.md} /> : null}
                  <BlockRow
                    testID={`day-edit-template-${b.id}`}
                    kind={b.kind}
                    title={b.title}
                    start={b.start}
                    end={b.end}
                    dimmed={cancelled.has(b.id)}
                    right={
                      <Switch
                        testID={`day-edit-toggle-${b.id}`}
                        value={!cancelled.has(b.id)}
                        onValueChange={(v) => setBlockCancelled(b.id, date, !v)}
                        trackColor={{ true: colors.brandPrimary, false: colors.surfaceTertiary }}
                        thumbColor={colors.surfaceSecondary}
                      />
                    }
                  />
                </View>
              ))}
            </Card>
          ) : (
            <AppText variant="caption" tone="muted">
              Aucun bloc récurrent pour ce jour.
            </AppText>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, paddingTop: spacing.lg },
  cap: { textTransform: "capitalize" },
  lead: { marginTop: spacing.xs, marginBottom: spacing.lg },
  alert: { padding: spacing.md, gap: spacing.sm, borderRadius: radius.md, backgroundColor: c.warningSoft, marginBottom: spacing.lg },
  block: { marginBottom: spacing.lg },
  mt: { marginTop: spacing.sm },
}));
