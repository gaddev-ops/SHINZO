import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, StyleSheet, View } from "react-native";

import { notificationsSupported, PermissionState, getPermission, requestPermission } from "@/src/notifications";
import { useTheme } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { radius, spacing } from "@/src/ui/tokens";

/** Pre-permission explanation + request, with Settings fallback when blocked. */
export function ReminderPermission() {
  const { colors } = useTheme();
  const [perm, setPerm] = useState<PermissionState | null>(null);
  const [asked, setAsked] = useState(false);

  const refresh = useCallback(() => {
    getPermission().then(setPerm).catch(() => {});
  }, []);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener("change", (s) => s === "active" && refresh());
    return () => sub.remove();
  }, [refresh]);

  if (!notificationsSupported) {
    return (
      <AppText variant="caption" tone="muted" testID="reminders-web-note">
        Les rappels fonctionnent sur le téléphone (Android). Ils ne sont pas disponibles dans l&apos;aperçu web.
      </AppText>
    );
  }
  if (!perm) return null;
  if (perm.granted) {
    return (
      <AppText variant="caption" tone="success" testID="reminders-enabled">
        Rappels actifs sur cet appareil.
      </AppText>
    );
  }

  const blocked = !perm.canAskAgain && !perm.undetermined;
  return (
    <View style={[styles.box, { backgroundColor: colors.brandTertiary }]} testID="reminders-permission-box">
      <AppText variant="label">
        {blocked
          ? "Les notifications sont bloquées. Active-les dans les réglages Android pour recevoir tes rappels."
          : asked
            ? "Sans autorisation, SHINZO ne peut pas te prévenir avant une session ni te rappeler le bilan du soir."
            : "SHINZO te prévient avant chaque session, la veille des échéances importantes et à l'heure du bilan du soir. Rien d'autre."}
      </AppText>
      {blocked ? (
        <Button label="Ouvrir les réglages" compact onPress={() => Linking.openSettings()} testID="reminders-open-settings-button" />
      ) : (
        <Button
          label="Activer les rappels"
          compact
          onPress={async () => {
            setAsked(true);
            setPerm(await requestPermission());
          }}
          testID="reminders-enable-button"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: spacing.md, borderRadius: radius.md, gap: spacing.sm, marginTop: spacing.sm },
});
