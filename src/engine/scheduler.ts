// Deterministic, offline, rule-based scheduler. Pure function: same input -> same plan.
// Kept independent from the UI so it can later be enhanced (or wrapped) by an AI layer.
import { addDays, formatDuration, formatShort, minutesOf } from "@/src/domain/dates";
import { IMPORTANCE_WEIGHT, ScheduleBlock, Session, Task } from "@/src/domain/types";
import { freeWindows, Interval, len, sessionInterval, subtract, toHHMM } from "./availability";

export interface PlanOptions {
  breakMin: number;
  bufferMin: number;
  maxSessionMin: number;
  minSessionMin: number;
  horizonDays: number;
}

export interface ProposedSession {
  taskId: string;
  date: string;
  start: string;
  end: string;
  part: number;
  parts: number;
}

export type IssueKind = "overload" | "no_slot" | "partial" | "deadline_passed" | "dependency";
export interface PlanIssue {
  taskId: string | null;
  kind: IssueKind;
  message: string;
}

export interface PlanResult {
  sessions: ProposedSession[];
  issues: PlanIssue[];
  requiredMin: number;
  plannedMin: number;
  availableMin: number;
  flexibleMin: number;
  placedTaskIds: string[];
}

interface Input {
  tasks: Task[]; // all tasks (for dependencies and busy time)
  toPlan: Task[]; // tasks the engine is allowed to (re)place
  blocks: ScheduleBlock[];
  sessions: Session[]; // existing sessions
  fromDate: string;
  fromMin: number;
  opts: PlanOptions;
  flexibleMinFor?: (day: string) => number;
}

const roundUp = (m: number, step = 15) => Math.ceil(m / step) * step;

function priority(a: Task, b: Task) {
  const da = a.deadline ?? "9999-12-31";
  const dbb = b.deadline ?? "9999-12-31";
  if (da !== dbb) return da.localeCompare(dbb);
  const imp = IMPORTANCE_WEIGHT[b.importance] - IMPORTANCE_WEIGHT[a.importance];
  if (imp) return imp;
  return a.createdAt.localeCompare(b.createdAt);
}

