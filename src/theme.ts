// SHINZO design tokens. Keys match the "color" block of /app/design_guidelines.json.
// Light, dark and automatic (system) themes. The user preference is held in a
// tiny external store so every useTheme() consumer re-renders on change.

import { useMemo, useSyncExternalStore } from "react";
import { Appearance, ImageStyle, StyleSheet, TextStyle, useColorScheme, ViewStyle } from "react-native";

export type ColorScheme = "light" | "dark";
export type ThemePreference = "system" | "light" | "dark";

const light = {
  surface: "#F5F6F8",
  onSurface: "#172337",
  surfaceSecondary: "#FFFFFF",
  onSurfaceSecondary: "#172337",
  surfaceTertiary: "#ECEFF3",
  onSurfaceTertiary: "#3A4658",
  surfaceInverse: "#172337",
  onSurfaceInverse: "#FFFFFF",
  muted: "#5F6B7D",

  brand: "#356C91",
  onBrand: "#FFFFFF",
  brandPrimary: "#356C91",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#E1EBF2",
  onBrandSecondary: "#2A5674",
  brandTertiary: "#F0F5F9",
  onBrandTertiary: "#356C91",

  success: "#2F7D4F",
  onSuccess: "#FFFFFF",
  successSoft: "#E3F1E8",
  warning: "#A86A12",
  onWarning: "#FFFFFF",
  warningSoft: "#F7EEDC",
  error: "#C2413A",
  onError: "#FFFFFF",
  errorSoft: "#F8E5E3",
  info: "#356C91",
  onInfo: "#FFFFFF",

  impLow: "#8A97A8",
  impMedium: "#356C91",
  impHigh: "#A86A12",
  impCritical: "#C2413A",

  border: "#E3E7EC",
  borderStrong: "#CBD3DC",
  divider: "#E9ECF0",
  overlay: "rgba(23,35,55,0.42)",
};

export type ThemeColors = typeof light;

const dark: ThemeColors = {
  surface: "#151C26",
  onSurface: "#F2F5F7",
  surfaceSecondary: "#222D3A",
  onSurfaceSecondary: "#F2F5F7",
  surfaceTertiary: "#2D3B49",
  onSurfaceTertiary: "#D5DDE4",
  surfaceInverse: "#F2F5F7",
  onSurfaceInverse: "#111820",
  muted: "#8B9DAF",

  brand: "#7DAFD0",
  onBrand: "#151C26",
  brandPrimary: "#7DAFD0",
  onBrandPrimary: "#151C26",
  brandSecondary: "#2D475C",
  onBrandSecondary: "#A9CBE2",
  brandTertiary: "#243748",
  onBrandTertiary: "#7DAFD0",

  success: "#5DBB82",
  onSuccess: "#111820",
  successSoft: "#1C3329",
  warning: "#E0B04A",
  onWarning: "#111820",
  warningSoft: "#3A3020",
  error: "#F07167",
  onError: "#111820",
  errorSoft: "#3B2326",
  info: "#7DAFD0",
  onInfo: "#111820",

  impLow: "#6F8091",
  impMedium: "#7DAFD0",
  impHigh: "#E0B04A",
  impCritical: "#F07167",

  border: "#2D3A47",
  borderStrong: "#3E4F61",
  divider: "#283440",
  overlay: "rgba(0,0,0,0.55)",
};

export const themes: { light: ThemeColors; dark: ThemeColors } = { light, dark };

let preference: ThemePreference = "system";
const listeners = new Set<() => void>();

export function setThemePreference(next: ThemePreference) {
  preference = next;
  // Keeps native chrome (pickers, status bar defaults) aligned. Not on web.
  Appearance.setColorScheme?.(next === "system" ? ("unspecified" as any) : next);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, () => preference, () => preference);
}

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const pref = useThemePreference();
  const scheme: ColorScheme = pref === "system" ? (system === "dark" ? "dark" : "light") : pref;
  return { scheme, colors: themes[scheme] };
}

export function makeStyles<T extends { [k: string]: ViewStyle | TextStyle | ImageStyle }>(
  factory: (colors: ThemeColors) => T,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}
