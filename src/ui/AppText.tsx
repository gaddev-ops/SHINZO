import { ComponentProps } from "react";
import { StyleSheet, Text, TextProps } from "react-native";
import { Feather } from "@react-native-vector-icons/feather";

import { ThemeColors, useTheme } from "@/src/theme";
import { fonts } from "./tokens";

export type IconName = ComponentProps<typeof Feather>["name"];
export { Feather };

type Variant = "display" | "title" | "headline" | "body" | "bodyStrong" | "label" | "caption" | "overline" | "metric";
type Tone = "default" | "muted" | "brand" | "success" | "warning" | "error" | "onBrand" | "inverse";

const variants = StyleSheet.create({
  display: { fontFamily: fonts.semibold, fontSize: 32, lineHeight: 38, letterSpacing: -0.8 },
  title: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.5 },
  headline: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, letterSpacing: -0.1 },
  label: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  overline: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 1.1, textTransform: "uppercase" },
  metric: { fontFamily: fonts.semibold, fontSize: 40, lineHeight: 46, letterSpacing: -1.4, fontVariant: ["tabular-nums"] },
});

const toneColor = (c: ThemeColors, t: Tone) =>
  ({
    default: c.onSurface,
    muted: c.muted,
    brand: c.brandPrimary,
    success: c.success,
    warning: c.warning,
    error: c.error,
    onBrand: c.onBrandPrimary,
    inverse: c.onSurfaceInverse,
  })[t];

export function AppText({
  variant = "body",
  tone = "default",
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: Tone }) {
  const { colors } = useTheme();
  return <Text {...rest} style={[variants[variant], { color: toneColor(colors, tone) }, style]} />;
}
