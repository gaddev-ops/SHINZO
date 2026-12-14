import type { Session, Task } from "./types";

/** Real work metrics. Only completed tasks with valid start/end timestamps count toward elapsed work. */
export interface WorkDayStat {
  day: string;
  started: number;
  finishedTracked: number;
  actualMin: number;
  estimatedMin: number;
  lateStarts: number;
  totalDelayMin: number;
}

const dayOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const timestamp = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
};

/** Minutes measured between real start and finish; missing/invalid legacy data is unknown, not zero. */
export function actualDurationMinutes(task: Task): number | null {
  if (task.status !== "done") return null;
  const start = timestamp(task.startedAt);
  const finish = timestamp(task.completedAt);
  if (!start || !finish || finish < start) return null;
  return Math.round((finish.getTime() - start.getTime()) / 60000);
}

/** A task may be scheduled manually or through generated sessions.
 * Use the earliest session on the scheduled day as the planned start when
 * preferredTime is absent. Do not infer a delay when no reliable time exists.
 */
function plannedStart(task: Task, sessions: Session[]): Date | null {
  if (!task.scheduledDate) return null;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(task.scheduledDate);
  if (!dateMatch) return null;
  let time = task.preferredTime;
  if (!time) {
    const planned = sessions
      .filter((session) => session.taskId === task.id && session.date === task.scheduledDate && /^([01]\d|2[0-3]):([0-5]\d)$/.test(session.start))
      .sort((a, b) => a.start.localeCompare(b.start));
    time = planned[0]?.start ?? null;
  }
  const hm = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time ?? "");
  if (!hm) return null;
  const planned = new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]), Number(hm[1]), Number(hm[2]));
  if (dayOf(planned) !== task.scheduledDate || planned.getHours() !== Number(hm[1]) || planned.getMinutes() !== Number(hm[2])) return null;
  return planned;
}

/** Minutes late from a scheduled start. Unknown schedules are not counted as on-time. */
export function startDelayMinutes(task: Task, sessions: Session[] = []): number | null {
  const start = timestamp(task.startedAt);
  if (!start) return null;
  const planned = plannedStart(task, sessions);
  if (!planned) return null;
  return Math.max(0, Math.round((start.getTime() - planned.getTime()) / 60000));
}

/** Attribute completed work to its completion day (including tasks spanning midnight). */
export function workStatsByDay(tasks: Task[], days: string[], sessions: Session[] = []): WorkDayStat[] {
  const result = days.map((day) => ({ day, started: 0, finishedTracked: 0, actualMin: 0, estimatedMin: 0, lateStarts: 0, totalDelayMin: 0 }));
  const map = new Map(result.map((item) => [item.day, item]));
  for (const task of tasks) {
    const started = timestamp(task.startedAt);
    if (started) {
      const bucket = map.get(dayOf(started));
      if (bucket) {
        bucket.started++;
        const delay = startDelayMinutes(task, sessions);
        if (delay !== null && delay > 0) {
          bucket.lateStarts++;
          bucket.totalDelayMin += delay;
        }
      }
    }
    const minutes = actualDurationMinutes(task);
    const completed = timestamp(task.completedAt);
    if (minutes !== null && completed) {
      const bucket = map.get(dayOf(completed));
      if (bucket) {
        bucket.finishedTracked++;
        bucket.actualMin += minutes;
        bucket.estimatedMin += task.durationMin;
      }
    }
  }
  return result;
}
