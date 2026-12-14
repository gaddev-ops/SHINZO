import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

import { setThemePreference, ThemePreference } from "@/src/theme";
import {
  BlockInput,
  DEFAULT_SETTINGS,
  Project,
  ProjectInput,
  ScheduleBlock,
  Session,
  SettingKey,
  Task,
  TaskEvent,
  TaskEventType,
  TaskInput,
} from "@/src/domain/types";
import type { ProposedSession } from "@/src/engine/scheduler";
import { driver } from "./driver";
import { playTaskActionSound } from "@/src/audio/taskActionSounds";
import { newId, nowIso, Snapshot } from "./types";

type Status = "loading" | "ready" | "error";

interface Store extends Snapshot {
  status: Status;
  error: string | null;
  setting: (key: SettingKey) => string;
  reload: () => Promise<void>;
  createTask: (input: TaskInput) => Promise<Task>;
  updateTask: (id: string, input: TaskInput) => Promise<void>;
  startTask: (id: string) => Promise<Task>;
  finishTask: (id: string) => Promise<Task>;
  toggleComplete: (id: string) => Promise<Task>;
  postponeTask: (id: string, args: { toDate: string; reason: string; note: string | null }) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  createProject: (input: ProjectInput) => Promise<Project>;
  updateProject: (id: string, input: ProjectInput) => Promise<void>;
  deleteProject: (id: string, withTasks: boolean) => Promise<void>;
  setSetting: (key: SettingKey, value: string) => Promise<void>;
  saveBlock: (input: BlockInput, id?: string) => Promise<void>;
  addBlocks: (inputs: BlockInput[]) => Promise<void>;
  deleteBlock: (id: string) => Promise<void>;
  setBlockCancelled: (blockId: string, date: string, cancelled: boolean) => Promise<void>;
  applyPlan: (args: { proposed: ProposedSession[]; taskIds: string[]; fromDate: string; reasons?: Record<string, string> }) => Promise<void>;
  recordMissed: (id: string, reason: string, note: string | null) => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot>({ tasks: [], projects: [], events: [], settings: {}, blocks: [], sessions: [] });
  // Prevent overlapping lifecycle operations on the same task before React re-renders.
  const lifecycleLocks = useRef(new Set<string>());

