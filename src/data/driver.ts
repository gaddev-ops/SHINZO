// SQLite persistence (Android / iOS). Data lives in shinzo.db on the device.
import * as SQLite from "expo-sqlite";

import { Project, ScheduleBlock, Session, Task, TaskEvent } from "@/src/domain/types";
import { DataDriver, Snapshot } from "./types";

const SCHEMA_VERSION = 3;
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function migrate(db: SQLite.SQLiteDatabase) {
  await db.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  const version = row?.user_version ?? 0;
  if (version < 1) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        deadline TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        importance TEXT NOT NULL,
        duration_min INTEGER NOT NULL,
        deadline TEXT,
        project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
        scheduled_date TEXT,
        preferred_time TEXT,
        status TEXT NOT NULL,
        postpone_count INTEGER NOT NULL DEFAULT 0,
        last_postpone_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT
      );
      CREATE TABLE IF NOT EXISTS task_events (
        id TEXT PRIMARY KEY NOT NULL,
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        reason TEXT,
        note TEXT,
        from_date TEXT,
        to_date TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_scheduled ON tasks(scheduled_date);
      CREATE INDEX IF NOT EXISTS idx_events_task ON task_events(task_id);
    `);
  }
  if (version < 2) {
    const cols = await db.getAllAsync<{ name: string }>("PRAGMA table_info(tasks)");
    if (!cols.some((c) => c.name === "depends_on")) await db.execAsync("ALTER TABLE tasks ADD COLUMN depends_on TEXT");
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS blocks (
        id TEXT PRIMARY KEY NOT NULL,
        weekday INTEGER,
        date TEXT,
        op TEXT NOT NULL,
        ref_id TEXT,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY NOT NULL,
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_task ON sessions(task_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(date);
      CREATE INDEX IF NOT EXISTS idx_blocks_date ON blocks(date);
    `);
  }
  if (version < 3) {
    const cols = await db.getAllAsync<{ name: string }>("PRAGMA table_info(tasks)");
    if (!cols.some((c) => c.name === "started_at")) {
      await db.execAsync("ALTER TABLE tasks ADD COLUMN started_at TEXT");
    }
  }
  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

function getDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync("shinzo.db");
      await migrate(db);
      return db;
    })().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

const rowToTask = (r: any): Task => ({
  id: r.id,
  title: r.title,
  description: r.description,
  importance: r.importance,
  durationMin: r.duration_min,
  deadline: r.deadline,
  projectId: r.project_id,
  dependsOn: r.depends_on ?? null,
  scheduledDate: r.scheduled_date,
  preferredTime: r.preferred_time,
  status: r.status,
  postponeCount: r.postpone_count,
  lastPostponeReason: r.last_postpone_reason,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  startedAt: r.started_at ?? null,
  completedAt: r.completed_at,
});

