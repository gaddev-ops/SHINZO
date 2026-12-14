import { Redirect, Tabs } from "expo-router";
import { useData } from "@/src/data/store";
import { NativeTabs } from "expo-router/native-tabs";
import { Platform, StyleSheet } from "react-native";

import { usesNativeTabs } from "@/src/navigation";
import { useTheme } from "@/src/theme";
import { Feather, IconName } from "@/src/ui/AppText";
import { fonts } from "@/src/ui/tokens";

const TABS: { name: string; label: string; icon: IconName; sf: string }[] = [
  { name: "index", label: "Accueil", icon: "home", sf: "house" },
  { name: "planning", label: "Planning", icon: "calendar", sf: "calendar" },
  { name: "tasks", label: "Tâches", icon: "check-square", sf: "checklist" },
  { name: "projects", label: "Projets", icon: "folder", sf: "folder" },
  { name: "stats", label: "Statistiques", icon: "bar-chart-2", sf: "chart.bar" },
];

export default function TabsLayout() {
  const { colors } = useTheme();
  const { setting } = useData();
  if (setting("onboarded") !== "1") return <Redirect href="/onboarding" />;

  if (usesNativeTabs) {
    return (
      <NativeTabs tintColor={colors.brandPrimary}>
        {TABS.map((t) => (
          <NativeTabs.Trigger key={t.name} name={t.name}>
            <NativeTabs.Trigger.Icon sf={t.sf as any} />
            <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandPrimary,
        tabBarInactiveTintColor: colors.muted,
        tabBarHideOnKeyboard: true,
        lazy: true,
        tabBarStyle: {
          backgroundColor: colors.surfaceSecondary,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          ...(Platform.OS === "web" ? { height: 68 } : { paddingTop: 4 }),
        },
        tabBarItemStyle: { alignSelf: "center" },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 10, letterSpacing: 0 },
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.label,
            tabBarAccessibilityLabel: `Ouvrir ${t.label}`,
            tabBarButtonTestID: `tab-${t.name}`,
            tabBarIcon: ({ color }) => <Feather name={t.icon} size={21} color={color} />,
          }}
        />
      ))}
    </Tabs>
  );
}
