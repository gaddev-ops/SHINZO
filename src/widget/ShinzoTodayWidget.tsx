'use no memo';
import React from "react";
import { FlexWidget, TextWidget } from "react-native-android-widget";
import type { WidgetModel, WidgetTask } from "./model";

type Props = { model: WidgetModel; message?: string };

function TaskCard({ task }: { task: WidgetTask }) {
  const active = task.status === "in_progress";
  return (
    <FlexWidget
      style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#1B2732", borderRadius: 10, padding: 9, marginTop: 7 }}
    >
      <FlexWidget style={{ flex: 1, flexDirection: "column", marginRight: 8 }}>
        <TextWidget text={task.title.length > 35 ? task.title.slice(0, 34) + "…" : task.title} style={{ color: "#FFFFFF", fontWeight: "bold", fontSize: 13 }} />
        <TextWidget text={active ? "En cours" : task.blocked ? "Dépendance non terminée" : task.time} style={{ color: active ? "#7BD2AF" : "#B0C1D0", fontSize: 10, marginTop: 2 }} />
      </FlexWidget>
      {active ? (
        <FlexWidget
          clickAction="SHINZO_FINISH"
          clickActionData={{ taskId: task.id }}
          accessibilityLabel={`Terminer ${task.title}`}
          style={{ backgroundColor: "#2D735F", borderRadius: 9, paddingHorizontal: 11, paddingVertical: 9 }}
        >
          <TextWidget text="Terminer" style={{ color: "#FFFFFF", fontWeight: "bold", fontSize: 11 }} />
        </FlexWidget>
      ) : task.blocked ? (
        <TextWidget text="Bloquée" style={{ color: "#B0C1D0", fontSize: 11 }} />
      ) : (
        <FlexWidget
          clickAction="SHINZO_START"
          clickActionData={{ taskId: task.id }}
          accessibilityLabel={`Commencer ${task.title}`}
          style={{ backgroundColor: "#356C91", borderRadius: 9, paddingHorizontal: 11, paddingVertical: 9 }}
        >
          <TextWidget text="Commencer" style={{ color: "#FFFFFF", fontWeight: "bold", fontSize: 11 }} />
        </FlexWidget>
      )}
    </FlexWidget>
  );
}

export function ShinzoTodayWidget({ model, message }: Props) {
  const dateLabel = model.day.split("-").reverse().join("/");
  return (
    <FlexWidget style={{ width: "match_parent", height: "match_parent", backgroundColor: "#111820", borderRadius: 18, padding: 13, flexDirection: "column" }}>
      <FlexWidget style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <TextWidget text="SHINZO  •  AUJOURD’HUI" style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "bold", letterSpacing: 1 }} />
        <TextWidget text={dateLabel} style={{ color: "#AFC0CF", fontSize: 10 }} />
      </FlexWidget>
      <FlexWidget style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 7 }}>
        <TextWidget text={`${model.done}/${model.total} terminées`} style={{ color: "#77D0A5", fontSize: 12 }} />
        <TextWidget text={`${model.inProgress} en cours`} style={{ color: "#B0C1D0", fontSize: 12 }} />
      </FlexWidget>
      {model.tasks.length === 0 ? (
        <FlexWidget style={{ paddingVertical: 25, alignItems: "center" }}>
          <TextWidget text="Aucune tâche en attente aujourd’hui" style={{ color: "#D1E0EB", fontSize: 12 }} />
        </FlexWidget>
      ) : model.tasks.map((task) => <TaskCard key={task.id} task={task} />)}
      {message ? <TextWidget text={message} style={{ color: "#F0BE73", fontSize: 10, marginTop: 6 }} /> : null}
    </FlexWidget>
  );
}
