import { useEffect } from "react";
import { requestWidgetUpdate } from "react-native-android-widget";
import { useData } from "@/src/data/store";
import { buildWidgetModel } from "./model";
import { ShinzoTodayWidget } from "./ShinzoTodayWidget";

/** Keep every home-screen instance in sync after ordinary in-app edits. */
export function WidgetSync() {
  const { tasks, status } = useData();
  useEffect(() => {
    if (status !== "ready") return;
    void Promise.resolve(requestWidgetUpdate({
      widgetName: "ShinzoToday",
      renderWidget: () => <ShinzoTodayWidget model={buildWidgetModel(tasks)} />,
    })).catch((error) => console.warn("SHINZO: actualisation du widget échouée", error));
  }, [tasks, status]);
  return null;
}
