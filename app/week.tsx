import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BlockRow } from "@/src/components/BlockRow";
import { useData } from "@/src/data/store";
import { formatDuration, minutesOf } from "@/src/domain/dates";
import { BlockInput, BlockKind, WEEKDAYS } from "@/src/domain/types";
import { makeStyles } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Card, Divider, EmptyState } from "@/src/ui/Card";
import { ChipRow } from "@/src/ui/Chip";
import { StackHeader } from "@/src/ui/Headers";
import { IconButton } from "@/src/ui/IconButton";
import { useToast } from "@/src/ui/Toast";
import { radius, spacing } from "@/src/ui/tokens";

const dur = (s: string, e: string) => {
  const a = minutesOf(s);
  const b = minutesOf(e);
  return b > a ? b - a : 1440 - a + b;
};

function starter(): BlockInput[] {
  const out: BlockInput[] = [];
  const b = (weekday: number, kind: BlockKind, title: string, start: string, end: string) =>
    out.push({ weekday, date: null, kind, title, start, end });
  for (let d = 0; d < 7; d++) b(d, "sleep", "Sommeil", "23:00", "07:00");
  for (let d = 0; d < 5; d++) {
    b(d, "free", "Travail personnel", "09:00", "12:00");
    b(d, "free", "Travail personnel", "14:00", "18:00");
  }
  b(5, "free", "Travail personnel", "10:00", "12:00");
  b(5, "free", "Travail personnel", "14:00", "17:00");
  b(6, "free", "Préparation de la semaine", "16:00", "18:00");
  return out;
}

export default function WeekTemplate() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { blocks, addBlocks } = useData();
  const [day, setDay] = useState(String((new Date().getDay() + 6) % 7));
  const template = useMemo(() => blocks.filter((b) => b.op === "add" && b.weekday !== null), [blocks]);
  const list = template.filter((b) => String(b.weekday) === day).sort((a, b) => a.start.localeCompare(b.start));

  const totals = (["free", "course", "fixed", "sleep"] as BlockKind[]).map((k) => ({
    k,
    min: list.filter((b) => b.kind === k).reduce((acc, b) => acc + dur(b.start, b.end), 0),
  }));

  return (
    <View style={s.root}>
      <StackHeader
        title="Semaine type"
        testIDPrefix="week"
        right={
          <IconButton
            icon="plus"
            label="Ajouter un bloc"
            tone="brand"
            onPress={() => router.push({ pathname: "/block-form", params: { weekday: day } })}
            testID="week-add-block-button"
          />
        }
      />
      <ChipRow
        testIDPrefix="week-day"
        value={day}
        onChange={setDay}
        options={WEEKDAYS.map((w, i) => ({ value: String(i), label: w, count: template.filter((b) => b.weekday === i).length }))}
      />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        <AppText variant="body" tone="muted" style={s.lead}>
          Ton modèle récurrent. Le moteur ne place du travail que dans les plages libres, jamais sur un cours, un engagement ou le sommeil.
        </AppText>

        {template.length === 0 ? (
          <Card>
            <EmptyState
              testID="week-empty"
              icon="layers"
              title="Aucune semaine type"
              body="Commence avec un modèle de départ (sommeil, plages de travail) puis ajoute tes cours et engagements."
              action={
                <View style={s.actions}>
                  <Button
                    label="Utiliser le modèle de départ"
                    compact
                    onPress={async () => {
                      await addBlocks(starter());
                      toast("Modèle de départ ajouté");
                    }}
                    testID="week-starter-button"
                  />
                  <Button
                    label="Partir de zéro"
                    variant="ghost"
                    compact
                    onPress={() => router.push({ pathname: "/block-form", params: { weekday: day } })}
                    testID="week-empty-add-button"
                  />
                </View>
              }
            />
          </Card>
        ) : (
          <>
            <View style={s.kpis} testID="week-day-totals">
              {totals.map((t) => (
                <View key={t.k} style={s.kpi}>
                  <AppText variant="bodyStrong">{formatDuration(t.min)}</AppText>
                  <AppText variant="caption" tone="muted">
                    {{ free: "Libre", course: "Cours", fixed: "Fixes", sleep: "Sommeil" }[t.k as "free"]}
                  </AppText>
                </View>
              ))}
            </View>
            {list.length ? (
              <Card testID="week-block-list">
                {list.map((b, i) => (
                  <View key={b.id}>
                    {i > 0 ? <Divider inset={spacing.md} /> : null}
                    <BlockRow
                      testID={`week-block-${b.id}`}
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
              <Card>
                <EmptyState testID="week-day-empty" icon="sun" title="Journée vide" body="Aucun bloc ce jour-là. Sans plage libre, rien ne sera planifié." />
              </Card>
            )}
            <Button
              label="Ajouter un bloc"
              icon="plus"
              variant="secondary"
              onPress={() => router.push({ pathname: "/block-form", params: { weekday: day } })}
              testID="week-add-block-bottom-button"
              style={s.add}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, paddingTop: spacing.sm },
  lead: { marginBottom: spacing.lg },
  actions: { gap: spacing.xs, alignSelf: "stretch" },
  kpis: {
    flexDirection: "row",
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 0.5,
    borderColor: c.border,
    marginBottom: spacing.md,
  },
  kpi: { flex: 1, padding: 12, gap: 2 },
  add: { marginTop: spacing.md },
}));
