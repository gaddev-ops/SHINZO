import { SettingKey } from "@/src/domain/types";
import { PlanOptions } from "./scheduler";

export const planOptions = (setting: (k: SettingKey) => string, horizonDays = 14): PlanOptions => ({
  breakMin: Number(setting("break_min")),
  bufferMin: Number(setting("buffer_min")),
  maxSessionMin: Number(setting("max_session")),
  minSessionMin: Number(setting("min_session")),
  horizonDays,
});
