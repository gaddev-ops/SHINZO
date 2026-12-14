// Local (on-device) reminders. No server, no push token.
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { addDays, formatShort, fromKey, minutesOf, todayKey } from "@/src/domain/dates";
import { Session, SettingKey, Task } from "@/src/domain/types";
import { parseLeads, parseLateInterval, parseLateWindow, planTaskReminders } from "./planner";
import { createLatestOnlyQueue } from "./syncQueue";

export const notificationsSupported = true;

/** Diagnostic timestamps use the device clock and never require a network connection. */
export interface ReminderDeliveryDiagnostic {
  identifier: string;
  title: string;
  expectedAt: number;
  observedAt: number;
  delayMinutes: number;
}

export function getReminderDeliveryDiagnostic(notification: Notifications.Notification): ReminderDeliveryDiagnostic | null {
  const expectedAt = notification.request.content.data?.scheduledFor;
  if (typeof expectedAt !== "number" || !Number.isFinite(expectedAt)) return null;
  const observedAt = notification.date;
  if (typeof observedAt !== "number" || !Number.isFinite(observedAt)) return null;
  return {
    identifier: notification.request.identifier,
    title: notification.request.content.title ?? "",
    expectedAt,
    observedAt,
    delayMinutes: Math.round(((observedAt - expectedAt) / 60000) * 10) / 10,
  };
}

// Android 8+ binds sounds to immutable notification channels. Use new IDs for the sound-enabled version.
export type ReminderSoundKind = "before" | "start" | "late" | "deadline" | "review";

export const SOUND_CHANNELS: Record<ReminderSoundKind, { id: string; name: string; sound: string }> = {
  before: { id: "shinzo-before-v1", name: "Avant une tâche", sound: "shinzo_before.wav" },
  start: { id: "shinzo-start-v1", name: "Début d'une tâche", sound: "shinzo_start.wav" },
  late: { id: "shinzo-late-v1", name: "Tâches en retard", sound: "shinzo_late.wav" },
  deadline: { id: "shinzo-deadline-v1", name: "Échéances importantes", sound: "shinzo_deadline.wav" },
  review: { id: "shinzo-review-v1", name: "Bilan du soir", sound: "shinzo_review.wav" },
};

// Confirmation feedback for task actions performed from the Android home widget.
// The widget runs in a headless context, so it cannot rely on a foreground audio player.
export type WidgetTaskAction = "SHINZO_START" | "SHINZO_FINISH";
export const WIDGET_ACTION_CHANNELS: Record<WidgetTaskAction, { id: string; name: string; sound: string }> = {
  SHINZO_START: { id: "shinzo-task-action-start-v1", name: "Tâche commencée depuis le widget", sound: "shinzo_task_begin.wav" },
  SHINZO_FINISH: { id: "shinzo-task-action-finish-v1", name: "Tâche terminée depuis le widget", sound: "shinzo_task_finish.wav" },
};

/** Display a short Android confirmation (and custom sound) only after a successful widget action. */
export async function notifyWidgetAction(action: WidgetTaskAction, taskTitle: string, taskId: string): Promise<void> {
  if (Platform.OS !== "android") return;
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return; // Android notification permission may be disabled.
  const channel = WIDGET_ACTION_CHANNELS[action];
  await Notifications.setNotificationChannelAsync(channel.id, {
    name: channel.name,
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: channel.sound,
  });
  await Notifications.scheduleNotificationAsync({
    content: {
      title: action === "SHINZO_START" ? "Tâche commencée" : "Tâche terminée",
      body: taskTitle,
      sound: channel.sound,
      data: { route: `/task/${taskId}` },
    },
    // An immediate, channel-aware trigger for Android 8+.
    trigger: { channelId: channel.id },
  });
}

