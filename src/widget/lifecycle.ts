import type { Task, TaskEvent } from "@/src/domain/types";
import { driver } from "@/src/data/driver";
import { newId, nowIso } from "@/src/data/types";

type Action = "SHINZO_START" | "SHINZO_FINISH";

/** Same persisted status guard and transaction as the app's DataProvider. */
export async function applyWidgetAction(action: Action, taskId: string): Promise<void> {
  const snapshot = await driver.loadAll();
  const task = snapshot.tasks.find((item) => item.id === taskId);
  if (!task) throw new Error("Tâche introuvable");
  const expected = action === "SHINZO_START" ? "pending" : "in_progress";
  if (task.status !== expected) throw new Error("L'état de cette tâche a déjà changé");
  if (action === "SHINZO_START" && task.dependsOn) {
    const dependency = snapshot.tasks.find((t) => t.id === task.dependsOn);
    if (!dependency || dependency.status !== "done") throw new Error("Termine d'abord la tâche précédente");
  }
  if (action === "SHINZO_FINISH" && !task.startedAt) {
    throw new Error("Impossible de terminer sans avoir commencé");
  }
  const now = nowIso();
  const next: Task = action === "SHINZO_START"
    ? { ...task, status: "in_progress", startedAt: now, completedAt: null, updatedAt: now }
    : { ...task, status: "done", completedAt: now, updatedAt: now };
  const event: TaskEvent = {
    id: newId(), taskId: task.id, type: action === "SHINZO_START" ? "started" : "completed",
    reason: null, note: null, fromDate: null, toDate: null, createdAt: now,
  };
  await driver.saveTaskWithEvent(next, event, expected);
}
