import { dayNotesLines, dayNotesOf, dayNotesRow } from '../dayNotes';
import { QUICK_LOG, quickLogRoute } from '../quickLog';

describe('day notes', () => {
  test('read off the plan, and the row', () => {
    expect(dayNotesOf(null)).toBe('');
    expect(dayNotesOf({ date: 'x', dayNotes: 'a\n\n b ' })).toBe('a\n\n b ');
    expect(dayNotesLines('a\n\n b ')).toEqual(['a', 'b']);
    expect(dayNotesRow('')).toEqual({ empty: true, preview: 'Add a note…', count: '' });
    expect(dayNotesRow('first\nsecond')).toEqual({ empty: false, preview: 'first', count: '2 lines' });
  });
});

describe('quick log', () => {
  test('each tile goes to the app\'s own form for the day', () => {
    expect(QUICK_LOG.map((t) => t.type)).toEqual(['nutrition', 'weight', 'steps', 'photo', 'padel', 'cardio', 'hiit', 'resistance', 'yoga', 'symptom', 'life']);
    expect(quickLogRoute('weight', '2026-12-15', '2026-12-16')).toEqual({ pathname: '/weigh-in', params: { date: '2026-12-15' } });
    expect(quickLogRoute('photo', '2026-12-16', '2026-12-16')).toEqual({ pathname: '/body-photo' });
    expect(quickLogRoute('padel', '2026-12-16', '2026-12-16')).toEqual({ pathname: '/training', params: { type: 'padel', date: '2026-12-16' } });
    expect(quickLogRoute('life', '2026-12-16', '2026-12-16').pathname).toBe('/life-context');
  });
});
