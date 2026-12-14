import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";

import { useData } from "@/src/data/store";
import { addDeliveryDiagnosticListener, addResponseListener, syncNotifications } from "./index";

/** Keeps scheduled reminders in sync with local data and routes notification taps. */
export function NotificationSync() {
  const { tasks, sessions, settings, setting, status } = useData();
  const router = useRouter();

  const current = useRef({ tasks, sessions, setting, status });
  current.current = { tasks, sessions, setting, status };

  const reportSyncError = (error: unknown) => {
    console.warn("SHINZO : échec de synchronisation des rappels", error);
  };

  // Sync immediately when task state changes, especially when a task is started.
  useEffect(() => {
    if (status !== "ready") return;
    void syncNotifications({ tasks, sessions, setting }).catch(reportSyncError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, sessions, settings, status]);

  // Use the latest data snapshot when returning from Android settings/background.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      const snapshot = current.current;
      if (next === "active" && snapshot.status === "ready") {
        void syncNotifications({ tasks: snapshot.tasks, sessions: snapshot.sessions, setting: snapshot.setting }).catch(reportSyncError);
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => addResponseListener((route) => router.push(route as any)), [router]);
  useEffect(() => addDeliveryDiagnosticListener(), []);

  return null;
}
