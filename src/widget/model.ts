import type { Task } from "@/src/domain/types";

export type WidgetTask = {
  id: string;
  title: string;
  time: string;
  status: "pending" | "in_progress";
  blocked: boolean;
};

export type WidgetModel = {
  day: string;
  done: number;
  total: number;
  inProgress: number;
  tasks: WidgetTask[];
};

/** Use local calendar dates, not UTC date slices, to avoid day-boundary mistakes. */
export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildWidgetModel(tasks: Task[], now = new Date()): WidgetModel {
  const day = localDateKey(now);
  // Active tasks remain visible even if their scheduled day has passed.
  const today = tasks.filter((task) =>
    task.scheduledDate === day ||
    task.status === "in_progress" ||
    (task.status === "done" && task.completedAt && localDateKey(new Date(task.completedAt)) === day)
  );
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const visible = today
    .filter((task) => task.status !== "done")
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "in_progress" ? -1 : 1;
      return (a.preferredTime ?? "99:99").localeCompare(b.preferredTime ?? "99:99");
    })
    .slice(0, 3)
    .map((task) => ({
      id: task.id,
      title: task.title,
      time: task.preferredTime ?? (task.status === "in_progress" ? "En cours" : "À planifier"),
      status: task.status as "pending" | "in_progress",
      blocked: task.status === "pending" && Boolean(task.dependsOn && byId.get(task.dependsOn)?.status !== "done"),
    }));
  return {
    day,
    done: today.filter((task) => task.status === "done").length,
    total: today.length,
    inProgress: today.filter((task) => task.status === "in_progress").length,
    tasks: visible,
  };
}
