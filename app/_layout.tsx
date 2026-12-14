import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, LogBox, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { ErrorBoundary } from "@/src/components/error-boundary";
import { DataProvider, useData } from "@/src/data/store";
import { NotificationSync } from "@/src/notifications/NotificationSync";
import { WidgetSync } from "@/src/widget/WidgetSync";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { queryClient } from "@/src/query-client";
import { useTheme } from "@/src/theme";
import { ToastProvider } from "@/src/ui/Toast";

LogBox.ignoreAllLogs(true);
SplashScreen.preventAutoHideAsync().catch(() => {});

function ThemedStack() {
  const { colors, scheme } = useTheme();
  const { status, error, reload } = useData();
  // No route renders before local data is loaded, so screens never initialise from an empty store.
  if (status !== "ready") {
    return (
      <View style={[styles.center, { backgroundColor: colors.surface }]}>
        <StatusBar style={scheme === "dark" ? "light" : "dark"} />
        {status === "loading" ? (
          <ActivityIndicator color={colors.brandPrimary} />
        ) : (
          <View testID="db-error-screen" style={styles.errorBox}>
            <AppText variant="headline">Impossible d&apos;ouvrir les données</AppText>
            <AppText variant="body" tone="muted" style={styles.errorText}>
              La base locale n&apos;a pas pu être chargée. {error}
            </AppText>
            <Button label="Réessayer" onPress={reload} testID="db-retry-button" />
          </View>
        )}
      </View>
    );
  }
  return (
    <>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <NotificationSync />
      <WidgetSync />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface }, animation: "slide_from_right" }}>
        <Stack.Screen name="task-form" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="project-form" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="postpone" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="block-form" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="plan" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="onboarding" options={{ animation: "fade" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  // Les polices Geist manquent dans l'export Emergent : aucune ressource
  // inexistante n'est requise pour permettre la compilation et l'affichage.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <KeyboardProvider>
            <DataProvider>
              <ToastProvider>
                <ThemedStack />
              </ToastProvider>
            </DataProvider>
          </KeyboardProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  errorBox: { alignItems: "center", gap: 16 },
  errorText: { textAlign: "center" },
});
