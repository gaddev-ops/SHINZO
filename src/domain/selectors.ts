import { addDays, diffDays, localDay, minutesOf, nowMinutes, todayKey } from "./dates";
import { IMPORTANCE_WEIGHT, Project, Session, Task, TaskEvent } from "./types";

export type TaskState = "done" | "in_progress" | "overdue" | "unconfirmed" | "pending";

/** Overdue = deadline passed. A past scheduled day without confirmation is only "à confirmer". */
export function taskState(t: Task, today = todayKey()): TaskState {
  if (t.status === "done") return "done";
  if (t.status === "in_progress") return "in_progress";
  if (t.deadline && t.deadline < today) return "overdue";
  if (t.scheduledDate && t.scheduledDate < today) return "unconfirmed";
  return "pending";
}

export function byPriority(a: Task, b: Task): number {
  const imp = IMPORTANCE_WEIGHT[b.importance] - IMPORTANCE_WEIGHT[a.importance];
  if (imp !== 0) return imp;
  if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
  if (a.deadline) return -1;
  if (b.deadline) return 1;
  return a.createdAt.localeCompare(b.createdAt);
}

export function byTimeThenPriority(a: Task, b: Task): number {
  if (a.preferredTime && b.preferredTime) return a.preferredTime.localeCompare(b.preferredTime);
  if (a.preferredTime) return -1;
  if (b.preferredTime) return 1;
  return byPriority(a, b);
}

export interface AgendaItem {
  key: string;
  task: Task;
  start: string | null;
  end: string | null;
  part: number;
  parts: number;
}

const addMin = (hhmm: string, min: number) => {
  const v = Math.min(1440, minutesOf(hhmm) + min);
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
};

/** Everything planned on a day: engine sessions, manually timed tasks, then untimed tasks. */
export function dayAgenda(tasks: Task[], sessions: Session[], day: string): AgendaItem[] {
  const byTask = new Map<string, Session[]>();
  sessions.forEach((s) => byTask.set(s.taskId, [...(byTask.get(s.taskId) ?? []), s]));
  const items: AgendaItem[] = [];
  for (const t of tasks) {
    const list = byTask.get(t.id);
    if (list) {
      const sorted = [...list].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
      sorted.forEach((s, i) => {
        if (s.date === day) items.push({ key: s.id, task: t, start: s.start, end: s.end, part: i + 1, parts: sorted.length });
      });
    } else if (t.scheduledDate === day || (!t.scheduledDate && t.deadline === day)) {
      items.push({
        key: t.id,
        task: t,
        start: t.preferredTime,
        end: t.preferredTime ? addMin(t.preferredTime, t.durationMin) : null,
        part: 1,
        parts: 1,
      });
    }
    // An unfinished task remains visible today even if its planned slot was yesterday.
    // The synthetic item is NOT a new session and has no invented start/end time.
    if (t.status === "in_progress" && day === todayKey() && !items.some((i) => i.task.id === t.id)) {
      items.push({ key: `active-${t.id}`, task: t, start: null, end: null, part: 1, parts: 1 });
    }
  }
  return items.sort((a, b) => {
    if (a.start && b.start) return a.start.localeCompare(b.start);
    if (a.start) return -1;
    if (b.start) return 1;
    return byPriority(a.task, b.task);
  });
}

export const tasksForDay = (tasks: Task[], day: string, sessions: Session[] = []) => {
  const seen = new Set<string>();
  return dayAgenda(tasks, sessions, day)
    .map((i) => i.task)
    .filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
};

/** Current or next agenda item that still needs work. */
export function nextItem(items: AgendaItem[]): AgendaItem | null {
  const active = items.find((i) => i.task.status === "in_progress");
  if (active) return active;
  const pending = items.filter((i) => i.task.status === "pending");
  if (!pending.length) return null;
  const now = nowMinutes();
  const timed = pending.find((i) => i.start && i.end && minutesOf(i.end === "24:00" ? "23:59" : i.end) >= now);
  return timed ?? [...pending].sort((a, b) => byPriority(a.task, b.task))[0];
}

