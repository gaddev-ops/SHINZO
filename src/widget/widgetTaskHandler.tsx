import React from "react";
import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { driver } from "@/src/data/driver";
import { DEFAULT_SETTINGS, type SettingKey } from "@/src/domain/types";
import { notifyWidgetAction, syncNotifications } from "@/src/notifications";
import { applyWidgetAction } from "./lifecycle";
import { buildWidgetModel } from "./model";
import { ShinzoTodayWidget } from "./ShinzoTodayWidget";

/** Android executes this background task even when the visible UI is not open. */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetInfo.widgetName !== "ShinzoToday" || props.widgetAction === "WIDGET_DELETED") return;
  let message: string | undefined;
  if (props.widgetAction === "WIDGET_CLICK") {
    const action = props.clickAction;
    const taskId = props.clickActionData?.taskId;
    if ((action === "SHINZO_START" || action === "SHINZO_FINISH") && typeof taskId === "string") {
      try {
        await applyWidgetAction(action, taskId);
        // The task is now committed; no sound or confirmation on a failed transition.
        // Reschedule reminders without waiting for the main app to reopen.
        try {
          const current = await driver.loadAll();
          await syncNotifications({
            tasks: current.tasks,
            sessions: current.sessions,
            setting: (key: SettingKey) => current.settings[key] ?? DEFAULT_SETTINGS[key],
          });
        } catch (error) {
          console.warn("SHINZO widget: rappel non synchronisé", error);
          message = "Rappels à vérifier dans SHINZO";
        }
        // Headless widget sound uses a notification: the sound is heard even
        // when no React screen/audio player is running (if permitted by Android).
        try {
          const snapshot = await driver.loadAll();
          const title = snapshot.tasks.find((t) => t.id === taskId)?.title ?? "SHINZO";
          await notifyWidgetAction(action, title, taskId);
        } catch (error) {
          console.warn("SHINZO widget: retour sonore indisponible", error);
        }
      } catch (error) {
        console.warn("SHINZO widget: action refusée", error);
        message = "Action non effectuée : ouvre SHINZO";
      }
    }
  }
  try {
    const snapshot = await driver.loadAll();
    props.renderWidget(<ShinzoTodayWidget model={buildWidgetModel(snapshot.tasks)} message={message} />);
  } catch (error) {
    console.warn("SHINZO widget: lecture impossible", error);
    props.renderWidget(<ShinzoTodayWidget model={buildWidgetModel([])} message="Ouvre SHINZO pour actualiser" />);
  }
}
