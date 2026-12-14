import { Image, StyleSheet, View } from "react-native";

const illustrations = {
  home: require("../../assets/images/shinzo/home.webp"),
  planning: require("../../assets/images/shinzo/planning.webp"),
  tasks: require("../../assets/images/shinzo/tasks.webp"),
  projects: require("../../assets/images/shinzo/projects.webp"),
  stats: require("../../assets/images/shinzo/stats.webp"),
};

/** Decorative local illustrations. Never overlay essential content on them. */
export function ScenicBanner({ screen, compact = false }: { screen: keyof typeof illustrations; compact?: boolean }) {
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.frame, compact ? styles.compact : styles.hero]}>
    <Image source={illustrations[screen]} resizeMode="cover" style={styles.image} fadeDuration={0} />
  </View>;
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden", borderRadius: 14, backgroundColor: "#1B2A3A", marginBottom: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(106, 130, 150, 0.16)" },
  hero: { height: 128 },
  compact: { height: 86, marginHorizontal: 16, marginTop: 4, marginBottom: 8 },
  image: { width: "100%", height: "100%" },
});
