// Web preview: local notifications are not available in the browser.
import { Session, Task } from "@/src/domain/types";

export const notificationsSupported = false;
export interface PermissionState {
  granted: boolean;
  canAskAgain: boolean;
  undetermined: boolean;
}
const none: PermissionState = { granted: false, canAskAgain: false, undetermined: false };
export async function getPermission(): Promise<PermissionState> {
  return none;
}
export async function requestPermission(): Promise<PermissionState> {
  return none;
}
export async function syncNotifications(_: { tasks: Task[]; sessions: Session[]; setting: (k: any) => string }): Promise<number> {
  return 0;
}
export function addResponseListener(_: (route: string) => void) {
  return () => {};
}
