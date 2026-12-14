// The focus timer's end, as one notification scheduled on this phone (it rings with the app
// closed), replaced or cancelled whenever the timer changes — as Ledger's own apps do
// (index.html nativeFocusTimerSync). No push, no server.

import * as Notifications from 'expo-notifications';
import { FocusDoc } from '../core/types';

const ID = 'ledger-focus-timer';
let scheduledFor = '';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export async function askNotifyPermission(): Promise<void> {
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.status !== 'granted' && p.canAskAgain) await Notifications.requestPermissionsAsync();
  } catch { /* the app still says so when it's open */ }
}

export async function syncFocusAlert(f: FocusDoc | null): Promise<void> {
  const at = f && f.endsAt ? new Date(f.endsAt) : null;
  const key = at && at.getTime() > Date.now() ? at.toISOString() + '|' + (f!.title || '') : '';
  if (key === scheduledFor) return;
  scheduledFor = key;
  try {
    await Notifications.cancelScheduledNotificationAsync(ID);
    if (!key || !at) return;
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: { title: 'Focus time’s up', body: f!.title || 'Your focus timer has finished.', sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  } catch { /* no permission: the open app still shows it */ }
}

// ---- Morning Prime's daily reminder (core/primeReminder.ts) ----
// One notification for each coming reminder day, up to two weeks ahead, rescheduled whenever
// the reminder, the day or Prime's state changes, so today's goes once Prime is done.
const PRIME = 'ledger-prime-';
let primeKey = '';

export async function syncPrimeAlerts(times: Date[]): Promise<void> {
  const key = times.map((d) => d.getTime()).join(',');
  if (key === primeKey) return;
  primeKey = key;
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(all.filter((n) => n.identifier.startsWith(PRIME)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    for (const at of times) {
      await Notifications.scheduleNotificationAsync({
        identifier: PRIME + at.getTime(),
        content: { title: 'Morning Prime', body: 'Set up the day: plan, move, and one line of intention.', sound: true, data: { open: 'prime' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
    }
  } catch { primeKey = ''; /* no permission: Prime still opens itself in the app */ }
}

// the notification that opened the app, when it was Prime's: its id, once
export function usePrimeTap(): string | null {
  const r = Notifications.useLastNotificationResponse();
  if (!r || r.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return null;
  const data = r.notification.request.content.data as { open?: string } | undefined;
  return data && data.open === 'prime' ? r.notification.request.identifier + '@' + r.notification.date : null;
}
