import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useData } from "@/src/data/store";
import { formatLong } from "@/src/domain/dates";
import { BLOCK_KIND_LABEL, BlockKind, WEEKDAYS } from "@/src/domain/types";
import { makeStyles } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Chip, ChipRow } from "@/src/ui/Chip";
import { ConfirmSheet } from "@/src/ui/ConfirmSheet";
import { Field } from "@/src/ui/Field";
import { StackHeader } from "@/src/ui/Headers";
import { TimeStrip } from "@/src/ui/Pickers";
import { useToast } from "@/src/ui/Toast";
import { spacing } from "@/src/ui/tokens";

const KINDS: BlockKind[] = ["free", "course", "fixed", "sleep", "flexible"];
const HINT: Record<BlockKind, string> = {
  free: "Temps disponible où le moteur peut placer tes tâches.",
  course: "Cours ou rendez-vous : intouchable, avec une marge avant et après.",
  fixed: "Engagement fixe : intouchable, avec une marge avant et après.",
  sleep: "Période de sommeil. Peut passer minuit (ex. 23:00 → 07:00).",
  flexible: "Activité déplaçable (sport, loisirs). Non utilisée pour le travail, signalée comme marge en cas de surcharge.",
};

export default function BlockForm() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ id?: string; weekday?: string; date?: string }>();
  const { blocks, saveBlock, addBlocks, deleteBlock } = useData();
  const existing = params.id ? blocks.find((b) => b.id === params.id) : undefined;
  const date = existing ? existing.date : (params.date ?? null);

  const [kind, setKind] = useState<BlockKind>(existing?.kind ?? "free");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [start, setStart] = useState(existing?.start ?? "09:00");
  const [end, setEnd] = useState(existing?.end ?? "11:00");
  const [days, setDays] = useState<number[]>(
    existing?.weekday !== undefined && existing?.weekday !== null ? [existing.weekday] : params.weekday ? [Number(params.weekday)] : [0],
  );
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const save = async () => {
    if (start === end) return setError("Le début et la fin sont identiques.");
    if (kind !== "sleep" && end !== "00:00" && end < start) return setError("La fin doit être après le début (seul le sommeil peut passer minuit).");
    if (!date && !days.length) return setError("Choisis au moins un jour.");
    const base = { kind, title: title.trim().slice(0, 60) || BLOCK_KIND_LABEL[kind], start, end };
    try {
      if (existing) await saveBlock({ ...base, weekday: existing.weekday, date: existing.date }, existing.id);
      else if (date) await addBlocks([{ ...base, weekday: null, date }]);
      else await addBlocks(days.map((d) => ({ ...base, weekday: d, date: null })));
      toast(existing ? "Bloc mis à jour" : "Bloc ajouté");
      router.back();
    } catch {
      toast("Impossible d'enregistrer le bloc", "error");
    }
  };

  return (
    <View style={s.root}>
      <StackHeader
        title={existing ? "Modifier le bloc" : date ? "Bloc ponctuel" : "Nouveau bloc"}
        left="close"
        testIDPrefix="block-form"
        right={
          <Pressable testID="block-form-save-button" onPress={save} hitSlop={8} style={s.save}>
            <AppText variant="bodyStrong" tone="brand">
              Enregistrer
            </AppText>
          </Pressable>
        }
      />
      <KeyboardAwareScrollView
        bottomOffset={spacing.lg}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}
      >
        {date ? (
          <AppText variant="label" tone="brand" style={s.cap} testID="block-form-date">
            Uniquement le {formatLong(date)}. La semaine type n&apos;est pas modifiée.
          </AppText>
        ) : null}

        <View style={s.section}>
          <AppText variant="label" tone="muted">
            Type
          </AppText>
          <ChipRow
            testIDPrefix="block-form-kind"
            inset={0}
            value={kind}
            onChange={setKind}
            options={KINDS.map((k) => ({ value: k, label: BLOCK_KIND_LABEL[k] }))}
          />
          <AppText variant="caption" tone="muted">
            {HINT[kind]}
          </AppText>
        </View>

        <Field
          testID="block-form-title-input"
          label="Intitulé (facultatif)"
          placeholder={kind === "course" ? "Ex. Cours de probabilités" : BLOCK_KIND_LABEL[kind]}
          value={title}
          onChangeText={setTitle}
          maxLength={60}
        />

        <View style={s.section}>
          <AppText variant="label" tone="muted">
            Début
          </AppText>
          <TimeStrip testIDPrefix="block-form-start" value={start} onChange={(v) => v && (setStart(v), setError(null))} allowNone={false} full />
        </View>
        <View style={s.section}>
          <AppText variant="label" tone="muted">
            Fin
          </AppText>
          <TimeStrip testIDPrefix="block-form-end" value={end} onChange={(v) => v && (setEnd(v), setError(null))} allowNone={false} full />
        </View>

        {!date && !existing ? (
          <View style={s.section}>
            <AppText variant="label" tone="muted">
              Jours
            </AppText>
            <View style={s.days}>
              {WEEKDAYS.map((w, i) => (
                <Chip
                  key={w}
                  label={w}
                  selected={days.includes(i)}
                  onPress={() => setDays((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i].sort()))}
                  testID={`block-form-day-${i}`}
                />
              ))}
            </View>
          </View>
        ) : null}

        {error ? (
          <AppText variant="caption" tone="error" testID="block-form-error">
            {error}
          </AppText>
        ) : null}

        {existing ? (
          <Button label="Supprimer ce bloc" icon="trash-2" variant="danger" onPress={() => setConfirm(true)} testID="block-form-delete-button" />
        ) : null}
      </KeyboardAwareScrollView>

      <ConfirmSheet
        visible={confirm}
        onClose={() => setConfirm(false)}
        title="Supprimer ce bloc ?"
        message={existing?.date ? "Ce bloc ponctuel sera supprimé." : "Il disparaîtra de toutes les semaines à venir."}
        actions={[
          {
            label: "Supprimer",
            variant: "danger",
            testID: "confirm-delete-block-button",
            onPress: async () => {
              setConfirm(false);
              if (existing) await deleteBlock(existing.id);
              toast("Bloc supprimé");
              router.back();
            },
          },
        ]}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, gap: spacing.lg },
  section: { gap: spacing.sm },
  days: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  cap: { color: c.brandPrimary },
  save: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.sm },
}));
