import { primeTimerOf, primeYesLabel, snoozeAt, snoozeLabel, snoozeSay, withPrimeTimer, PRIME_TIMER_DEFAULT } from '../primeAsk';

test('primeTimerOf: the stored minutes, else 20', () => {
  expect(primeTimerOf(null)).toBe(PRIME_TIMER_DEFAULT);
  expect(primeTimerOf({ items: [{ kind: 'prime', time: '07:00' }] })).toBe(20);
  expect(primeTimerOf({ items: [{ kind: 'prime', timerMin: 30 }] })).toBe(30);
  expect(primeTimerOf({ items: [{ kind: 'prime', timerMin: 'x' }] })).toBe(20);
  expect(primeTimerOf({ items: [{ kind: 'prime', timerMin: 0 }] })).toBe(20);
  expect(primeTimerOf({ items: [{ kind: 'sweep', timerMin: 45 }] })).toBe(20);
});

test('withPrimeTimer: builds on the stored item and the record', () => {
  const cfg = { tz: 'X', other: 1, items: [{ id: 's', kind: 'sweep', time: '12:00' }, { id: 'p', kind: 'prime', time: '06:30', days: [1], on: true, extra: 2 }] };
  const out = withPrimeTimer(cfg, 30, 'Europe/London', 'T');
  expect(out.other).toBe(1);
  expect(out.tz).toBe('Europe/London');
  expect(out.items).toEqual([{ id: 's', kind: 'sweep', time: '12:00' }, { id: 'p', kind: 'prime', time: '06:30', days: [1], on: true, extra: 2, timerMin: 30 }]);
  expect(withPrimeTimer(null, 15, 'UTC', 'T').items).toEqual([{ id: 'prime', kind: 'prime', on: false, timerMin: 15 }]);
});

test('primeYesLabel', () => {
  expect(primeYesLabel(20)).toBe('Yes, start · 20 min');
});

test('snoozeAt: minutes from now, or a time later today', () => {
  const now = new Date(2026, 11, 21, 7, 15, 30);
  expect(snoozeAt({ in: 15 }, now)!.getTime()).toBe(now.getTime() + 15 * 60000);
  expect(snoozeAt({ in: 0 }, now)).toBeNull();
  const at = snoozeAt({ at: '08:15' }, now)!;
  expect([at.getDate(), at.getHours(), at.getMinutes()]).toEqual([21, 8, 15]);
  expect(snoozeAt({ at: '07:15' }, now)).toBeNull();
  expect(snoozeAt({ at: '06:00' }, now)).toBeNull();
  expect(snoozeAt({ at: '25:00' }, now)).toBeNull();
  expect(snoozeSay(at)).toBe('I’ll ask again at 08:15');
});

test('snoozeLabel', () => {
  expect(snoozeLabel(10)).toBe('10 min');
  expect(snoozeLabel(60)).toBe('1 hour');
  expect(snoozeLabel(120)).toBe('2 hours');
});
