import { laterMidnights, quoteFor, QUOTES, quoteWeek } from '../quotes';
import { addDays } from '../dates';

describe('the day’s quote', () => {
  test('the same all day, named, and short enough for the Lock Screen', () => {
    expect(quoteFor('2026-12-25')).toEqual(quoteFor('2026-12-25'));
    QUOTES.forEach((q) => {
      expect(q.by.length).toBeGreaterThan(0);
      expect(q.text.length).toBeLessThanOrEqual(92);
    });
  });
  test('no quote twice in any week across a year', () => {
    for (let i = 0; i < 366; i++) {
      const week = quoteWeek(addDays('2026-12-25', i));
      expect(new Set(week.map((q) => q.text)).size).toBe(7);
    }
  });
  test('a week from today, and the midnights that start its later days', () => {
    const week = quoteWeek('2026-12-25');
    expect(week.map((q) => q.date)).toEqual(['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']);
    expect(laterMidnights('2026-12-25').map((d) => d.getDate())).toEqual([26, 27, 28, 29, 30, 31]);
    expect(quoteWeek('')).toEqual([]);
  });
});
