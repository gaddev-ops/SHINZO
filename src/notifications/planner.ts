/** Pure local reminder planning. No network, no background process. */
import type { Session, Task } from "@/src/domain/types";

export const LEAD_OPTIONS = [7, 5, 2, 1, 0] as const;
export const DEFAULT_LEADS = "7,5,2,1,0";
export const DEFAULT_LATE_INTERVAL = "5";
export const DEFAULT_LATE_WINDOW = "60";

export interface ReminderJob {
  date: Date;
  title: string;
  body: string;
  route: string;
  taskId: string;
  kind: "before" | "start" | "late";
}

export function parseLeads(raw: string): number[] {
  const selected = new Set(raw.split(",").map((v) => v.trim()).filter(Boolean).map(Number).filter((n) => Number.isInteger(n)));
  return LEAD_OPTIONS.filter((n) => selected.has(n));
}

export function parseLateInterval(raw: string): number {
  const n = Number(raw);
  return [0, 5, 10, 15].includes(n) ? n : 5;
}

export function parseLateWindow(raw: string): number {
  const n = Number(raw);
  return [15, 30, 60, 120].includes(n) ? n : 60;
}

function localTime(day: string, hhmm: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null;
  const [year, month, date] = day.split("-").map(Number);
  const [hour, minute] = hhmm.split(":").map(Number);
  const result = new Date(year, month - 1, date, hour, minute);
  if (result.getFullYear() !== year || result.getMonth() !== month - 1 || result.getDate() !== date) return null;
  return result;
}

/** Schedule one start reminder series per pending task, for its next available session. */
export function planTaskReminders(args: {
  tasks: Task[];
  sessions: Session[];
  leads: number[];
  lateInterval: number;
  lateWindow: number;
  now: number;
  horizonDays?: number;
}): ReminderJob[] {
  const { tasks, sessions, leads, lateInterval, lateWindow, now, horizonDays = 7 } = args;
  const nextByTask = new Map<string, Date>();
  const latest = now + horizonDays * 86400000;
  const earliest = now - lateWindow * 60000;

  for (const session of sessions) {
    const start = localTime(session.date, session.start);
    if (!start || start.getTime() < earliest || start.getTime() > latest) continue;
    const prev = nextByTask.get(session.taskId);
    if (!prev || start.getTime() < prev.getTime()) nextByTask.set(session.taskId, start);
  }

  const jobs: ReminderJob[] = [];
  for (const task of tasks) {
    if (task.status !== "pending") continue;
    const manual = task.scheduledDate && task.preferredTime ? localTime(task.scheduledDate, task.preferredTime) : null;
    const start = nextByTask.get(task.id) ?? manual;
    if (!start) continue;
    const startMs = start.getTime();
    if (startMs < earliest || startMs > latest) continue;
    const route = `/task/${task.id}`;
    const clock = `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`;

    for (const lead of leads) {
      const atMs = startMs - lead * 60000;
      if (atMs <= now + 30000) continue;
      jobs.push({
        date: new Date(atMs),
        title: lead === 0 ? "C'est l'heure de commencer" : `Tâche dans ${lead} minute${lead > 1 ? "s" : ""}`,
        body: `« ${task.title} » est prévue à ${clock}. Appuie sur Commencer quand tu débutes.`,
        route, taskId: task.id, kind: lead === 0 ? "start" : "before",
      });
    }

    // A finite set of local notifications is scheduled ahead of time, even if the app is closed.
    // These are cancelled on the next sync as soon as the task changes to in_progress/done.
    if (lateInterval > 0) {
      for (let after = lateInterval; after <= lateWindow; after += lateInterval) {
        const atMs = startMs + after * 60000;
        if (atMs <= now + 30000) continue;
        jobs.push({
          date: new Date(atMs), title: "Tâche non commencée",
          body: `« ${task.title} » était prévue à ${clock}. Commence-la dès que possible.`,
          route, taskId: task.id, kind: "late",
        });
      }
    }
  }
  return jobs.sort((a, b) => a.date.getTime() - b.date.getTime());
}
