// Reminders, ported from index.html (REMIND_BUILTIN, remindItems, remindSummary, openRemindersSheet's
// draw and save, saveRemindCfg). Notifications at set times, sent by Ledger's server
// (functions/remind.js) to every device with Ledger's notifications on: Morning Prime, Evening
// Wind-down and the Comms sweep (quiet once done that day), the reviews, and his own. They live
// in ledger_meta/reminders = { tz, items, nudges, updatedAt }, with the timezone they're meant in.

import { RemindersCfg, RemindItem } from './primeReminder';

export interface Builtin { kind: string; label: string; hint?: string; time: string; days: number[]; on?: boolean }

export const REMIND_BUILTIN: Builtin[] = [
  { kind: 'prime', label: 'Morning Prime', time: '07:30', days: [1, 2, 3, 4, 5] },
  { kind: 'windDown', label: 'Evening Wind-down', time: '21:00', days: [] },
  { kind: 'sweep', label: 'Comms sweep', time: '12:00', days: [1, 2, 3, 4, 5] },
  // the weekly reviews' prompts: on unless he turns them off (as the server assumes)
  { kind: 'reviewBusiness', label: 'Friday review', time: '15:00', days: [5], on: true },
  { kind: 'reviewPersonal', label: 'Sunday review', time: '17:00', days: [0], on: true },
  // the quarter review: that day in the quarter's last week (the last Sunday, unless he changes it)
  { kind: 'reviewQuarter', label: 'Quarter review', hint: 'In the quarter’s last week', time: '18:00', days: [0], on: true },
];
export const REMIND_DAYS = [{ v: 1, l: 'M' }, { v: 2, l: 'T' }, { v: 3, l: 'W' }, { v: 4, l: 'T' }, { v: 5, l: 'F' }, { v: 6, l: 'S' }, { v: 0, l: 'S' }];

export interface Reminder { id: string; kind: string; time: string; days: number[]; on: boolean; text?: string; [k: string]: unknown }

export const builtinOf = (kind: string): Builtin | undefined => REMIND_BUILTIN.find((b) => b.kind === kind);

// "HH:MM", or null
export function hhmm(v: unknown): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v || ''));
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return (+m[1] < 10 ? '0' : '') + +m[1] + ':' + m[2];
}

// the built-in ones first (stored, or off with a suggested time), then his own
export function remindItems(cfg: RemindersCfg | null): Reminder[] {
  const items = (cfg && Array.isArray(cfg.items) ? cfg.items : []) as RemindItem[];
  const out: Reminder[] = REMIND_BUILTIN.map((b) => {
    const st = items.find((x) => x && x.kind === b.kind);
    return st ? ({ ...st } as Reminder) : { id: b.kind, kind: b.kind, time: b.time, days: b.days.slice(), on: !!b.on };
  });
  return out.concat(items.filter((x) => x && x.kind === 'custom').map((x) => ({ ...x } as Reminder)));
}

const isOn = (x: Reminder) => x.on !== false && (x.kind !== 'custom' || !!String(x.text || '').trim());
export function remindSummary(cfg: RemindersCfg | null): string {
  const on = remindItems(cfg).filter(isOn);
  return on.length ? on.length + ' on' : 'Off';
}
export const nudgesOn = (cfg: RemindersCfg | null): boolean => !cfg || cfg.nudges !== false;

// a day chip: never no days at all; all seven is stored as none
export function toggledDays(days: number[] | undefined, v: number): number[] | null {
  const all = REMIND_DAYS.map((d) => d.v);
  const cur = !days || !days.length ? all.slice() : days.slice();
  const at = cur.indexOf(v);
  if (at > -1) { if (cur.length === 1) return null; cur.splice(at, 1); } else cur.push(v);
  return cur.length === 7 ? [] : cur.sort();
}
export const daySelected = (days: number[] | undefined, v: number): boolean => !days || !days.length || days.includes(v);

export const newCustom = (id: string): Reminder => ({ id, kind: 'custom', text: '', time: '09:00', days: [], on: true });
export const newCustomId = (rand: () => number = Math.random): string => 'c' + Date.now().toString(36) + rand().toString(36).slice(2, 7);

// Save: empty own reminders dropped, each one in the web's shape; the record built on what is
// stored, with the device's timezone (saveRemindCfg)
export function savedCfg(cfg: RemindersCfg | null, items: Reminder[], nudges: boolean, tz: string, nowIso: string): RemindersCfg {
  const keep = items.filter((x) => x.kind !== 'custom' || String(x.text || '').trim()).map((x) => {
    // built on the item: a field this editor doesn't show (the Prime timer, timerMin) is kept
    const o: Reminder = { ...x, id: x.id, kind: x.kind, time: hhmm(x.time) || '09:00', days: x.days || [], on: x.on !== false };
    if (x.kind === 'custom') o.text = String(x.text).trim().slice(0, 120);
    return o;
  });
  return { ...(cfg || { tz: null, items: [] }), nudges, items: keep, tz, updatedAt: nowIso };
}
