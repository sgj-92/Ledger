// Morning Prime's reminder asks "Ready to start your Morning Prime?" (Shaun, 2026-12-21). On the
// notification, "Yes, start" sets Morning Prime as the Current Focus with a timer (the Live
// Activity, the Focus widget and the timer's end follow from the focus), and "Not yet…" asks when
// he can do it: in so many minutes, or at a time, when the same question comes again.
// The timer's length is the Prime reminder item's `timerMin` in ledger_meta/reminders (the same
// item as core/primeReminder.ts), 20 minutes until it's chosen.
import { RemindersCfg, RemindItem } from './primeReminder';

export const PRIME_TIMER_DEFAULT = 20;
export const PRIME_TIMER_CHOICES = [10, 15, 20, 30, 45];
export const PRIME_SNOOZE_CHOICES = [10, 15, 30, 60];

export const PRIME_ASK_TITLE = 'Morning Prime';
export const PRIME_ASK_BODY = 'Ready to start your Morning Prime?';

const okMin = (n: unknown): n is number => typeof n === 'number' && isFinite(n) && n >= 1 && n <= 240;

export function primeTimerOf(cfg: RemindersCfg | null): number {
  const it = ((cfg && Array.isArray(cfg.items)) ? cfg.items : []).find((x) => x && x.kind === 'prime');
  const v = it ? it.timerMin : undefined;
  return okMin(v) ? Math.round(v) : PRIME_TIMER_DEFAULT;
}

// the whole record with the Prime item's timer changed, built on what is stored. Before the
// reminder item exists, it is made with the timer alone (off, so nothing else changes)
export function withPrimeTimer(cfg: RemindersCfg | null, min: number, tz: string, nowIso: string): RemindersCfg {
  const items = (cfg && Array.isArray(cfg.items)) ? cfg.items : [];
  const old = items.find((x) => x && x.kind === 'prime');
  const next: RemindItem = old ? { ...old, timerMin: min } : { id: 'prime', kind: 'prime', on: false, timerMin: min };
  return { ...(cfg || {}), items: old ? items.map((x) => (x === old ? next : x)) : [...items, next], tz, updatedAt: nowIso };
}

export const primeYesLabel = (min: number): string => 'Yes, start · ' + min + ' min';

const two = (n: number) => (n < 10 ? '0' : '') + n;
export const hhmmOf = (d: Date): string => two(d.getHours()) + ':' + two(d.getMinutes());

export type SnoozeChoice = { in: number } | { at: string };

// when to ask again: in so many minutes, or at a time today (null if that time has gone)
export function snoozeAt(choice: SnoozeChoice, now: Date): Date | null {
  if ('in' in choice) return okMin(choice.in) ? new Date(now.getTime() + Math.round(choice.in) * 60000) : null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(choice.at || ''));
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), +m[1], +m[2], 0, 0);
  return d.getTime() > now.getTime() ? d : null;
}

export const snoozeSay = (d: Date): string => 'I’ll ask again at ' + hhmmOf(d);
export const snoozeLabel = (min: number): string => (min >= 60 && min % 60 === 0 ? (min / 60) + (min === 60 ? ' hour' : ' hours') : min + ' min');
