/** Audible feedback for successful task actions in the foreground application.
 *  The widget uses Android's notification channels instead, because it runs headlessly.
 *  Playback failure never changes a task's committed status.
 */
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { Platform } from "react-native";

export type TaskActionSound = "started" | "completed";
const soundAssets = {
  started: require("../../assets/sounds/shinzo_task_begin.wav"),
  completed: require("../../assets/sounds/shinzo_task_finish.wav"),
};

// Only two persistent players in this JS runtime; no player allocated per tap.
const players: Partial<Record<TaskActionSound, AudioPlayer>> = {};

export async function playTaskActionSound(kind: TaskActionSound): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    let player = players[kind];
    if (!player) {
      player = createAudioPlayer(soundAssets[kind]);
      player.volume = 0.65;
      players[kind] = player;
    } else {
      // Replay from the beginning when the user starts/finishes another task.
      await player.seekTo(0);
    }
    player.play();
  } catch (error) {
    // Sound is optional feedback. Never fail or roll back a successful task action.
    console.warn("SHINZO : son d'action indisponible", error);
  }
}