/** Completion count and estimated work volume; does not measure actual time spent. */
export function dayProgress(tasks: Task[]) {
  const done = tasks.filter((t) => t.status === "done");
  const inProgress = tasks.filter((t) => t.status === "in_progress");
  const totalMin = tasks.reduce((s, t) => s + t.durationMin, 0);
  const doneMin = done.reduce((s, t) => s + t.durationMin, 0);
  return {
    total: tasks.length,
    done: done.length,
    inProgress: inProgress.length,
    totalMin,
    doneMin,
    remainingMin: totalMin - doneMin,
    ratio: tasks.length ? done.length / tasks.length : 0,
  };
}

/** Current or next task of the day: first pending timed task not already far past, else highest priority. */
export function nextTask(todayTasks: Task[]): Task | null {
  const active = todayTasks.filter((t) => t.status === "in_progress").sort(byPriority)[0];
  if (active) return active;
  const pending = todayTasks.filter((t) => t.status === "pending");
  if (!pending.length) return null;
  const now = nowMinutes();
  const timed = pending
    .filter((t) => t.preferredTime && minutesOf(t.preferredTime) + t.durationMin >= now)
    .sort(byTimeThenPriority);
  if (timed.length) return timed[0];
  return [...pending].sort(byPriority)[0];
}

export const overdueTasks = (tasks: Task[], today = todayKey()) =>
  tasks.filter((t) => taskState(t, today) === "overdue").sort(byPriority);

export const unconfirmedTasks = (tasks: Task[], today = todayKey()) =>
  tasks.filter((t) => taskState(t, today) === "unconfirmed").sort(byPriority);

export function upcomingDeadlines(tasks: Task[], horizonDays = 7, today = todayKey()) {
  const limit = addDays(today, horizonDays);
  return tasks
    .filter((t) => t.status !== "done" && t.deadline && t.deadline >= today && t.deadline <= limit)
    .sort((a, b) => (a.deadline as string).localeCompare(b.deadline as string) || byPriority(a, b));
}

export function projectProgress(project: Project, tasks: Task[]) {
  const own = tasks.filter((t) => t.projectId === project.id);
  const p = dayProgress(own);
  const daysLeft = project.deadline ? diffDays(project.deadline, todayKey()) : null;
  return { ...p, tasks: own, daysLeft };
}

/** Minutes measured from explicit Start and Finish, never an estimate. */
export function elapsedTaskMinutes(t: Pick<Task, "startedAt" | "completedAt">): number | null {
  if (!t.startedAt || !t.completedAt) return null;
  const start = Date.parse(t.startedAt);
  const end = Date.parse(t.completedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round((end - start) / 60000);
}

export interface DayStat {
  day: string;
  plannedMin: number;
  doneMin: number;
  planned: number;
  done: number;
  postponed: number;
}

/** doneMin is the estimated duration of completed tasks, not tracked elapsed time. */
export function dailyStats(tasks: Task[], events: TaskEvent[], days: string[]): DayStat[] {
  return days.map((day) => {
    const planned = tasks.filter((t) => t.scheduledDate === day);
    const done = tasks.filter((t) => t.status === "done" && t.completedAt && localDay(t.completedAt) === day);
    const postponed = events.filter((e) => e.type === "postponed" && localDay(e.createdAt) === day).length;
    return {
      day,
      planned: planned.length,
      done: done.length,
      plannedMin: planned.reduce((s, t) => s + t.durationMin, 0),
      doneMin: done.reduce((s, t) => s + t.durationMin, 0),
      postponed,
    };
  });
}

/** Completion rate of tasks planned over a range of days (done / planned). */
export function completionRate(tasks: Task[], from: string, to: string) {
  const planned = tasks.filter((t) => t.scheduledDate && t.scheduledDate >= from && t.scheduledDate <= to);
  const done = planned.filter((t) => t.status === "done");
  return { planned: planned.length, done: done.length, rate: planned.length ? done.length / planned.length : null };
}