  const reload = useCallback(async () => {
    setStatus((st) => (st === "ready" ? st : "loading"));
    try {
      const s = await driver.loadAll();
      setSnap(s);
      setThemePreference((s.settings.theme as ThemePreference) || "system");
      setError(null);
      setStatus("ready");
    } catch (e: any) {
      setError(String(e?.message ?? e));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Widget clicks may modify SQLite while the app is in the background.
  // Refresh the visible React state when the user returns.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") void reload();
    });
    return () => subscription.remove();
  }, [reload]);

  const logEvent = useCallback(async (taskId: string, type: TaskEventType, extra: Partial<TaskEvent> = {}) => {
    const ev: TaskEvent = {
      id: newId(),
      taskId,
      type,
      reason: null,
      note: null,
      fromDate: null,
      toDate: null,
      createdAt: nowIso(),
      ...extra,
    };
    await driver.addEvent(ev);
    setSnap((s) => ({ ...s, events: [ev, ...s.events] }));
  }, []);

  const findTask = useCallback(
    (id: string) => {
      const t = snap.tasks.find((x) => x.id === id);
      if (!t) throw new Error("Tâche introuvable");
      return t;
    },
    [snap.tasks],
  );

  // Read the authoritative persisted version for lifecycle actions. React's
  // render snapshot can be stale when start/finish/reopen are called back-to-back.
  // The driver's expectedStatus check still guards changes between this read and commit.
  const findLifecycleTask = useCallback(async (id: string): Promise<Task> => {
    const persisted = await driver.loadAll();
    const task = persisted.tasks.find((t) => t.id === id);
    if (!task) throw new Error("Tâche introuvable");
    return task;
  }, []);

  const putTask = useCallback(async (t: Task) => {
    await driver.saveTask(t);
    setSnap((s) => {
      const exists = s.tasks.some((x) => x.id === t.id);
      return { ...s, tasks: exists ? s.tasks.map((x) => (x.id === t.id ? t : x)) : [t, ...s.tasks] };
    });
  }, []);

  // Commit both the task transition and its history entry before updating React.
  // Never fall back to separate writes: that would reintroduce partial transitions.
  const persistLifecycleTransition = useCallback(async (
    next: Task,
    eventType: TaskEventType,
    expectedStatus: Task["status"],
  ): Promise<void> => {
    if (!driver.saveTaskWithEvent) {
      throw new Error("Le stockage ne prend pas en charge les transitions atomiques");
    }

    const event: TaskEvent = {
      id: newId(),
      taskId: next.id,
      type: eventType,
      reason: null,
      note: null,
      fromDate: null,
      toDate: null,
      createdAt: next.updatedAt,
    };

    await driver.saveTaskWithEvent(next, event, expectedStatus);
    setSnap((s) => ({
      ...s,
      tasks: s.tasks.map((t) => (t.id === next.id ? next : t)),
      events: [event, ...s.events],
    }));
    // A confirmation is audible only after the task AND event are committed.
    if (eventType === "started" || eventType === "completed") {
      void playTaskActionSound(eventType);
    }
  }, []);

  const withLifecycleLock = useCallback(async (id: string, action: () => Promise<Task>): Promise<Task> => {
    if (lifecycleLocks.current.has(id)) throw new Error("Une opération est déjà en cours sur cette tâche");
    lifecycleLocks.current.add(id);
    try {
      return await action();
    } finally {
      lifecycleLocks.current.delete(id);
    }
  }, []);

  const value = useMemo<Store>(
    () => ({
      ...snap,
      status,
      error,
      reload,
      setting: (key) => snap.settings[key] ?? DEFAULT_SETTINGS[key],

      createTask: async (input) => {
        const now = nowIso();
        const t: Task = {
          ...input,
          id: newId(),
          status: "pending",
          postponeCount: 0,
          lastPostponeReason: null,
          createdAt: now,
          updatedAt: now,
          startedAt: null,
          completedAt: null,
        };
        const event: TaskEvent = {
          id: newId(),
          taskId: t.id,
          type: "created",
          reason: null,
          note: null,
          fromDate: null,
          toDate: null,
          createdAt: now,
        };
        // A newly created task and its history entry must persist together.
        // Only publish the new task to React after the atomic write succeeds.
        await driver.saveTaskWithEvent(t, event);
        setSnap((s) => ({
          ...s,
          tasks: [t, ...s.tasks],
          events: [event, ...s.events],
        }));
        return t;
      },

      updateTask: async (id, input) => {
        // Read the persisted task so a delayed React render cannot overwrite
        // a recently committed lifecycle transition with an older status.
        const current = await findLifecycleTask(id);
        const now = nowIso();
        const next: Task = { ...current, ...input, updatedAt: now };
        const event: TaskEvent = {
          id: newId(),
          taskId: id,
          type: "edited",
          reason: null,
          note: null,
          fromDate: null,
          toDate: null,
          createdAt: now,
        };

        // A task edit and its history entry must either both persist or neither.
        await driver.saveTaskWithEvent(next, event, current.status);
        setSnap((s) => ({
          ...s,
          tasks: s.tasks.map((t) => (t.id === id ? next : t)),
          events: [event, ...s.events],
        }));
      },

      startTask: (id) => withLifecycleLock(id, async () => {
        const t = await findLifecycleTask(id);
        if (t.status !== "pending") throw new Error("Seule une tâche planifiée peut être commencée");
        if (t.dependsOn) {
          const persisted = await driver.loadAll();
          const dependency = persisted.tasks.find((item) => item.id === t.dependsOn);
          if (!dependency || dependency.status !== "done") {
            throw new Error("Termine d'abord la tâche précédente");
          }
        }
        const now = nowIso();
        const next: Task = {
          ...t,
          status: "in_progress",
          startedAt: now,
          completedAt: null,
          updatedAt: now,
        };
        await persistLifecycleTransition(next, "started", "pending");
        return next;
      }),

      finishTask: (id) => withLifecycleLock(id, async () => {
        const t = await findLifecycleTask(id);
        if (t.status !== "in_progress" || !t.startedAt) {
          throw new Error("Il faut commencer la tâche avant de la terminer");
        }
        const now = nowIso();
        const next: Task = {
          ...t,
          status: "done",
          completedAt: now,
          updatedAt: now,
        };
        await persistLifecycleTransition(next, "completed", "in_progress");
        return next;
      }),

      // Backward-compatible action: only reopen a completed task.
      // A pending task must be started and then finished through the dedicated actions.
      toggleComplete: (id) => withLifecycleLock(id, async () => {
        const t = await findLifecycleTask(id);
        if (t.status !== "done") {
          throw new Error("Seule une tâche terminée peut être rouverte");
        }
        const now = nowIso();
        const next: Task = {
          ...t,
          status: "pending",
          startedAt: null,
          completedAt: null,
          updatedAt: now,
        };
        await persistLifecycleTransition(next, "reopened", "done");
        return next;
      }),

      postponeTask: (id, { toDate, reason, note }) => withLifecycleLock(id, async () => {
        const t = await findLifecycleTask(id);
        if (t.status !== "pending") throw new Error("Seule une tâche planifiée peut être reportée");
        const now = nowIso();
        // A postponement never changes the deadline or the lifecycle status.
        const next: Task = {
          ...t,
          scheduledDate: toDate,
          postponeCount: t.postponeCount + 1,
          lastPostponeReason: reason,
          updatedAt: now,
        };
        const event: TaskEvent = {
          id: newId(), taskId: id, type: "postponed", reason, note,
          fromDate: t.scheduledDate, toDate, createdAt: now,
        };
        await driver.saveTaskWithEvent(next, event, "pending");
        setSnap((s) => ({
          ...s,
          tasks: s.tasks.map((x) => x.id === id ? next : x),
          events: [event, ...s.events],
        }));
        return next;
      }).then(() => undefined),

      deleteTask: async (id) => {
        await driver.deleteTask(id);
        setSnap((s) => ({
          ...s,
          tasks: s.tasks.filter((t) => t.id !== id),
          events: s.events.filter((e) => e.taskId !== id),
          sessions: s.sessions.filter((x) => x.taskId !== id),
        }));
      },

      createProject: async (input) => {
        const now = nowIso();
        const p: Project = { ...input, id: newId(), createdAt: now, updatedAt: now };
        await driver.saveProject(p);
        setSnap((s) => ({ ...s, projects: [p, ...s.projects] }));
        return p;
      },

      updateProject: async (id, input) => {
        const p = snap.projects.find((x) => x.id === id);
        if (!p) throw new Error("Projet introuvable");
        const next = { ...p, ...input, updatedAt: nowIso() };
        await driver.saveProject(next);
        setSnap((s) => ({ ...s, projects: s.projects.map((x) => (x.id === id ? next : x)) }));
      },

      deleteProject: async (id, withTasks) => {
        await driver.deleteProject(id, withTasks);
        setSnap((s) => {
          const removed = new Set(withTasks ? s.tasks.filter((t) => t.projectId === id).map((t) => t.id) : []);
          return {
            ...s,
            projects: s.projects.filter((p) => p.id !== id),
            tasks: s.tasks
              .filter((t) => !removed.has(t.id))
              .map((t) => (t.projectId === id ? { ...t, projectId: null } : t)),
            events: s.events.filter((e) => !removed.has(e.taskId)),
            sessions: s.sessions.filter((x) => !removed.has(x.taskId)),
          };
        });
      },

      saveBlock: async (input, id) => {
        const now = nowIso();
        const prev = id ? snap.blocks.find((b) => b.id === id) : undefined;
        const b: ScheduleBlock = {
          ...input,
          id: prev?.id ?? newId(),
          op: "add",
          refId: null,
          createdAt: prev?.createdAt ?? now,
          updatedAt: now,
        };
        await driver.saveBlocks([b]);
        setSnap((s) => ({ ...s, blocks: prev ? s.blocks.map((x) => (x.id === b.id ? b : x)) : [...s.blocks, b] }));
      },

      addBlocks: async (inputs) => {
        const now = nowIso();
        const list: ScheduleBlock[] = inputs.map((i) => ({ ...i, id: newId(), op: "add", refId: null, createdAt: now, updatedAt: now }));
        await driver.saveBlocks(list);
        setSnap((s) => ({ ...s, blocks: [...s.blocks, ...list] }));
      },

      deleteBlock: async (id) => {
        await driver.deleteBlocks([id]);
        setSnap((s) => ({ ...s, blocks: s.blocks.filter((b) => b.id !== id && b.refId !== id) }));
      },

      setBlockCancelled: async (blockId, date, cancelled) => {
        const existing = snap.blocks.find((b) => b.op === "cancel" && b.refId === blockId && b.date === date);
        if (cancelled && !existing) {
          const ref = snap.blocks.find((b) => b.id === blockId);
          if (!ref) return;
          const now = nowIso();
          const c: ScheduleBlock = { ...ref, id: newId(), weekday: null, date, op: "cancel", refId: blockId, createdAt: now, updatedAt: now };
          await driver.saveBlocks([c]);
          setSnap((s) => ({ ...s, blocks: [...s.blocks, c] }));
        } else if (!cancelled && existing) {
          await driver.deleteBlocks([existing.id]);
          setSnap((s) => ({ ...s, blocks: s.blocks.filter((b) => b.id !== existing.id) }));
        }
      },

      applyPlan: async ({ proposed, taskIds, fromDate, reasons }) => {
        // A delayed planner must not rewrite tasks that have since started or finished.
        const selected = new Set(taskIds);
        if (proposed.some((session) => !selected.has(session.taskId))) {
          throw new Error("Le planning contient une tâche hors de la sélection");
        }
        const persisted = await driver.loadAll();
        for (const id of selected) {
          const current = persisted.tasks.find((task) => task.id === id);
          if (!current || current.status !== "pending" || lifecycleLocks.current.has(id)) {
            throw new Error("Le planning ne peut modifier que les tâches en attente");
          }
        }
        const now = nowIso();
        const next: Session[] = proposed.map((p) => ({ id: newId(), taskId: p.taskId, date: p.date, start: p.start, end: p.end, createdAt: now }));
        await driver.replaceSessions(taskIds, fromDate, next);
        const firstDay = new Map<string, string>();
        next.forEach((x) => {
          const d = firstDay.get(x.taskId);
          if (!d || x.date < d) firstDay.set(x.taskId, x.date);
        });
        const ids = new Set(taskIds);
        const updated: Task[] = [];
        for (const t of persisted.tasks) {
          const day = firstDay.get(t.id);
          if (!day) continue;
          const reason = reasons?.[t.id];
          const u: Task = {
            ...t,
            scheduledDate: day,
            preferredTime: null,
            postponeCount: reason ? t.postponeCount + 1 : t.postponeCount,
            lastPostponeReason: reason ?? t.lastPostponeReason,
            updatedAt: now,
          };
          await driver.saveTask(u);
          await logEvent(t.id, reason ? "postponed" : "planned", { reason: reason ?? null, fromDate: t.scheduledDate, toDate: day });
          updated.push(u);
        }
        const byId = new Map(updated.map((u) => [u.id, u]));
        setSnap((s) => ({
          ...s,
          tasks: s.tasks.map((t) => byId.get(t.id) ?? t),
          sessions: [...s.sessions.filter((x) => !(ids.has(x.taskId) && x.date >= fromDate)), ...next],
        }));
      },

      recordMissed: (id, reason, note) => withLifecycleLock(id, async () => {
        const t = await findLifecycleTask(id);
        if (t.status !== "pending") throw new Error("Une tâche commencée ne peut pas être déclarée non réalisée");
        const now = nowIso();
        // No status change: the task waits for a new plan without erasing actual work.
        const next: Task = {
          ...t, scheduledDate: null, preferredTime: null,
          lastPostponeReason: reason, updatedAt: now,
        };
        const event: TaskEvent = {
          id: newId(), taskId: id, type: "missed", reason, note,
          fromDate: t.scheduledDate, toDate: null, createdAt: now,
        };
        await driver.saveTaskWithEvent(next, event, "pending");
        setSnap((s) => ({
          ...s,
          tasks: s.tasks.map((x) => x.id === id ? next : x),
          events: [event, ...s.events],
        }));
        return next;
      }).then(() => undefined),

      setSetting: async (key, val) => {
        await driver.setSetting(key, val);
        setSnap((s) => ({ ...s, settings: { ...s.settings, [key]: val } }));
        if (key === "theme") setThemePreference(val as ThemePreference);
      },
    }),
    [snap, status, error, reload, putTask, logEvent, findTask, findLifecycleTask, withLifecycleLock, persistLifecycleTransition],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error("useData must be used inside DataProvider");
  return v;
}
