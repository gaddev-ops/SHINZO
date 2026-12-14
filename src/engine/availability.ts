// Time-availability primitives for the planning engine. Pure, UI-free.
import { addDays, fromKey, minutesOf } from "@/src/domain/dates";
import { BlockKind, ScheduleBlock, Session } from "@/src/domain/types";

export interface Interval {
  start: number; // minutes from 00:00
  end: number;
}

export const weekdayOf = (day: string) => (fromKey(day).getDay() + 6) % 7; // 0 = lundi
export const toHHMM = (m: number) => {
  const v = Math.max(0, Math.min(24 * 60, Math.round(m)));
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
};
export const len = (iv: Interval[]) => iv.reduce((s, i) => s + (i.end - i.start), 0);

export function merge(list: Interval[]): Interval[] {
  const s = [...list].filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of s) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

export function subtract(base: Interval[], cut: Interval[]): Interval[] {
  let res = merge(base);
  for (const c of merge(cut)) {
    const next: Interval[] = [];
    for (const r of res) {
      if (c.end <= r.start || c.start >= r.end) next.push(r);
      else {
        if (c.start > r.start) next.push({ start: r.start, end: c.start });
        if (c.end < r.end) next.push({ start: c.end, end: r.end });
      }
    }
    res = next;
  }
  return res;
}

export interface DayBlock {
  key: string;
  blockId: string;
  kind: BlockKind;
  title: string;
  start: number;
  end: number;
  oneOff: boolean;
}

/** Template blocks for the weekday + one-off blocks, minus blocks cancelled for that date. Handles overnight blocks. */
export function blocksForDay(blocks: ScheduleBlock[], day: string): DayBlock[] {
  const prevDay = addDays(day, -1);
  const wd = weekdayOf(day);
  const prevWd = (wd + 6) % 7;
  const cancelled = (date: string) =>
    new Set(blocks.filter((b) => b.op === "cancel" && b.date === date).map((b) => b.refId));
  const cToday = cancelled(day);
  const cPrev = cancelled(prevDay);
  const out: DayBlock[] = [];
  for (const b of blocks) {
    if (b.op !== "add") continue;
    const s = minutesOf(b.start);
    const e = minutesOf(b.end);
    const overnight = e <= s;
    const onDay = b.date ? b.date === day : b.weekday === wd && !cToday.has(b.id);
    const onPrev = b.date ? b.date === prevDay : b.weekday === prevWd && !cPrev.has(b.id);
    const base = { blockId: b.id, kind: b.kind, title: b.title, oneOff: !!b.date };
    if (onDay) out.push({ ...base, key: `${b.id}-d`, start: s, end: overnight ? 1440 : e });
    if (overnight && onPrev && e > 0) out.push({ ...base, key: `${b.id}-p`, start: 0, end: e });
  }
  return out.sort((a, b) => a.start - b.start);
}

const HARD: BlockKind[] = ["sleep", "course", "fixed", "flexible"];

/** Free working windows of a day: free blocks minus commitments (with buffer), minus busy intervals, after `fromMin`. */
export function freeWindows(
  blocks: ScheduleBlock[],
  day: string,
  busy: Interval[],
  bufferMin: number,
  fromMin = 0,
): Interval[] {
  const db = blocksForDay(blocks, day);
  const free = db.filter((b) => b.kind === "free").map(({ start, end }) => ({ start, end }));
  const hard = db
    .filter((b) => HARD.includes(b.kind))
    .map((b) => {
      const buf = b.kind === "course" || b.kind === "fixed" ? bufferMin : 0;
      return { start: b.start - buf, end: b.end + buf };
    });
  return subtract(free, [...hard, ...busy, { start: 0, end: fromMin }]).filter((i) => i.end - i.start >= 5);
}

export const flexibleMinutes = (blocks: ScheduleBlock[], day: string) =>
  len(merge(blocksForDay(blocks, day).filter((b) => b.kind === "flexible")));

export const sessionInterval = (s: Pick<Session, "start" | "end">): Interval => ({
  start: minutesOf(s.start),
  end: s.end === "24:00" ? 1440 : minutesOf(s.end),
});

/** Sessions (today and later) that no longer sit inside an available window, e.g. after an unexpected event. */
export function findConflicts(sessions: Session[], blocks: ScheduleBlock[], fromDay: string): Session[] {
  return sessions.filter((s) => {
    if (s.date < fromDay) return false;
    const win = freeWindows(blocks, s.date, [], 0);
    const iv = sessionInterval(s);
    return !win.some((w) => w.start <= iv.start && w.end >= iv.end);
  });
}
