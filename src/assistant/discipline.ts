// Rule-based discipline assistant. Pure functions, no UI: can later be
// replaced or augmented by an AI provider behind the same signature.
import { diffDays, formatDuration, todayKey } from "@/src/domain/dates";
import {
  byPriority,
  dayProgress,
  overdueTasks,
  tasksForDay,
  unconfirmedTasks,
  upcomingDeadlines,
} from "@/src/domain/selectors";
import { Session, Task } from "@/src/domain/types";

export type Tone = "neutral" | "warning" | "critical" | "positive";
export interface AssistantMessage {
  tone: Tone;
  text: string;
}

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

export function disciplineMessage(
  tasks: Task[],
  ctx: { sessions: Session[]; availableMin: number; conflicts: number },
): AssistantMessage {
  const today = todayKey();
  const todays = tasksForDay(tasks, today, ctx.sessions);
  const progress = dayProgress(todays);

  const active = tasks.filter((t) => t.status === "in_progress");
  if (active.length) {
    const t = [...active].sort(byPriority)[0];
    return {
      tone: "neutral",
      text: `« ${t.title} » est en cours. Termine-la lorsque le travail est réellement achevé.`,
    };
  }

  const repeated = tasks
    .filter((t) => t.status === "pending" && t.postponeCount >= 2)
    .sort((a, b) => b.postponeCount - a.postponeCount)[0];
  if (repeated) {
    return {
      tone: "critical",
      text: `« ${repeated.title} » a déjà été reportée ${repeated.postponeCount} fois. Une nouvelle organisation est nécessaire.`,
    };
  }

  const overdue = overdueTasks(tasks, today);
  if (overdue.length) {
    return {
      tone: "critical",
      text: `${overdue.length} ${plural(overdue.length, "tâche a dépassé son", "tâches ont dépassé leur")} échéance. Termine-${plural(overdue.length, "la", "les")} ou fixe une nouvelle date aujourd'hui.`,
    };
  }

  if (ctx.conflicts) {
    return {
      tone: "warning",
      text: `${ctx.conflicts} session${ctx.conflicts > 1 ? "s sont" : " est"} en conflit avec tes engagements. Le planning doit être réorganisé.`,
    };
  }

  const available = ctx.availableMin;
  if (progress.remainingMin > 0 && progress.remainingMin > available) {
    return {
      tone: "warning",
      text: `Tu as prévu ${formatDuration(progress.remainingMin)} de travail, mais seulement ${formatDuration(available)} ${plural(available, "est disponible", "sont disponibles")}. Choisis ce qui doit être reporté.`,
    };
  }

  const urgent = upcomingDeadlines(tasks, 3, today).filter((t) => t.importance === "high" || t.importance === "critical");
  if (urgent.length) {
    const t = urgent[0];
    const d = diffDays(t.deadline as string, today);
    const when = d === 0 ? "aujourd'hui" : d === 1 ? "demain" : `dans ${d} jours`;
    return { tone: "warning", text: `L'échéance de « ${t.title} » arrive ${when}. Cette tâche doit devenir prioritaire.` };
  }

  const unconfirmed = unconfirmedTasks(tasks, today);
  if (unconfirmed.length) {
    return {
      tone: "neutral",
      text: `${unconfirmed.length} ${plural(unconfirmed.length, "tâche passée n'a", "tâches passées n'ont")} pas été confirmée${plural(unconfirmed.length, "", "s")}. Indique ce qui a réellement été fait.`,
    };
  }

  if (!todays.length) {
    return { tone: "neutral", text: "Aucune tâche n'est prévue aujourd'hui. Définis au moins une priorité avant de commencer." };
  }

  if (progress.done === progress.total) {
    return { tone: "positive", text: "Le plan du jour est respecté. Prépare dès maintenant la journée de demain." };
  }

  const next = [...todays].filter((t) => t.status === "pending").sort(byPriority)[0];
  if (!next) return { tone: "neutral", text: "Aucune tâche en attente pour le moment." };
  return {
    tone: "neutral",
    text: `Prochaine étape : « ${next.title} ». Concentre-toi sur elle avant toute autre chose.`,
  };
}

export function greeting(name: string): string {
  const h = new Date().getHours();
  const base = h >= 18 || h < 4 ? "Bonsoir" : "Bonjour";
  return name ? `${base}, ${name}` : base;
}
