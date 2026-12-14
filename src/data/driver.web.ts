// Web preview fallback only. SQLite in the browser needs special server headers
// the preview cannot provide, so the same data model is persisted in localStorage.
// The Android / iOS app always uses SQLite (driver.ts).
import { DataDriver, Snapshot } from "./types";

const KEY = "shinzo_db_v1";
const empty = (): Snapshot => ({ tasks: [], projects: [], events: [], settings: {}, blocks: [], sessions: [] });

function read(): Snapshot {
  const raw = globalThis.localStorage?.getItem(KEY);
  if (!raw) return empty();
  const s: Snapshot = { ...empty(), ...JSON.parse(raw) };
  s.tasks = s.tasks.map((t) => ({ ...t, dependsOn: t.dependsOn ?? null, startedAt: t.startedAt ?? null }));
  return s;
}
function write(s: Snapshot) {
  if (!globalThis.localStorage) throw new Error("Stockage local indisponible : modifications non enregistrées");
  globalThis.localStorage.setItem(KEY, JSON.stringify(s));
}
async function mutate(fn: (s: Snapshot) => void) {
  const s = read();
  fn(s);
  write(s);
}

export const driver: DataDriver = {
  async loadAll() {
    return read();
  },
  saveTask: (t) =>
    mutate((s) => {
      const i = s.tasks.findIndex((x) => x.id === t.id);
      if (i >= 0) s.tasks[i] = t;
      else s.tasks.unshift(t);
    }),
  // Update task and history in one snapshot write; never persist a partial transition.
  saveTaskWithEvent: (task, event, expectedStatus) =>
    mutate((s) => {
      if (event.taskId !== task.id) {
        throw new Error("L'événement ne correspond pas à la tâche");
      }

      const i = s.tasks.findIndex((t) => t.id === task.id);
      if (expectedStatus !== undefined && (i < 0 || s.tasks[i].status !== expectedStatus)) {
        throw new Error("La tâche a changé d'état. Recharge les données avant de réessayer.");
      }

      // Match SQLite's task_events primary-key uniqueness: reject duplicate event IDs.
      if (s.events.some((e) => e.id === event.id)) {
        throw new Error("Cet événement a déjà été enregistré");
      }

      if (i >= 0) s.tasks[i] = task;
      else s.tasks.unshift(task);
      s.events.unshift(event);
    }),
  deleteTask: (id) =>
    mutate((s) => {
      s.tasks = s.tasks.filter((t) => t.id !== id);
      s.events = s.events.filter((e) => e.taskId !== id);
      s.sessions = s.sessions.filter((x) => x.taskId !== id);
    }),
  saveProject: (p) =>
    mutate((s) => {
      const i = s.projects.findIndex((x) => x.id === p.id);
      if (i >= 0) s.projects[i] = p;
      else s.projects.unshift(p);
    }),
  deleteProject: (id, withTasks) =>
    mutate((s) => {
      if (withTasks) {
        const ids = new Set(s.tasks.filter((t) => t.projectId === id).map((t) => t.id));
        s.tasks = s.tasks.filter((t) => !ids.has(t.id));
        s.events = s.events.filter((e) => !ids.has(e.taskId));
        s.sessions = s.sessions.filter((x) => !ids.has(x.taskId));
      } else {
        s.tasks = s.tasks.map((t) => (t.projectId === id ? { ...t, projectId: null } : t));
      }
      s.projects = s.projects.filter((p) => p.id !== id);
    }),
  addEvent: (e) =>
    mutate((s) => {
      s.events.unshift(e);
    }),
  saveBlocks: (list) =>
    mutate((s) => {
      for (const b of list) {
        const i = s.blocks.findIndex((x) => x.id === b.id);
        if (i >= 0) s.blocks[i] = b;
        else s.blocks.push(b);
      }
    }),
  deleteBlocks: (ids) =>
    mutate((s) => {
      const set = new Set(ids);
      s.blocks = s.blocks.filter((b) => !set.has(b.id) && !(b.refId && set.has(b.refId)));
    }),
  replaceSessions: (taskIds, fromDate, next) =>
    mutate((s) => {
      const set = new Set(taskIds);
      s.sessions = [...s.sessions.filter((x) => !(set.has(x.taskId) && x.date >= fromDate)), ...next];
    }),
  setSetting: (key, value) =>
    mutate((s) => {
      s.settings[key] = value;
    }),
};
