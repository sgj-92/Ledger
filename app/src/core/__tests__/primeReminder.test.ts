import { daysLabel, primeDue, primeReminderOf, primeTimes, withPrimeReminder } from '../primeReminder';

test('primeReminderOf: off with Ledger’s suggestion until stored; on unless on is false', () => {
  expect(primeReminderOf(null)).toEqual({ on: false, time: '07:30', days: [1, 2, 3, 4, 5] });
  expect(primeReminderOf({ items: [{ kind: 'prime', time: '06:45', days: [] }] })).toEqual({ on: true, time: '06:45', days: [] });
  expect(primeReminderOf({ items: [{ kind: 'prime', time: 'x', days: [1], on: false }] }).on).toBe(false);
});

test('withPrimeReminder: builds on the stored record', () => {
  const cfg = { tz: 'Europe/London', items: [{ id: 'sweep', kind: 'sweep', time: '12:00' }, { id: 'p', kind: 'prime', time: '07:30', extra: 1 }], other: true };
  const out = withPrimeReminder(cfg, { on: true, time: '06:30', days: [0, 6, 1] }, 'Europe/Madrid', 'T');
  expect(out.other).toBe(true);
  expect(out.tz).toBe('Europe/Madrid');
  expect(out.items).toEqual([{ id: 'sweep', kind: 'sweep', time: '12:00' }, { id: 'p', kind: 'prime', time: '06:30', days: [0, 1, 6], on: true, extra: 1 }]);
  expect(withPrimeReminder(null, { on: true, time: '07:00', days: [] }, 'UTC', 'T').items).toEqual([{ id: 'prime', kind: 'prime', time: '07:00', days: [], on: true }]);
});

test('daysLabel', () => {
  expect(daysLabel([])).toBe('Every day');
  expect(daysLabel([1, 2, 3, 4, 5])).toBe('Weekdays');
  expect(daysLabel([0, 6])).toBe('Weekends');
  expect(daysLabel([0, 1])).toBe('Mon, Sun');
});

test('primeTimes: the coming days, none today once done or past', () => {
  const r = { on: true, time: '07:30', days: [] };
  const mon6 = new Date(2026, 11, 14, 6, 0);       // Monday 14 Dec, 06:00
  const t = primeTimes(r, mon6, false, 3);
  expect(t.map((d) => [d.getDate(), d.getHours(), d.getMinutes()])).toEqual([[14, 7, 30], [15, 7, 30], [16, 7, 30]]);
  expect(primeTimes(r, mon6, true, 3).map((d) => d.getDate())).toEqual([15, 16]);
  expect(primeTimes(r, new Date(2026, 11, 14, 8, 0), false, 3).map((d) => d.getDate())).toEqual([15, 16]);
  expect(primeTimes({ ...r, days: [1, 2, 3, 4, 5] }, new Date(2026, 11, 18, 8, 0), false, 4).map((d) => d.getDate())).toEqual([21]);
  expect(primeTimes({ ...r, on: false }, mon6, false)).toEqual([]);
});

test('primeDue: past its time, not done, once a day', () => {
  const r = { on: true, time: '07:30', days: [1, 2, 3, 4, 5] };
  const mon8 = new Date(2026, 11, 14, 8, 0);
  expect(primeDue(r, mon8, false, null, '2026-12-14')).toBe(true);
  expect(primeDue(r, mon8, false, '2026-12-14', '2026-12-14')).toBe(false);
  expect(primeDue(r, mon8, true, null, '2026-12-14')).toBe(false);
  expect(primeDue(r, new Date(2026, 11, 14, 7, 0), false, null, '2026-12-14')).toBe(false);
  expect(primeDue(r, new Date(2026, 11, 13, 9, 0), false, null, '2026-12-13')).toBe(false);   // Sunday
});
