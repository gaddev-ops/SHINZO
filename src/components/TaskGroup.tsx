import { Fragment, useRef, useState } from "react";
import { useRouter } from "expo-router";

import { useData } from "@/src/data/store";
import { Task } from "@/src/domain/types";
import { Card, Divider } from "@/src/ui/Card";
import { useToast } from "@/src/ui/Toast";
import { TaskRow } from "./TaskRow";

/** Grouped task list with explicit lifecycle actions and navigation to detail. */
export function TaskGroup({ tasks, showDay, testID }: { tasks: Task[]; showDay?: boolean; testID?: string }) {
  const { projects, startTask, finishTask, toggleComplete } = useData();
  const busyRef = useRef(new Set<string>());
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const router = useRouter();
  const toast = useToast();
  const projectName = (id: string | null) => projects.find((p) => p.id === id)?.name ?? null;

  const onAction = async (task: Task) => {
    if (busyRef.current.has(task.id)) return;
    busyRef.current.add(task.id);
    setBusyIds(new Set(busyRef.current));
    try {
      // The store checks the transition again against its current task state.
      if (task.status === "pending") {
        await startTask(task.id);
        toast("Tâche commencée");
      } else if (task.status === "in_progress") {
        await finishTask(task.id);
        toast("Tâche terminée");
      } else {
        await toggleComplete(task.id); // Existing reopen action remains available.
        toast("Tâche rouverte");
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : "Impossible d'enregistrer la modification", "error");
    } finally {
      busyRef.current.delete(task.id);
      setBusyIds(new Set(busyRef.current));
    }
  };

  return (
    <Card testID={testID}>
      {tasks.map((t, i) => (
        <Fragment key={t.id}>
          {i > 0 ? <Divider inset={52} /> : null}
          <TaskRow
            task={t}
            showDay={showDay}
            projectName={projectName(t.projectId)}
            onPress={() => router.push({ pathname: "/task/[id]", params: { id: t.id } })}
            onAction={() => onAction(t)}
            actionBusy={busyIds.has(t.id)}
          />
        </Fragment>
      ))}
    </Card>
  );
}
