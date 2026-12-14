export type Importance = "low" | "medium" | "high" | "critical";
export type TaskStatus = "pending" | "in_progress" | "done";

export interface Task {
  id: string;
  title: string;
  description: string | null;
  importance: Importance;
  durationMin: number;
  deadline: string | null; // YYYY-MM-DD
  projectId: string | null;
  dependsOn: string | null; // task that must be finished first
  scheduledDate: string | null; // YYYY-MM-DD, day the work is planned
  preferredTime: string | null; // HH:MM
  status: TaskStatus;
  postponeCount: number;
  lastPostponeReason: string | null;
  createdAt: string;
  updatedAt: string;
  /** Real start timestamp. Optional until the SQLite migration and store update are completed. */
  startedAt?: string | null;
  completedAt: string | null;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  deadline: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TaskEventType = "created" | "started" | "completed" | "reopened" | "postponed" | "edited" | "missed" | "planned";

export interface TaskEvent {
  id: string;
  taskId: string;
  type: TaskEventType;
  reason: string | null;
  note: string | null;
  fromDate: string | null;
  toDate: string | null;
  createdAt: string;
}

export type TaskInput = Pick<
  Task,
  "title" | "description" | "importance" | "durationMin" | "deadline" | "projectId" | "dependsOn" | "scheduledDate" | "preferredTime"
>;
export type ProjectInput = Pick<Project, "name" | "description" | "deadline">;

export const IMPORTANCE_LABEL: Record<Importance, string> = {
  low: "Faible",
  medium: "Moyenne",
  high: "Haute",
  critical: "Critique",
};
export const IMPORTANCE_WEIGHT: Record<Importance, number> = { low: 1, medium: 2, high: 3, critical: 4 };

export const POSTPONE_REASONS = [
  "Manque de temps",
  "Imprévu",
  "Difficulté imprévue",
  "Manque de concentration",
  "Fatigue",
  "Autre",
] as const;

export type BlockKind = "free" | "course" | "fixed" | "sleep" | "flexible";

/** Weekly template block (weekday set) or one-off change for a date (date set). */
export interface ScheduleBlock {
  id: string;
  weekday: number | null; // 0 = lundi … 6 = dimanche
  date: string | null;
  op: "add" | "cancel"; // cancel = hide template block `refId` on `date`
  refId: string | null;
  kind: BlockKind;
  title: string;
  start: string; // HH:MM
  end: string; // HH:MM, may be <= start for overnight blocks
  createdAt: string;
  updatedAt: string;
}
export type BlockInput = Pick<ScheduleBlock, "weekday" | "date" | "kind" | "title" | "start" | "end">;

/** A planned work session of a task (a task may have several). */
export interface Session {
  id: string;
  taskId: string;
  date: string;
  start: string;
  end: string;
  createdAt: string;
}

export const BLOCK_KIND_LABEL: Record<BlockKind, string> = {
  free: "Plage libre",
  course: "Cours",
  fixed: "Engagement fixe",
  sleep: "Sommeil",
  flexible: "Activité flexible",
};
export const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

export type SettingKey =
  | "break_min"
  | "buffer_min"
  | "max_session"
  | "min_session"
  | "review_time"
  | "last_review"
  | "user_name"
  | "onboarded"
  | "theme"
  | "notif_sessions"
  | "notif_lead_minutes"
  | "notif_late_interval"
  | "notif_late_window"
  | "notif_deadlines"
  | "notif_review"
  | "day_end";

export const DEFAULT_SETTINGS: Record<SettingKey, string> = {
  user_name: "",
  onboarded: "0",
  theme: "system",
  notif_sessions: "1",
  notif_lead_minutes: "7,5,2,1,0",
  notif_late_interval: "5",
  notif_late_window: "60",
  notif_deadlines: "1",
  notif_review: "1",
  day_end: "22:00",
  break_min: "10",
  buffer_min: "10",
  max_session: "90",
  min_session: "25",
  review_time: "21:00",
  last_review: "",
};
