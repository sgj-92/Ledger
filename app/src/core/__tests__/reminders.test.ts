import { hhmm, nudgesOn, remindItems, remindSummary, savedCfg, toggledDays, newCustom, daySelected } from '../reminders';

test('the built-in ones first, stored or suggested, then his own', () => {
  const items = remindItems(null);
  expect(items.map((x) => x.kind)).toEqual(['prime', 'windDown', 'sweep', 'reviewBusiness', 'reviewPersonal', 'reviewQuarter']);
  expect(items[0]).toEqual({ id: 'prime', kind: 'prime', time: '07:30', days: [1, 2, 3, 4, 5], on: false });
  expect(items[3].on).toBe(true);                 // the reviews are on unless turned off
  const cfg = { tz: 'Europe/London', items: [{ id: 'prime', kind: 'prime', time: '06:45', days: [], on: true, extra: 1 }, { id: 'c1', kind: 'custom', text: 'Bins', time: '19:00', days: [3], on: true }] };
  const l = remindItems(cfg);
  expect(l[0]).toEqual({ id: 'prime', kind: 'prime', time: '06:45', days: [], on: true, extra: 1 });
  expect(l[6].text).toBe('Bins');
  expect(remindSummary(null)).toBe('3 on');
  expect(remindSummary(cfg)).toBe('5 on');
  expect(nudgesOn(null)).toBe(true);
  expect(nudgesOn({ nudges: false })).toBe(false);
});

test('days: never none; all seven stored as none', () => {
  expect(toggledDays([], 3)).toEqual([0, 1, 2, 4, 5, 6]);
  expect(toggledDays([1, 2, 4, 5, 6, 0], 3)).toEqual([]);
  expect(toggledDays([5], 5)).toBeNull();
  expect(toggledDays([5], 1)).toEqual([1, 5]);
  expect(daySelected([], 2)).toBe(true);
  expect(daySelected([1], 2)).toBe(false);
  expect(hhmm('7:05')).toBe('07:05');
  expect(hhmm('25:00')).toBeNull();
});

test('save: empty own reminders dropped, the web\'s shape, built on what is stored', () => {
  const cfg = { tz: 'America/New_York', items: [], other: 'kept', updatedAt: 'old' };
  const items = [...remindItems(null), { ...newCustom('c2'), text: '  Call Mum  ', time: 'x' }, newCustom('c3')];
  const out = savedCfg(cfg, items, false, 'Europe/London', 'now');
  expect(out.other).toBe('kept');
  expect(out.tz).toBe('Europe/London');
  expect(out.nudges).toBe(false);
  expect(out.updatedAt).toBe('now');
  expect(out.items!.length).toBe(7);
  expect(out.items![6]).toEqual({ id: 'c2', kind: 'custom', time: '09:00', days: [], on: true, text: 'Call Mum' });
  expect(out.items![0]).toEqual({ id: 'prime', kind: 'prime', time: '07:30', days: [1, 2, 3, 4, 5], on: false });
});

test('savedCfg keeps fields the editor does not show (the Prime timer)', () => {
  const out = savedCfg({ tz: 'X', items: [] }, [{ id: 'prime', kind: 'prime', time: '07:00', days: [], on: true, timerMin: 30 }], false, 'UTC', 'T');
  expect(out.items).toEqual([{ id: 'prime', kind: 'prime', time: '07:00', days: [], on: true, timerMin: 30 }]);
});
