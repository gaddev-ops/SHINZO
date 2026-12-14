import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Switch, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ReminderPermission } from "@/src/components/ReminderPermission";
import { ChipRow } from "@/src/ui/Chip";
import { useData } from "@/src/data/store";
import { SettingKey } from "@/src/domain/types";
import { LEAD_OPTIONS, parseLeads } from "@/src/notifications/planner";
import { makeStyles, ThemePreference, useTheme } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Card, Divider, SectionHeader } from "@/src/ui/Card";
import { Field } from "@/src/ui/Field";
import { StackHeader } from "@/src/ui/Headers";
import { TimeStrip } from "@/src/ui/Pickers";
import { Segmented } from "@/src/ui/Segmented";
import { useToast } from "@/src/ui/Toast";
import { spacing } from "@/src/ui/tokens";

const NOTIFS: { key: SettingKey; label: string; hint: string }[] = [
  { key: "notif_sessions", label: "Sessions de travail", hint: "Avant chaque tâche planifiée à une heure précise" },
  { key: "notif_deadlines", label: "Échéances importantes", hint: "Tâches hautes et critiques" },
  { key: "notif_review", label: "Bilan du soir", hint: "Confirmation des tâches de la journée" },
];

const PLAN_PARAMS: { key: SettingKey; label: string; values: number[] }[] = [
  { key: "break_min", label: "Pause entre deux sessions", values: [0, 5, 10, 15, 20] },
  { key: "buffer_min", label: "Marge autour des cours et engagements", values: [0, 10, 15, 30] },
  { key: "max_session", label: "Durée maximale d'une session", values: [45, 60, 90, 120] },
  { key: "min_session", label: "Durée minimale d'une session", values: [15, 25, 30, 45] },
];

