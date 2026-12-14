import { addDays as dfAddDays, differenceInCalendarDays, format, parseISO, startOfWeek } from "date-fns";
import { fr } from "date-fns/locale";

export const toKey = (d: Date) => format(d, "yyyy-MM-dd");
export const todayKey = () => toKey(new Date());
/** Local calendar day of an ISO timestamp (stored in UTC). */
export const localDay = (iso: string) => toKey(new Date(iso));
export const fromKey = (k: string) => parseISO(k);
export const addDays = (k: string, n: number) => toKey(dfAddDays(fromKey(k), n));
export const diffDays = (a: string, b: string) => differenceInCalendarDays(fromKey(a), fromKey(b));
export const weekStart = (k: string) => toKey(startOfWeek(fromKey(k), { weekStartsOn: 1 }));

export const formatLong = (k: string) => format(fromKey(k), "EEEE d MMMM", { locale: fr });
export const formatShort = (k: string) => format(fromKey(k), "d MMM", { locale: fr });
export const formatWeekday = (k: string) => format(fromKey(k), "EEE", { locale: fr }).replace(".", "");
export const formatDayNum = (k: string) => format(fromKey(k), "d");

export function relativeDay(k: string, today = todayKey()): string {
  const d = diffDays(k, today);
  if (d === 0) return "Aujourd'hui";
  if (d === 1) return "Demain";
  if (d === -1) return "Hier";
  if (d > 1 && d < 7) return `Dans ${d} j`;
  if (d < -1 && d > -7) return `Il y a ${-d} j`;
  return formatShort(k);
}

export function formatDuration(min: number): string {
  if (min <= 0) return "0 min";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

export const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const nowMinutes = () => {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
};
