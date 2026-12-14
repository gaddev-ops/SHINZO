// Expo Router remains the application entry point. Android widgets are registered alongside it.
import "expo-router/entry";
import { Platform } from "react-native";

if (Platform.OS === "android") {
  // Keep Android-only runtime out of iOS/web execution.
  const { registerWidgetTaskHandler } = require("react-native-android-widget");
  const { widgetTaskHandler } = require("./src/widget/widgetTaskHandler");
  registerWidgetTaskHandler(widgetTaskHandler);
}
