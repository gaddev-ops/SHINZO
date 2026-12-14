import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useData } from "@/src/data/store";
import { makeStyles } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Field } from "@/src/ui/Field";
import { StackHeader } from "@/src/ui/Headers";
import { DateStrip } from "@/src/ui/Pickers";
import { useToast } from "@/src/ui/Toast";
import { spacing } from "@/src/ui/tokens";

export default function ProjectForm() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { projects, createProject, updateProject } = useData();
  const existing = id ? projects.find((p) => p.id === id) : undefined;
  const [name, setName] = useState(existing?.name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [deadline, setDeadline] = useState<string | null>(existing?.deadline ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const n = name.trim();
    if (!n) return setError("Le nom du projet est obligatoire.");
    setSaving(true);
    try {
      const input = { name: n, description: description.trim() || null, deadline };
      if (existing) {
        await updateProject(existing.id, input);
        router.back();
      } else {
        const p = await createProject(input);
        router.replace({ pathname: "/project/[id]", params: { id: p.id } });
      }
      toast(existing ? "Projet mis à jour" : "Projet créé");
    } catch {
      toast("Impossible d'enregistrer le projet", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.root}>
      <StackHeader
        title={existing ? "Modifier le projet" : "Nouveau projet"}
        left="close"
        testIDPrefix="project-form"
        right={
          <Pressable testID="project-form-save-button" onPress={save} disabled={saving} hitSlop={8} style={s.save}>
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
          testID="project-form-name-input"
          label="Nom"
          placeholder="Ex. Révision de thermodynamique"
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (error) setError(null);
          }}
          autoFocus={!existing}
          maxLength={80}
          error={error}
        />
        <Field
          testID="project-form-description-input"
          label="Objectif (facultatif)"
          placeholder="Ce qui doit être atteint, et pourquoi"
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={500}
        />
        <View style={s.section}>
          <AppText variant="label" tone="muted">
            Échéance
          </AppText>
          <DateStrip testIDPrefix="project-form-deadline" value={deadline} onChange={setDeadline} days={120} />
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, gap: spacing.lg },
  section: { gap: spacing.sm },
  save: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.sm },
}));
