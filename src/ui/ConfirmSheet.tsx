import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/src/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { radius, spacing } from "./tokens";

export interface SheetAction {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  testID: string;
}

/** Bottom confirmation sheet, used instead of native alerts. */
export function ConfirmSheet({
  visible,
  title,
  message,
  actions,
  onClose,
}: {
  visible: boolean;
  title: string;
  message?: string;
  actions: SheetAction[];
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable testID="sheet-backdrop" style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose} />
      <View
        testID="confirm-sheet"
        style={[
          styles.sheet,
          { backgroundColor: colors.surfaceSecondary, paddingBottom: insets.bottom + spacing.md, borderColor: colors.border },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
        <AppText variant="headline">{title}</AppText>
        {message ? (
          <AppText variant="body" tone="muted" style={styles.message}>
            {message}
          </AppText>
        ) : null}
        <View style={styles.actions}>
          {actions.map((a) => (
            <Button key={a.testID} label={a.label} variant={a.variant ?? "secondary"} onPress={a.onPress} testID={a.testID} />
          ))}
          <Button label="Annuler" variant="ghost" onPress={onClose} testID="sheet-cancel-button" />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  handle: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, marginBottom: spacing.md },
  message: { marginTop: spacing.sm },
  actions: { gap: spacing.sm, marginTop: spacing.lg },
});