const rowToProject = (r: any): Project => ({
  id: r.id,
  name: r.name,
  description: r.description,
  deadline: r.deadline,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const rowToBlock = (r: any): ScheduleBlock => ({
  id: r.id,
  weekday: r.weekday,
  date: r.date,
  op: r.op,
  refId: r.ref_id,
  kind: r.kind,
  title: r.title,
  start: r.start_time,
  end: r.end_time,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const rowToSession = (r: any): Session => ({
  id: r.id,
  taskId: r.task_id,
  date: r.date,
  start: r.start_time,
  end: r.end_time,
  createdAt: r.created_at,
});

const rowToEvent = (r: any): TaskEvent => ({
  id: r.id,
  taskId: r.task_id,
  type: r.type,
  reason: r.reason,
  note: r.note,
  fromDate: r.from_date,
  toDate: r.to_date,
  createdAt: r.created_at,
});

export const driver: DataDriver = {
  async loadAll(): Promise<Snapshot> {
    const db = await getDb();
    const [tasks, projects, events, settings, blocks, sessions] = await Promise.all([
      db.getAllAsync("SELECT * FROM tasks ORDER BY created_at DESC"),
      db.getAllAsync("SELECT * FROM projects ORDER BY created_at DESC"),
      db.getAllAsync("SELECT * FROM task_events ORDER BY created_at DESC"),
      db.getAllAsync<{ key: string; value: string }>("SELECT * FROM settings"),
      db.getAllAsync("SELECT * FROM blocks ORDER BY start_time"),
      db.getAllAsync("SELECT * FROM sessions ORDER BY date, start_time"),
    ]);
    return {
      tasks: tasks.map(rowToTask),
      projects: projects.map(rowToProject),
      events: events.map(rowToEvent),
      settings: Object.fromEntries(settings.map((s) => [s.key, s.value])),
      blocks: blocks.map(rowToBlock),
      sessions: sessions.map(rowToSession),
    };
  },

  async saveTask(t) {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO tasks (id, title, description, importance, duration_min, deadline, project_id, scheduled_date,
        preferred_time, status, postpone_count, last_postpone_reason, created_at, updated_at, completed_at, depends_on, started_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, description=excluded.description,
        importance=excluded.importance, duration_min=excluded.duration_min, deadline=excluded.deadline,
        project_id=excluded.project_id, scheduled_date=excluded.scheduled_date, preferred_time=excluded.preferred_time,
        status=excluded.status, postpone_count=excluded.postpone_count, last_postpone_reason=excluded.last_postpone_reason,
        updated_at=excluded.updated_at, completed_at=excluded.completed_at, depends_on=excluded.depends_on,
        started_at=excluded.started_at`,
      [
        t.id, t.title, t.description, t.importance, t.durationMin, t.deadline, t.projectId, t.scheduledDate,
        t.preferredTime, t.status, t.postponeCount, t.lastPostponeReason, t.createdAt, t.updatedAt, t.completedAt,
        t.dependsOn, t.startedAt ?? null,
      ],
    );
  },

  /**
   * Atomically persist a task transition and its history entry.
   * All reads and writes use the exclusive transaction handle (not `db`),
   * so a failed event insertion also rolls back the task update.
   */
  async saveTaskWithEvent(t, event, expectedStatus) {
    if (event.taskId !== t.id) {
      throw new Error("L'événement ne correspond pas à la tâche");
    }

    const db = await getDb();
    await db.withExclusiveTransactionAsync(async (txn) => {
      const previous = await txn.getFirstAsync<{ status: Task["status"] }>(
        "SELECT status FROM tasks WHERE id = ?",
        [t.id],
      );
      if (expectedStatus !== undefined && previous?.status !== expectedStatus) {
        throw new Error("La tâche a changé d'état. Recharge les données avant de réessayer.");
      }

      await txn.runAsync(
        `INSERT INTO tasks (id, title, description, importance, duration_min, deadline, project_id, scheduled_date,
          preferred_time, status, postpone_count, last_postpone_reason, created_at, updated_at, completed_at, depends_on, started_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET title=excluded.title, description=excluded.description,
          importance=excluded.importance, duration_min=excluded.duration_min, deadline=excluded.deadline,
          project_id=excluded.project_id, scheduled_date=excluded.scheduled_date, preferred_time=excluded.preferred_time,
          status=excluded.status, postpone_count=excluded.postpone_count, last_postpone_reason=excluded.last_postpone_reason,
          updated_at=excluded.updated_at, completed_at=excluded.completed_at, depends_on=excluded.depends_on,
          started_at=excluded.started_at`,
        [
          t.id, t.title, t.description, t.importance, t.durationMin, t.deadline, t.projectId, t.scheduledDate,
          t.preferredTime, t.status, t.postponeCount, t.lastPostponeReason, t.createdAt, t.updatedAt, t.completedAt,
          t.dependsOn, t.startedAt ?? null,
        ],
      );

      await txn.runAsync(
        "INSERT INTO task_events (id, task_id, type, reason, note, from_date, to_date, created_at) VALUES (?,?,?,?,?,?,?,?)",
        [event.id, event.taskId, event.type, event.reason, event.note, event.fromDate, event.toDate, event.createdAt],
      );
    });
  },

  async deleteTask(id) {
    const db = await getDb();
    await db.runAsync("DELETE FROM tasks WHERE id = ?", [id]);
  },

  async saveProject(p) {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO projects (id, name, description, deadline, created_at, updated_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description,
        deadline=excluded.deadline, updated_at=excluded.updated_at`,
      [p.id, p.name, p.description, p.deadline, p.createdAt, p.updatedAt],
    );
  },

  async deleteProject(id, withTasks) {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      if (withTasks) await db.runAsync("DELETE FROM tasks WHERE project_id = ?", [id]);
      else await db.runAsync("UPDATE tasks SET project_id = NULL WHERE project_id = ?", [id]);
      await db.runAsync("DELETE FROM projects WHERE id = ?", [id]);
    });
  },

  async addEvent(e) {
    const db = await getDb();
    await db.runAsync(
      "INSERT INTO task_events (id, task_id, type, reason, note, from_date, to_date, created_at) VALUES (?,?,?,?,?,?,?,?)",
      [e.id, e.taskId, e.type, e.reason, e.note, e.fromDate, e.toDate, e.createdAt],
    );
  },

  async saveBlocks(list) {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      for (const b of list) {
        await db.runAsync(
          `INSERT INTO blocks (id, weekday, date, op, ref_id, kind, title, start_time, end_time, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET weekday=excluded.weekday, date=excluded.date, op=excluded.op, ref_id=excluded.ref_id,
            kind=excluded.kind, title=excluded.title, start_time=excluded.start_time, end_time=excluded.end_time,
            updated_at=excluded.updated_at`,
          [b.id, b.weekday, b.date, b.op, b.refId, b.kind, b.title, b.start, b.end, b.createdAt, b.updatedAt],
        );
      }
    });
  },

  async deleteBlocks(ids) {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      for (const id of ids) await db.runAsync("DELETE FROM blocks WHERE id = ? OR ref_id = ?", [id, id]);
    });
  },

  async replaceSessions(taskIds, fromDate, next) {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      for (const id of taskIds) await db.runAsync("DELETE FROM sessions WHERE task_id = ? AND date >= ?", [id, fromDate]);
      for (const s of next) {
        await db.runAsync(
          "INSERT INTO sessions (id, task_id, date, start_time, end_time, created_at) VALUES (?,?,?,?,?,?)",
          [s.id, s.taskId, s.date, s.start, s.end, s.createdAt],
        );
      }
    });
  },

  async setSetting(key, value) {
    const db = await getDb();
    await db.runAsync(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [key, value],
    );
  },
};
