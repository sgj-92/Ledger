// The focus timer's end, as one notification scheduled on this phone (it rings with the app
// closed), replaced or cancelled whenever the timer changes — as Ledger's own apps do
// (index.html nativeFocusTimerSync). No push, no server.

import * as Notifications from 'expo-notifications';
import { FocusDoc } from '../core/types';
import { PRIME_ASK_BODY, PRIME_ASK_TITLE, primeYesLabel } from '../core/primeAsk';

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

// ---- Morning Prime's daily reminder (core/primeReminder.ts, core/primeAsk.ts) ----
// One notification for each coming reminder day, up to two weeks ahead, rescheduled whenever
// the reminder, the day or Prime's state changes, so today's goes once Prime is done. It asks
// "Ready to start your Morning Prime?" with two buttons (the category prime-ask): Yes, start
// (Prime as the focus, with its timer) and Not yet… (when can you do it?). Both open the app.
const PRIME = 'ledger-prime-';
const SNOOZE = 'ledger-prime-snooze-';
const CATEGORY = 'prime-ask';
export const PRIME_YES = 'prime-yes';
export const PRIME_LATER = 'prime-later';
let primeKey = '';
let categoryFor = 0;

// the buttons; set again when the timer's length changes, as the label names it
export async function setPrimeCategory(timerMin: number): Promise<void> {
  if (categoryFor === timerMin) return;
  categoryFor = timerMin;
  try {
    await Notifications.setNotificationCategoryAsync(CATEGORY, [
      { identifier: PRIME_YES, buttonTitle: primeYesLabel(timerMin), options: { opensAppToForeground: true } },
      { identifier: PRIME_LATER, buttonTitle: 'Not yet…', options: { opensAppToForeground: true } },
    ]);
  } catch { categoryFor = 0; }
}

const askContent = () => ({ title: PRIME_ASK_TITLE, body: PRIME_ASK_BODY, sound: true, categoryIdentifier: CATEGORY, data: { open: 'prime' } });

export async function syncPrimeAlerts(times: Date[]): Promise<void> {
  const key = times.map((d) => d.getTime()).join(',');
  if (key === primeKey) return;
  primeKey = key;
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(all.filter((n) => n.identifier.startsWith(PRIME) && !n.identifier.startsWith(SNOOZE)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    for (const at of times) {
      await Notifications.scheduleNotificationAsync({
        identifier: PRIME + at.getTime(),
        content: askContent(),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
    }
  } catch { primeKey = ''; /* no permission: Prime still opens itself in the app */ }
}

// "Not yet…": the same question once, at the time he chose, replacing any earlier one
export async function schedulePrimeSnooze(at: Date): Promise<boolean> {
  try {
    await cancelPrimeSnooze();
    await Notifications.scheduleNotificationAsync({
      identifier: SNOOZE + at.getTime(),
      content: askContent(),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
    return true;
  } catch { return false; }
}
export async function cancelPrimeSnooze(): Promise<void> {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(all.filter((n) => n.identifier.startsWith(SNOOZE)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  } catch { /* nothing scheduled, or no permission */ }
}

export type PrimeResponse = { key: string; action: 'open' | 'yes' | 'later' };

// the response that opened the app, when it was one of Prime's: a tap on it, or one of its
// buttons; its key is used once (useLastNotificationResponse covers a cold start and coming back)
export function usePrimeResponse(): PrimeResponse | null {
  const r = Notifications.useLastNotificationResponse();
  if (!r) return null;
  const data = r.notification.request.content.data as { open?: string } | undefined;
  if (!data || data.open !== 'prime') return null;
  const action = r.actionIdentifier === PRIME_YES ? 'yes' : r.actionIdentifier === PRIME_LATER ? 'later'
    : r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER ? 'open' : null;
  if (!action) return null;   // dismissed
  return { key: r.notification.request.identifier + '@' + r.notification.date + '@' + action, action };
}
