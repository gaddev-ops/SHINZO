import { ScenicBanner } from "@/src/ui/ScenicBanner";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TaskGroup } from "@/src/components/TaskGroup";
import { useData } from "@/src/data/store";
import { todayKey } from "@/src/domain/dates";
import { byPriority, taskState } from "@/src/domain/selectors";
import { Task } from "@/src/domain/types";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles } from "@/src/theme";
import { Button } from "@/src/ui/Button";
import { Card, EmptyState } from "@/src/ui/Card";
import { ChipRow } from "@/src/ui/Chip";
import { Fab } from "@/src/ui/Fab";
import { TabHeader } from "@/src/ui/Headers";
import { spacing } from "@/src/ui/tokens";

type Filter = "all" | "in_progress" | "today" | "upcoming" | "overdue" | "unscheduled" | "done";

const EMPTY: Record<Filter, string> = {
  all: "Aucune tâche à faire. Ajoute ce qui doit être fait.",
  in_progress: "Aucune tâche en cours pour le moment.",
  today: "Rien n'est prévu aujourd'hui.",
  upcoming: "Aucune tâche planifiée pour les prochains jours.",
  overdue: "Aucune échéance dépassée.",
  unscheduled: "Toutes les tâches ont un jour prévu.",
  done: "Aucune tâche terminée pour l'instant.",
};

export default function Tasks() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { tasks } = useData();
  const [filter, setFilter] = useState<Filter>("all");
  const today = todayKey();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const groups = useMemo(() => {
    const pending = tasks.filter((t) => t.status === "pending");
    const inProgress = tasks.filter((t) => t.status === "in_progress");
    // Always surface started work, even if its planned day has passed.
    const active = [...inProgress].sort(byPriority).concat([...pending].sort(byPriority));
    const g: Record<Filter, Task[]> = {
      all: active,
      in_progress: [...inProgress].sort(byPriority),
      today: active.filter((t) => t.status === "in_progress" || t.scheduledDate === today || (!t.scheduledDate && t.deadline === today)),
      upcoming: pending
        .filter((t) => t.scheduledDate && t.scheduledDate > today)
        .sort((a, b) => (a.scheduledDate as string).localeCompare(b.scheduledDate as string) || byPriority(a, b)),
      overdue: pending.filter((t) => taskState(t, today) === "overdue").sort(byPriority),
      unscheduled: active.filter((t) => !t.scheduledDate),
      done: tasks
        .filter((t) => t.status === "done")
        .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")),
    };
    return g;
  }, [tasks, today]);

  const options: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "À faire", count: groups.all.length },
    { value: "in_progress", label: "En cours", count: groups.in_progress.length },
    { value: "today", label: "Aujourd'hui", count: groups.today.length },
    { value: "upcoming", label: "À venir", count: groups.upcoming.length },
    { value: "overdue", label: "En retard", count: groups.overdue.length },
    { value: "unscheduled", label: "Sans date", count: groups.unscheduled.length },
    { value: "done", label: "Terminées", count: groups.done.length },
  ];
  const list = groups[filter];

  return (
    <View style={s.root}>
      <View style={[s.top, { paddingTop: insets.top }]}>
        <TabHeader overline={`${groups.all.length} à faire · ${groups.in_progress.length} en cours`} title="Tâches" />
        <ScenicBanner screen="tasks" compact />
        <ChipRow options={options} value={filter} onChange={setFilter} testIDPrefix="tasks-filter" />
      </View>
      <FlatList
        testID="tasks-list"
        data={list.length ? [list] : []}
        keyExtractor={() => filter}
        renderItem={({ item }) => <TaskGroup tasks={item} showDay testID="tasks-group" />}
        contentContainerStyle={[s.content, { paddingBottom: bottomChrome + 96 }]}
        ListEmptyComponent={
          <Card>
            <EmptyState
              testID="tasks-empty"
              icon="check-square"
              title={filter === "overdue" ? "Rien en retard" : "Liste vide"}
              body={EMPTY[filter]}
              action={
                filter !== "done" && filter !== "overdue" ? (
                  <Button label="Nouvelle tâche" compact onPress={() => router.push("/task-form")} testID="tasks-empty-create-button" />
                ) : null
              }
            />
          </Card>
        }
      />
      <Fab label="Nouvelle tâche" onPress={() => router.push("/task-form")} testID="tasks-add-fab" />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  top: { backgroundColor: c.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.divider },
  content: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
}));
