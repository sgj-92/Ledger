// Morning Prime's daily reminder, shared with Ledger's (index.html REMIND_BUILTIN, and
// functions/remind.js, which pushes it to his other devices). It lives in
// ledger_meta/reminders = { tz, items: [{ id, kind: 'prime', time: 'HH:MM', days: [0..6]
// (0 = Sunday; none = every day), on }], updatedAt }. Until it is stored it is off, with
// Ledger's suggested time. It goes quiet once that day's Prime is done (completedAt, which
// skipping the day sets too).
//
// Here it is a notification on the phone at that time, and Prime opening by itself when the
// app is opened after it, once a day, until it's done.

export interface PrimeReminder { on: boolean; time: string; days: number[] }
export interface RemindItem { id?: string; kind?: string; time?: string; days?: number[]; on?: boolean; [k: string]: unknown }
export interface RemindersCfg { tz?: string | null; items?: RemindItem[]; updatedAt?: string; [k: string]: unknown }

export const PRIME_DEFAULT: PrimeReminder = { on: false, time: '07:30', days: [1, 2, 3, 4, 5] };
export const WEEK_DAYS = [{ v: 1, l: 'Mon' }, { v: 2, l: 'Tue' }, { v: 3, l: 'Wed' }, { v: 4, l: 'Thu' }, { v: 5, l: 'Fri' }, { v: 6, l: 'Sat' }, { v: 0, l: 'Sun' }];

const toMin = (hhmm: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
};

export function primeReminderOf(cfg: RemindersCfg | null): PrimeReminder {
  const it = ((cfg && Array.isArray(cfg.items)) ? cfg.items : []).find((x) => x && x.kind === 'prime');
  if (!it) return { ...PRIME_DEFAULT, days: PRIME_DEFAULT.days.slice() };
  return {
    on: it.on !== false,
    time: toMin(String(it.time || '')) != null ? String(it.time) : PRIME_DEFAULT.time,
    days: Array.isArray(it.days) ? it.days.filter((d) => d >= 0 && d <= 6) : PRIME_DEFAULT.days.slice(),
  };
}

// the whole record with Prime's item changed, built on what is stored (his other reminders,
// and the item's own other fields, stay as they are)
export function withPrimeReminder(cfg: RemindersCfg | null, r: PrimeReminder, tz: string, nowIso: string): RemindersCfg {
  const items = (cfg && Array.isArray(cfg.items)) ? cfg.items : [];
  const old = items.find((x) => x && x.kind === 'prime');
  const next: RemindItem = { ...(old || {}), id: (old && old.id) || 'prime', kind: 'prime', time: r.time, days: r.days.slice().sort(), on: r.on };
  return { ...(cfg || {}), items: old ? items.map((x) => (x === old ? next : x)) : [...items, next], tz, updatedAt: nowIso };
}

export function daysLabel(days: number[]): string {
  if (!days.length || days.length === 7) return 'Every day';
  const d = days.slice().sort().join('');
  if (d === '12345') return 'Weekdays';
  if (d === '06') return 'Weekends';
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return [1, 2, 3, 4, 5, 6, 0].filter((x) => days.includes(x)).map((x) => names[x]).join(', ');
}

const onDay = (r: PrimeReminder, d: Date) => !r.days.length || r.days.includes(d.getDay());

// the coming reminder times (local), for `count` days from now: none today once today's is
// done, or once its time has gone
export function primeTimes(r: PrimeReminder, now: Date, doneToday: boolean, count = 14): Date[] {
  const min = toMin(r.time);
  if (!r.on || min == null) return [];
  const out: Date[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, Math.floor(min / 60), min % 60, 0, 0);
    if (i === 0 && (doneToday || d.getTime() <= now.getTime())) continue;
    if (onDay(r, d)) out.push(d);
  }
  return out;
}

// Prime opens by itself: a reminder day, past its time, not done, and not already shown today
export function primeDue(r: PrimeReminder, now: Date, doneToday: boolean, shownOn: string | null, today: string): boolean {
  const min = toMin(r.time);
  if (!r.on || min == null || doneToday || shownOn === today || !onDay(r, now)) return false;
  return now.getHours() * 60 + now.getMinutes() >= min;
}
