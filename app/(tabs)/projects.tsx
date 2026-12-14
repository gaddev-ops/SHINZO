import { ScenicBanner } from "@/src/ui/ScenicBanner";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useData } from "@/src/data/store";
import { formatDuration, formatShort } from "@/src/domain/dates";
import { projectProgress } from "@/src/domain/selectors";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, useTheme } from "@/src/theme";
import { AppText, Feather } from "@/src/ui/AppText";
import { Button } from "@/src/ui/Button";
import { Card, EmptyState } from "@/src/ui/Card";
import { Fab } from "@/src/ui/Fab";
import { TabHeader } from "@/src/ui/Headers";
import { ProgressBar } from "@/src/ui/ProgressBar";
import { radius, spacing } from "@/src/ui/tokens";

export default function Projects() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { projects, tasks } = useData();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const rows = useMemo(() => projects.map((p) => ({ p, prog: projectProgress(p, tasks) })), [projects, tasks]);

  return (
    <View style={s.root}>
      <View style={{ paddingTop: insets.top }}>
        <TabHeader overline={`${projects.length} projet${projects.length > 1 ? "s" : ""}`} title="Projets" />
        <ScenicBanner screen="projects" compact />
      </View>
      <FlatList
        testID="projects-list"
        data={rows}
        keyExtractor={(r) => r.p.id}
        contentContainerStyle={[s.content, { paddingBottom: bottomChrome + 96 }]}
        ItemSeparatorComponent={() => <View style={s.sep} />}
        renderItem={({ item: { p, prog } }) => {
          const late = prog.daysLeft !== null && prog.daysLeft < 0 && prog.done < prog.total;
          return (
            <Pressable
              testID={`project-card-${p.id}`}
              onPress={() => router.push({ pathname: "/project/[id]", params: { id: p.id } })}
              style={({ pressed }) => [s.card, pressed && { backgroundColor: colors.surfaceTertiary }]}
            >
              <View style={s.cardTop}>
                <AppText variant="headline" numberOfLines={1} style={s.flex}>
                  {p.name}
                </AppText>
                <AppText variant="bodyStrong" tone={prog.total && prog.done === prog.total ? "success" : "default"}>
                  {Math.round(prog.ratio * 100)} %
                </AppText>
              </View>
              {p.description ? (
                <AppText variant="body" tone="muted" numberOfLines={1} style={s.desc}>
                  {p.description}
                </AppText>
              ) : null}
              <View style={s.bar}>
                <ProgressBar value={prog.ratio} color={prog.total && prog.done === prog.total ? colors.success : undefined} height={4} />
              </View>
              <View style={s.meta}>
                <AppText variant="caption" tone="muted">
                  {prog.done}/{prog.total} tâche{prog.total > 1 ? "s" : ""}
                </AppText>
                {prog.remainingMin > 0 ? (
                  <AppText variant="caption" tone="muted">
                    {formatDuration(prog.remainingMin)} restantes
                  </AppText>
                ) : null}
                <View style={s.flex} />
                {p.deadline ? (
                  <View style={s.deadline}>
                    <Feather name="flag" size={12} color={late ? colors.error : colors.muted} />
                    <AppText variant="caption" style={{ color: late ? colors.error : colors.muted }}>
                      {formatShort(p.deadline)}
                    </AppText>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Card>
            <EmptyState
              testID="projects-empty"
              icon="folder"
              title="Aucun projet"
              body="Regroupe les tâches d'un objectif : une révision, un projet technique, un apprentissage."
              action={<Button label="Créer un projet" compact onPress={() => router.push("/project-form")} testID="projects-empty-create-button" />}
            />
          </Card>
        }
      />
      <Fab label="Nouveau projet" onPress={() => router.push("/project-form")} testID="projects-add-fab" />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  sep: { height: spacing.sm },
  card: {
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    padding: spacing.md,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  flex: { flex: 1 },
  desc: { marginTop: spacing.xs },
  bar: { marginTop: spacing.md, marginBottom: spacing.sm },
  meta: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  deadline: { flexDirection: "row", alignItems: "center", gap: 4 },
}));
