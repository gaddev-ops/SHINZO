import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useData } from "@/src/data/store";
import { addDays, formatShort, todayKey } from "@/src/domain/dates";
import { POSTPONE_REASONS } from "@/src/domain/types";
import { makeStyles } from "@/src/theme";
import { AppText } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Chip } from "@/src/ui/Chip";
import { Field } from "@/src/ui/Field";
import { StackHeader } from "@/src/ui/Headers";
import { DateStrip } from "@/src/ui/Pickers";
import { useToast } from "@/src/ui/Toast";
import { radius, spacing } from "@/src/ui/tokens";

export default function Postpone() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tasks, postponeTask } = useData();
  const task = tasks.find((t) => t.id === id);
  const base = task?.scheduledDate && task.scheduledDate > todayKey() ? task.scheduledDate : todayKey();
  const [date, setDate] = useState<string | null>(addDays(base, 1));
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  if (!task) {
    return (
      <View style={s.root}>
        <StackHeader left="close" testIDPrefix="postpone" title="Reporter" />
      </View>
    );
  }

  const sameDay = !!(date && task.scheduledDate && date <= task.scheduledDate);
  const beyondDeadline = !!(task.deadline && date && date > task.deadline);

  const submit = async () => {
    if (!date || !reason) return;
    setSaving(true);
    try {
      await postponeTask(task.id, { toDate: date, reason, note: note.trim() || null });
      toast(`Reportée au ${formatShort(date)}`);
      router.back();
    } catch {
      toast("Impossible d'enregistrer le report", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.root}>
      <StackHeader left="close" testIDPrefix="postpone" title="Reporter la tâche" />
      <KeyboardAwareScrollView
        bottomOffset={96}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.content}
      >
        <View>
          <AppText variant="headline" numberOfLines={2}>
            {task.title}
          </AppText>
          <AppText variant="caption" tone="muted" style={s.sub}>
            {task.postponeCount
              ? `Déjà reportée ${task.postponeCount} fois.`
              : "Premier report."}{" "}
            Un report doit rester une décision explicite.
          </AppText>
        </View>

        <View style={s.section}>
          <AppText variant="label" tone="muted">
            Nouveau jour
          </AppText>
          <DateStrip testIDPrefix="postpone-day" value={date} onChange={setDate} allowNone={false} days={30} />
          {beyondDeadline ? (
            <View style={s.warn} testID="postpone-deadline-warning">
              <AppText variant="caption" tone="warning">
                Ce report dépasse l'échéance du {formatShort(task.deadline as string)}. L'échéance ne sera pas déplacée.
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={s.section}>
          <AppText variant="label" tone="muted">
            Raison
          </AppText>
          <View style={s.reasons}>
            {POSTPONE_REASONS.map((r, i) => (
              <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} testID={`postpone-reason-${i}`} />
            ))}
          </View>
        </View>

        <Field
          testID="postpone-note-input"
          label="Précision (facultatif)"
          placeholder="Ce qui a empêché d'avancer"
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={500}
        />
      </KeyboardAwareScrollView>
      <KeyboardStickyView offset={{ opened: insets.bottom - spacing.sm }}>
        <View style={[s.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Button
            label={sameDay ? "Choisis un jour plus tardif" : reason ? "Confirmer le report" : "Choisis une raison"}
            onPress={submit}
            disabled={!reason || !date || sameDay}
            loading={saving}
            testID="postpone-confirm-button"
          />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  sub: { marginTop: spacing.xs },
  section: { gap: spacing.sm },
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  warn: { padding: 12, borderRadius: radius.md, backgroundColor: c.warningSoft },
  footer: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: c.surface, borderTopWidth: 0.5, borderColor: c.divider },
}));
