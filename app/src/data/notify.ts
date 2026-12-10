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
