import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { useTheme } from "@/src/theme";

export function ProgressBar({ value, color, height = 6, testID }: { value: number; color?: string; height?: number; testID?: string }) {
  const { colors } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(Math.max(0, Math.min(1, value)), { duration: 450 });
  }, [value, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View testID={testID} style={[styles.track, { height, borderRadius: height / 2, backgroundColor: colors.surfaceTertiary }]}>
      <Animated.View style={[styles.fill, { borderRadius: height / 2, backgroundColor: color ?? colors.brandPrimary }, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: "100%", overflow: "hidden" },
  fill: { height: "100%" },
});
