import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useData } from "@/src/data/store";
import { IMPORTANCE_LABEL, Importance, TaskInput } from "@/src/domain/types";
import { makeStyles } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { ChipRow } from "@/src/ui/Chip";
import { Field } from "@/src/ui/Field";
import { StackHeader } from "@/src/ui/Headers";
import { DateStrip, TimeStrip } from "@/src/ui/Pickers";
import { Segmented } from "@/src/ui/Segmented";
import { useToast } from "@/src/ui/Toast";
import { spacing } from "@/src/ui/tokens";

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240];
const durLabel = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h 30` : `${m / 60} h`);

export default function TaskForm() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ id?: string; projectId?: string; date?: string }>();
  const { tasks, projects, createTask, updateTask } = useData();
  const existing = params.id ? tasks.find((t) => t.id === params.id) : undefined;

  const [form, setForm] = useState<TaskInput>(() => ({
    title: existing?.title ?? "",
    description: existing?.description ?? null,
    importance: existing?.importance ?? "medium",
    durationMin: existing?.durationMin ?? 30,
    deadline: existing?.deadline ?? null,
    projectId: existing?.projectId ?? params.projectId ?? null,
    dependsOn: existing?.dependsOn ?? null,
    scheduledDate: existing ? existing.scheduledDate : (params.date ?? null),
    preferredTime: existing?.preferredTime ?? null,
  }));
  const [errors, setErrors] = useState<{ title?: string; dates?: string }>({});
  const [saving, setSaving] = useState(false);
  const depOptions = tasks
    .filter((t) => t.status === "pending" && t.id !== existing?.id && (!existing || t.dependsOn !== existing.id))
    .slice(0, 30);
  const set = <K extends keyof TaskInput>(k: K, v: TaskInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    const title = form.title.trim();
    const e: typeof errors = {};
    if (!title) e.title = "Le titre est obligatoire.";
    if (form.deadline && form.scheduledDate && form.scheduledDate > form.deadline)
      e.dates = "Le jour prévu est après l'échéance. Avance le jour prévu ou modifie l'échéance.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const input = { ...form, title, description: form.description?.trim() || null };
      if (existing) await updateTask(existing.id, input);
      else await createTask(input);
      toast(existing ? "Tâche mise à jour" : "Tâche créée");
      router.back();
    } catch {
      toast("Impossible d'enregistrer la tâche", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.root}>
      <StackHeader
        title={existing ? "Modifier la tâche" : "Nouvelle tâche"}
        left="close"
        testIDPrefix="task-form"
        right={
          <Pressable testID="task-form-save-button" onPress={save} disabled={saving} hitSlop={8} style={s.save}>
            <AppText variant="bodyStrong" tone="brand">
              {saving ? "…" : "Enregistrer"}
            </AppText>
          </Pressable>
        }
      />
      <KeyboardAwareScrollView
        bottomOffset={spacing.lg}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}
      >
        <Field
          testID="task-form-title-input"
          label="Titre"
          placeholder="Ex. Réviser le chapitre 3"
          value={form.title}
          onChangeText={(v) => set("title", v)}
          autoFocus={!existing}
          maxLength={120}
          error={errors.title}
        />
        <Field
          testID="task-form-description-input"
          label="Description (facultatif)"
          placeholder="Détails, ressources, critère de fin"
          value={form.description ?? ""}
          onChangeText={(v) => set("description", v)}
          multiline
          maxLength={1000}
        />

        <Section title="Importance">
          <Segmented
            testIDPrefix="task-form-importance"
            value={form.importance}
            onChange={(v) => set("importance", v)}
            options={(Object.keys(IMPORTANCE_LABEL) as Importance[]).map((k) => ({ value: k, label: IMPORTANCE_LABEL[k] }))}
          />
        </Section>

        <Section title="Durée estimée">
          <ChipRow
            testIDPrefix="task-form-duration"
            inset={0}
            value={String(form.durationMin)}
            onChange={(v) => set("durationMin", Number(v))}
            options={DURATIONS.map((m) => ({ value: String(m), label: durLabel(m) }))}
          />
        </Section>

        <Section title="Jour prévu">
          <DateStrip testIDPrefix="task-form-day" value={form.scheduledDate} onChange={(v) => set("scheduledDate", v)} />
        </Section>

        <Section title="Heure préférée">
          <TimeStrip testIDPrefix="task-form-time" value={form.preferredTime} onChange={(v) => set("preferredTime", v)} />
        </Section>

        <Section title="Échéance">
          <DateStrip testIDPrefix="task-form-deadline" value={form.deadline} onChange={(v) => set("deadline", v)} days={90} />
          {errors.dates ? (
            <AppText variant="caption" tone="error" testID="task-form-dates-error">
              {errors.dates}
            </AppText>
          ) : null}
        </Section>

        {depOptions.length ? (
          <Section title="Dépend de (facultatif)">
            <ChipRow
              testIDPrefix="task-form-depends"
              inset={0}
              value={form.dependsOn ?? "none"}
              onChange={(v) => set("dependsOn", v === "none" ? null : v)}
              options={[
                { value: "none", label: "Aucune" },
                ...depOptions.map((t) => ({ value: t.id, label: t.title.length > 28 ? `${t.title.slice(0, 27)}…` : t.title })),
              ]}
            />
          </Section>
        ) : null}

        <Section title="Projet">
          {projects.length ? (
            <ChipRow
              testIDPrefix="task-form-project"
              inset={0}
              value={form.projectId ?? "none"}
              onChange={(v) => set("projectId", v === "none" ? null : v)}
              options={[{ value: "none", label: "Aucun" }, ...projects.map((p) => ({ value: p.id, label: p.name }))]}
            />
          ) : (
            <AppText variant="caption" tone="muted">
              Aucun projet. Crée-en un depuis l'onglet Projets.
            </AppText>
          )}
        </Section>
      </KeyboardAwareScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.section}>
      <AppText variant="label" tone="muted">
        {title}
      </AppText>
      {children}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, gap: spacing.lg },
  section: { gap: spacing.sm },
  save: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.sm },
}));

