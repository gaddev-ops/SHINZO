import { Project, ScheduleBlock, Session, Task, TaskEvent } from "@/src/domain/types";

export interface Snapshot {
  tasks: Task[];
  projects: Project[];
  events: TaskEvent[];
  settings: Record<string, string>;
  blocks: ScheduleBlock[];
  sessions: Session[];
}

/** Persistence port. Native = SQLite (driver.ts), web preview = localStorage (driver.web.ts). */
export interface DataDriver {
  loadAll(): Promise<Snapshot>;
  saveTask(t: Task): Promise<void>;
  /**
   * Persist one task transition and its history event as a single operation.
   * If provided, expectedStatus must match the stored task status; otherwise
   * the operation must fail without committing either change.
   *
   * Required on both SQLite and web persistence drivers.
   */
  saveTaskWithEvent(task: Task, event: TaskEvent, expectedStatus?: Task["status"]): Promise<void>;
  deleteTask(id: string): Promise<void>;
  saveProject(p: Project): Promise<void>;
  deleteProject(id: string, withTasks: boolean): Promise<void>;
  addEvent(e: TaskEvent): Promise<void>;
  setSetting(key: string, value: string): Promise<void>;
  saveBlocks(b: ScheduleBlock[]): Promise<void>;
  deleteBlocks(ids: string[]): Promise<void>;
  /** Deletes sessions of `taskIds` dated >= fromDate, then inserts `next`. */
  replaceSessions(taskIds: string[], fromDate: string, next: Session[]): Promise<void>;
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
export const nowIso = () => new Date().toISOString();
