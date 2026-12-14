export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 18, pill: 999 } as const;
// Mode temporaire : les polices Geist ne figuraient pas dans les sources récupérées.
// Ces familles utilisent les polices natives du téléphone, sans fichier TTF.
// Pour restaurer Geist, consulter assets/fonts/README.txt.
import { Platform } from "react-native";

export const fonts = {
  regular: Platform.select({ ios: "System", android: "sans-serif", default: "sans-serif" }),
  medium: Platform.select({ ios: "System", android: "sans-serif-medium", default: "sans-serif" }),
  semibold: Platform.select({ ios: "System", android: "sans-serif-medium", default: "sans-serif" }),
  bold: Platform.select({ ios: "System", android: "sans-serif", default: "sans-serif" }),
} as const;