async function ensureNotificationChannels() {
  if (Platform.OS !== "android") return;
  for (const channel of [...Object.values(SOUND_CHANNELS), ...Object.values(WIDGET_ACTION_CHANNELS)]) {
    await Notifications.setNotificationChannelAsync(channel.id, {
      name: channel.name,
      importance: Notifications.AndroidImportance.HIGH,
      sound: channel.sound,
    });
  }
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export interface PermissionState {
  granted: boolean;
  canAskAgain: boolean;
  undetermined: boolean;
}

const toState = (p: Notifications.NotificationPermissionsStatus): PermissionState => ({
  granted: p.granted,
  canAskAgain: p.canAskAgain,
  undetermined: p.status === "undetermined",
});

export async function getPermission(): Promise<PermissionState> {
  return toState(await Notifications.getPermissionsAsync());
}

export async function requestPermission(): Promise<PermissionState> {
  await ensureNotificationChannels();
  return toState(await Notifications.requestPermissionsAsync());
}

interface SyncInput {
  tasks: Task[];
  sessions: Session[];
  setting: (k: SettingKey) => string;
}

const at = (day: string, min: number) => {
  const d = fromKey(day);
  d.setHours(Math.floor(min / 60), min % 60, 0, 0);
  return d;
};

/** Coalesce overlapping updates and apply the newest task snapshot last. */
export const syncNotifications = createLatestOnlyQueue<SyncInput, number>(performSync);

async function performSync({ tasks, sessions, setting }: SyncInput, isOutdated: () => boolean): Promise<number> {
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted || isOutdated()) return 0;
  await ensureNotificationChannels();
  if (isOutdated()) return 0;
  // Reconcile only SHINZO reminders: do not wipe and recreate every alarm on app resume.
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  if (isOutdated()) return 0;

  const now = Date.now();
  const today = todayKey();
  const horizon = addDays(today, 7);
  const jobs: { date: Date; title: string; body: string; route: string; kind: ReminderSoundKind }[] = [];
  const pending = tasks.filter((t) => t.status === "pending");

  if (setting("notif_sessions") === "1") {
    const planned = planTaskReminders({
      tasks, sessions,
      leads: parseLeads(setting("notif_lead_minutes")),
      lateInterval: parseLateInterval(setting("notif_late_interval")),
      lateWindow: parseLateWindow(setting("notif_late_window")),
      now,
    });
    jobs.push(...planned);
  }

  if (setting("notif_deadlines") === "1") {
    pending
      .filter((t) => t.deadline && t.deadline >= today && t.deadline <= horizon && (t.importance === "high" || t.importance === "critical"))
      .forEach((t) => {
        const d = t.deadline as string;
        jobs.push({ date: at(addDays(d, -1), 18 * 60), title: "Échéance demain", body: `« ${t.title} » est attendue pour demain (${formatShort(d)}).`, route: `/task/${t.id}`, kind: "deadline" });
        jobs.push({ date: at(d, 8 * 60 + 30), title: "Échéance aujourd'hui", body: `« ${t.title} » doit être terminée aujourd'hui.`, route: `/task/${t.id}`, kind: "deadline" });
      });
  }

  // Leave one slot for the recurring daily review; schedule nearest reminders first.
  const limit = setting("notif_review") === "1" ? 55 : 56;
  const future = jobs.filter((j) => j.date.getTime() > now + 30_000).sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, limit);
  // A stable identifier prevents a foreground sync from postponing existing reminders.
  // Include the content so editing a task replaces its outdated notification.
  const keyFor = (j: typeof future[number]) => {
    const raw = `${j.date.getTime()}|${j.kind}|${j.route}|${j.title}|${j.body}`;
    let hash = 2166136261;
    for (let i = 0; i < raw.length; i++) hash = Math.imul(hash ^ raw.charCodeAt(i), 16777619);
    return `shinzo-reminder-${(hash >>> 0).toString(16)}`;
  };
  const desired = new Map(future.map((j) => [keyFor(j), j]));
  const reviewId = "shinzo-daily-review-v2";
  const reviewEnabled = setting("notif_review") === "1";
  const reviewMinutes = minutesOf(setting("review_time"));
  const oldReview = existing.find((r) => r.identifier === reviewId);
  const oldReviewTrigger = oldReview?.trigger as { hour?: number; minute?: number } | undefined;
  const reviewUnchanged = Boolean(oldReview && oldReviewTrigger?.hour === Math.floor(reviewMinutes / 60) && oldReviewTrigger?.minute === reviewMinutes % 60);

  for (const request of existing) {
    if (isOutdated()) return 0;
    const id = request.identifier;
    const isOurLegacyReminder = typeof request.content.data?.route === "string" &&
      (Object.values(SOUND_CHANNELS).some((channel) => (request.trigger as { channelId?: string })?.channelId === channel.id));
    if ((id.startsWith("shinzo-reminder-") && !desired.has(id)) ||
        (id === reviewId && (!reviewEnabled || !reviewUnchanged)) ||
        (isOurLegacyReminder && !id.startsWith("shinzo-reminder-") && id !== reviewId)) {
      await Notifications.cancelScheduledNotificationAsync(id);
    }
  }
  const existingIds = new Set(existing.map((r) => r.identifier));
  for (const [identifier, j] of desired) {
    if (isOutdated()) return 0;
    if (existingIds.has(identifier)) continue;
    const channel = SOUND_CHANNELS[j.kind];
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: j.title, body: j.body, sound: channel.sound, data: { route: j.route, scheduledFor: j.date.getTime() } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: j.date, channelId: channel.id },
    });
  }

  // Diagnose native scheduling: each reminder must retain its own trigger time.
  // Android may still defer delivery when exact alarms are disabled or battery restrictions apply.
  if (__DEV__) {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const dates = scheduled.map((request) => ({
      title: request.content.title,
      trigger: request.trigger,
    }));
    console.info("[SHINZO reminders] scheduled native triggers", dates);
  }

  let count = future.length;
  if (isOutdated()) return 0;
  if (reviewEnabled) {
    const m = reviewMinutes;
    if (!reviewUnchanged) await Notifications.scheduleNotificationAsync({
      identifier: reviewId,
      content: { title: "Bilan du soir", body: "Fais le point sur ta journée : ce qui est fait, ce qui reste.", sound: SOUND_CHANNELS.review.sound, data: { route: "/review" } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: Math.floor(m / 60), minute: m % 60, channelId: SOUND_CHANNELS.review.id },
    });
    count += 1;
  }
  return count;
}

/** Log delivery latency while the app is running, without changing reminder scheduling. */
export function addDeliveryDiagnosticListener() {
  const sub = Notifications.addNotificationReceivedListener((notification) => {
    const diagnostic = getReminderDeliveryDiagnostic(notification);
    if (diagnostic && __DEV__) console.info("[SHINZO delivery]", diagnostic);
  });
  return () => sub.remove();
}

export function addResponseListener(onRoute: (route: string) => void) {
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const route = r.notification.request.content.data?.route;
    if (typeof route === "string") onRoute(route);
  });
  return () => sub.remove();
}
