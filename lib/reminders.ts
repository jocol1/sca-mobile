import * as Notifications from "expo-notifications";
import { reminderDrafts } from "./reminderDates";
import type { ScaDossier } from "./types";

let on = true;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export function remindersOn(): boolean {
  return on;
}

export async function setRemindersOn(next: boolean, dossiers: ScaDossier[] = []): Promise<void> {
  on = next;
  if (!next) {
    await cancelReminders();
    return;
  }
  await syncReminders(dossiers, { request: true });
}

export async function syncReminders(dossiers: ScaDossier[], opts?: { request?: boolean }): Promise<void> {
  if (!on) return;
  try {
    // Don't prompt from list mount — that system dialog steals focus and feels like a crash.
    let perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted" && opts?.request) {
      perm = await Notifications.requestPermissionsAsync();
    }
    if (perm.status !== "granted") {
      if (opts?.request) on = false;
      return;
    }
    await Notifications.cancelAllScheduledNotificationsAsync();
    const DateTrigger = Notifications.SchedulableTriggerInputTypes?.DATE ?? "date";
    for (const item of reminderDrafts(dossiers)) {
      await Notifications.scheduleNotificationAsync({
        identifier: item.id,
        content: { title: item.title, body: item.body },
        trigger: { type: DateTrigger, date: item.at },
      });
    }
  } catch {
    // shortcut: web / tests have no notification native module
  }
}

export async function cancelReminders(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // same as syncReminders
  }
}
