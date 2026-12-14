import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useData } from "@/src/data/store";
import { makeStyles } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Field } from "@/src/ui/Field";
import { spacing } from "@/src/ui/tokens";

const PRINCIPLES = [
  ["Planifier", "Une semaine type, des journées ajustables."],
  ["Exécuter", "Une priorité claire à chaque instant."],
  ["Mesurer", "Des faits, pas des impressions."],
];

export default function Onboarding() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { setSetting } = useData();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const finish = async (withName: boolean) => {
    setSaving(true);
    try {
      if (withName) await setSetting("user_name", name.trim().slice(0, 40));
      await setSetting("onboarded", "1");
      router.replace("/(tabs)");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.root}>
      <KeyboardAwareScrollView
        bottomOffset={96}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingTop: insets.top + spacing.xl }]}
      >
        <View style={s.brandRow}>
          <View style={s.mark} />
          <AppText variant="overline" tone="brand">
            SHINZO
          </AppText>
        </View>
        <AppText variant="display" style={s.hero}>
          Organise ton temps.{"\n"}Tiens tes engagements.
        </AppText>
        <AppText variant="body" tone="muted" style={s.lead}>
          Un assistant personnel de planification et de discipline. Tout reste sur ton téléphone, même hors connexion.
        </AppText>

        <View style={s.principles}>
          {PRINCIPLES.map(([t, d], i) => (
            <View key={t} style={s.principle}>
              <AppText variant="label" tone="muted" style={s.index}>
                {String(i + 1).padStart(2, "0")}
              </AppText>
              <View style={s.flex}>
                <AppText variant="bodyStrong">{t}</AppText>
                <AppText variant="caption" tone="muted">
                  {d}
                </AppText>
              </View>
            </View>
          ))}
        </View>

        <Field
          testID="onboarding-name-input"
          label="Comment dois-je t'appeler ?"
          placeholder="Ton prénom"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          returnKeyType="done"
          maxLength={40}
          onSubmitEditing={() => name.trim() && finish(true)}
        />
      </KeyboardAwareScrollView>
      <KeyboardStickyView offset={{ opened: insets.bottom - spacing.sm }}>
        <View style={[s.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Button
            label="Continuer"
            onPress={() => finish(true)}
            disabled={!name.trim()}
            loading={saving}
            testID="onboarding-continue-button"
          />
          <Button label="Plus tard" variant="ghost" onPress={() => finish(false)} testID="onboarding-skip-button" />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.xl },
  mark: { width: 10, height: 10, borderRadius: 2, backgroundColor: c.brandPrimary },
  hero: { marginBottom: spacing.md },
  lead: { marginBottom: spacing.xl, maxWidth: 360 },
  principles: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: c.divider,
    marginBottom: spacing.xl,
  },
  principle: {
    flexDirection: "row",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: c.divider,
  },
  index: { width: 24, fontVariant: ["tabular-nums"] },
  flex: { flex: 1, gap: 2 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.xs, backgroundColor: c.surface },
}));