export function buildPlan({ tasks, toPlan, blocks, sessions, fromDate, fromMin, opts, flexibleMinFor }: Input): PlanResult {
  const eligible = toPlan.filter((task) => task.status === "pending");
  const planIds = new Set(eligible.map((t) => t.id));
  const days = Array.from({ length: opts.horizonDays }, (_, i) => addDays(fromDate, i));
  const lastDay = days[days.length - 1];

  // Busy time that the engine must not touch: kept sessions + manually timed tasks.
  const busy = new Map<string, Interval[]>();
  const addBusy = (d: string, iv: Interval) => busy.set(d, [...(busy.get(d) ?? []), iv]);
  const kept = sessions.filter((s) => !planIds.has(s.taskId) && s.date >= fromDate);
  kept.forEach((s) => addBusy(s.date, sessionInterval(s)));
  const withSessions = new Set(sessions.map((s) => s.taskId));
  tasks
    .filter((t) => t.status === "pending" && !planIds.has(t.id) && !withSessions.has(t.id) && t.scheduledDate && t.preferredTime)
    .forEach((t) => {
      const st = minutesOf(t.preferredTime as string);
      addBusy(t.scheduledDate as string, { start: st, end: Math.min(1440, st + t.durationMin) });
    });

  const start = roundUp(fromMin);
  const windows = new Map<string, Interval[]>();
  let availableMin = 0;
  let flexibleMin = 0;
  for (const d of days) {
    const w = freeWindows(blocks, d, busy.get(d) ?? [], opts.bufferMin, d === fromDate ? start : 0);
    windows.set(d, w);
    availableMin += len(w);
    flexibleMin += flexibleMinFor?.(d) ?? 0;
  }

  const result: ProposedSession[] = [];
  const issues: PlanIssue[] = [];
  const endOf = new Map<string, { date: string; min: number } | null>(); // null = could not be fully placed
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const ordered = [...eligible].sort(priority);
  const requiredMin = ordered.reduce((s, t) => s + t.durationMin, 0);

  const place = (t: Task, stack: Set<string>): void => {
    if (endOf.has(t.id)) return;
    let earliest = { date: fromDate, min: start };

    // A dependency is fulfilled only by an explicit completed task, never by a
    // scheduled session or an estimated completion time.
    if (t.dependsOn) {
      const dep = byId.get(t.dependsOn);
      if (!dep) {
        issues.push({ taskId: t.id, kind: "dependency", message: `« ${t.title} » dépend d'une tâche introuvable.` });
        endOf.set(t.id, null);
        return;
      }
      if (dep.status !== "done") {
        const reason = dep.status === "in_progress" ? "est encore en cours" : "n'est pas encore terminée";
        issues.push({ taskId: t.id, kind: "dependency", message: `« ${t.title} » attend « ${dep.title} », qui ${reason}.` });
        endOf.set(t.id, null);
        return;
      }
    }

    const deadlinePassed = !!t.deadline && t.deadline < fromDate;
    if (deadlinePassed) {
      issues.push({ taskId: t.id, kind: "deadline_passed", message: `L'échéance de « ${t.title} » (${formatShort(t.deadline as string)}) est dépassée. Elle est planifiée au plus tôt ; l'échéance n'est pas modifiée.` });
    }
    const limit = !deadlinePassed && t.deadline && t.deadline < lastDay ? t.deadline : lastDay;

    let remaining = t.durationMin;
    const mine: { date: string; s: number; e: number }[] = [];
    for (const d of days) {
      if (remaining <= 0 || d > limit) break;
      if (d < earliest.date) continue;
      let w = windows.get(d) ?? [];
      const clip = d === earliest.date ? earliest.min : 0;
      let progressed = true;
      while (remaining > 0 && progressed) {
        progressed = false;
        for (const iv of w) {
          const s = Math.max(iv.start, roundUp(clip, 5));
          const room = iv.end - s;
          const chunk = Math.min(remaining, opts.maxSessionMin, room);
          if (chunk <= 0) continue;
          if (chunk < opts.minSessionMin && chunk < remaining) continue;
          mine.push({ date: d, s, e: s + chunk });
          remaining -= chunk;
          w = subtract(w, [{ start: s, end: s + chunk + opts.breakMin }]);
          progressed = true;
          break;
        }
      }
      windows.set(d, w);
    }

    const placed = t.durationMin - remaining;
    mine.forEach((m, i) =>
      result.push({ taskId: t.id, date: m.date, start: toHHMM(m.s), end: toHHMM(m.e), part: i + 1, parts: mine.length }),
    );
    const last = mine[mine.length - 1];
    if (remaining <= 0) endOf.set(t.id, { date: last.date, min: last.e });
    else {
      endOf.set(t.id, null);
      const until = t.deadline && !deadlinePassed ? `avant l'échéance du ${formatShort(t.deadline)}` : `sur les ${opts.horizonDays} prochains jours`;
      issues.push(
        placed > 0
          ? { taskId: t.id, kind: "partial", message: `« ${t.title} » : ${formatDuration(placed)} sur ${formatDuration(t.durationMin)} trouvées ${until}. Il manque ${formatDuration(remaining)}.` }
          : { taskId: t.id, kind: "no_slot", message: `« ${t.title} » (${formatDuration(t.durationMin)}) ne tient dans aucune plage libre ${until}.` },
      );
    }
  };

  ordered.forEach((t) => place(t, new Set()));

  const plannedMin = result.reduce((s, r) => s + (minutesOf(r.end === "24:00" ? "23:59" : r.end) - minutesOf(r.start)), 0);
  if (requiredMin > availableMin) {
    issues.unshift({
      taskId: null,
      kind: "overload",
      message: `Tu dois planifier ${formatDuration(requiredMin)} de travail, mais seulement ${formatDuration(availableMin)} sont libres sur ${opts.horizonDays} jours.${flexibleMin ? ` Tes activités flexibles représentent ${formatDuration(flexibleMin)} : c'est la première marge à arbitrer.` : ""}`,
    });
  }

  return {
    sessions: result.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
    issues,
    requiredMin,
    plannedMin,
    availableMin,
    flexibleMin,
    placedTaskIds: [...endOf.entries()].filter(([, v]) => v).map(([k]) => k),
  };
}