export default function Settings() {
  const router = useRouter();
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { setting, setSetting, tasks, projects } = useData();
  const [name, setName] = useState(setting("user_name"));

  const saveName = async () => {
    const v = name.trim().slice(0, 40);
    if (v === setting("user_name")) return;
    await setSetting("user_name", v);
    toast("Prénom enregistré");
  };

  return (
    <View style={s.root}>
      <StackHeader title="Réglages" testIDPrefix="settings" />
      <KeyboardAwareScrollView
        bottomOffset={spacing.lg}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}
      >
        <View style={s.block}>
          <SectionHeader title="Profil" />
          <Field
            testID="settings-name-input"
            placeholder="Ton prénom"
            value={name}
            onChangeText={setName}
            onBlur={saveName}
            onSubmitEditing={saveName}
            returnKeyType="done"
            autoCapitalize="words"
            maxLength={40}
          />
        </View>

        <View style={s.block}>
          <SectionHeader title="Apparence" />
          <Segmented
            testIDPrefix="settings-theme"
            value={setting("theme") as ThemePreference}
            onChange={(v) => setSetting("theme", v)}
            options={[
              { value: "system", label: "Automatique" },
              { value: "light", label: "Clair" },
              { value: "dark", label: "Sombre" },
            ]}
          />
        </View>

        <View style={s.block}>
          <SectionHeader title="Journée" />
          <AppText variant="caption" tone="muted" style={s.hint}>
            Fin de journée de travail. Sert à détecter une charge irréaliste.
          </AppText>
          <TimeStrip testIDPrefix="settings-day-end" value={setting("day_end")} onChange={(v) => v && setSetting("day_end", v)} allowNone={false} />
        </View>

        <View style={s.block}>
          <SectionHeader title="Planification" action="Semaine type" onAction={() => router.push("/week")} testID="settings-open-week" />
          {PLAN_PARAMS.map((p) => (
            <View key={p.key} style={s.param}>
              <AppText variant="label" tone="muted">
                {p.label}
              </AppText>
              <ChipRow
                testIDPrefix={`settings-${p.key}`}
                inset={0}
                value={setting(p.key)}
                onChange={(v) => setSetting(p.key, v)}
                options={p.values.map((v) => ({ value: String(v), label: `${v} min` }))}
              />
            </View>
          ))}
        </View>

        <View style={s.block}>
          <SectionHeader title="Rappels" />
          <Card>
            {NOTIFS.map((n, i) => (
              <View key={n.key}>
                {i > 0 ? <Divider inset={spacing.md} /> : null}
                <View style={s.row}>
                  <View style={s.flex}>
                    <AppText variant="bodyStrong">{n.label}</AppText>
                    <AppText variant="caption" tone="muted">
                      {n.hint}
                    </AppText>
                  </View>
                  <Switch
                    testID={`settings-${n.key}-switch`}
                    value={setting(n.key) === "1"}
                    onValueChange={(v) => setSetting(n.key, v ? "1" : "0")}
                    trackColor={{ true: colors.brandPrimary, false: colors.surfaceTertiary }}
                    thumbColor={colors.surfaceSecondary}
                  />
                </View>
              </View>
            ))}
          </Card>
          <AppText variant="caption" tone="muted" style={s.hint}>
            Rappels avant le début (plusieurs choix possibles)
          </AppText>
          <Card>
            {LEAD_OPTIONS.map((min, i) => (
              <View key={min}>
                {i > 0 ? <Divider inset={spacing.md} /> : null}
                <View style={s.row}>
                  <AppText variant="body" style={s.flex}>{min === 0 ? "À l’heure prévue" : `${min} min avant`}</AppText>
                  <Switch
                    testID={`settings-notif-lead-${min}`}
                    value={parseLeads(setting("notif_lead_minutes")).includes(min)}
                    onValueChange={(enabled) => {
                      const next = new Set(parseLeads(setting("notif_lead_minutes")));
                      if (enabled) next.add(min); else next.delete(min);
                      setSetting("notif_lead_minutes", LEAD_OPTIONS.filter((n) => next.has(n)).join(","));
                    }}
                    trackColor={{ true: colors.brandPrimary, false: colors.surfaceTertiary }}
                    thumbColor={colors.surfaceSecondary}
                  />
                </View>
              </View>
            ))}
          </Card>
          <AppText variant="caption" tone="muted" style={s.hint}>
            Répéter si la tâche n’a pas commencé
          </AppText>
          <ChipRow
            testIDPrefix="settings-notif-late-interval"
            inset={0}
            value={setting("notif_late_interval")}
            onChange={(v) => setSetting("notif_late_interval", v)}
            options={[{ value: "0", label: "Désactivé" }, { value: "5", label: "5 min" }, { value: "10", label: "10 min" }, { value: "15", label: "15 min" }]}
          />
          {setting("notif_late_interval") !== "0" ? (
            <>
              <AppText variant="caption" tone="muted" style={s.hint}>
                Arrêter les rappels de retard après
              </AppText>
              <ChipRow
                testIDPrefix="settings-notif-late-window"
                inset={0}
                value={setting("notif_late_window")}
                onChange={(v) => setSetting("notif_late_window", v)}
                options={[15, 30, 60, 120].map((v) => ({ value: String(v), label: `${v} min` }))}
              />
            </>
          ) : null}
          <AppText variant="caption" tone="muted" style={s.hint}>
            Les rappels programmés sont annulés quand tu appuies sur Commencer. Android peut retarder certaines notifications selon les autorisations et l’économie d’énergie.
          </AppText>
          <AppText variant="caption" tone="muted" style={s.hint}>
            Heure du bilan du soir
          </AppText>
          <TimeStrip testIDPrefix="settings-review-time" value={setting("review_time")} onChange={(v) => v && setSetting("review_time", v)} allowNone={false} />
          <ReminderPermission />
        </View>

        <View style={s.block}>
          <SectionHeader title="À propos de SHINZO" />
          <Card>
            <View style={s.aboutHeader}>
              <AppText variant="bodyStrong">SHINZO</AppText>
              <AppText variant="caption" tone="muted">Discipline · Organisation · Progression</AppText>
            </View>
            <Divider inset={spacing.md} />
            <View style={s.aboutHeader}>
              <AppText variant="caption" tone="muted">Conception et développement</AppText>
              <AppText variant="bodyStrong">Gad Cirhuza</AppText>
            </View>
            <Divider inset={spacing.md} />
            <View style={s.row}>
              <AppText variant="body" style={s.flex}>Version de l'application</AppText>
              <AppText variant="label" tone="muted">{Constants.expoConfig?.version ?? "1.0.0"}</AppText>
            </View>
          </Card>
        </View>

        <View style={s.block}>
          <SectionHeader title="Données" />
          <Card>
            <View style={s.row}>
              <AppText variant="body" style={s.flex}>
                Stockage
              </AppText>
              <AppText variant="label" tone="muted">
                Local, sur cet appareil
              </AppText>
            </View>
            <Divider inset={spacing.md} />
            <View style={s.row}>
              <AppText variant="body" style={s.flex}>
                Contenu
              </AppText>
              <AppText variant="label" tone="muted" testID="settings-data-count">
                {tasks.length} tâche{tasks.length > 1 ? "s" : ""} · {projects.length} projet{projects.length > 1 ? "s" : ""}
              </AppText>
            </View>
            <Divider inset={spacing.md} />
            <View style={s.row}>
              <AppText variant="body" style={s.flex}>
                Version
              </AppText>
              <AppText variant="label" tone="muted">
                {Constants.expoConfig?.version ?? "1.0.0"}
              </AppText>
            </View>
          </Card>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, paddingTop: spacing.lg },
  block: { marginBottom: spacing.lg },
  hint: { marginTop: spacing.sm },
  param: { gap: spacing.xs, marginBottom: spacing.xs },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 56, paddingVertical: spacing.sm },
  flex: { flex: 1, gap: 2 },
  aboutHeader: { paddingHorizontal: spacing.md, paddingVertical: spacing.md, gap: spacing.xs },
}));

