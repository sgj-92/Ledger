import {
  hourLabel, routinesWithHour, wdCheckPatch, windDownDue, windDownHour, windDownItems, windDownNote, windDownReady, windDownState, windDownValue,
} from '../windDown';
import type { Action, Plan, Presets } from '../types';

const today = '2026-12-16';
const a = (id: string, x: Partial<Action>): Action => ({ id, title: id, date: today, status: 'planned', category: 'work', ...x } as Action);
const facts = (x: Partial<Parameters<typeof windDownState>[0]> = {}) => ({ presets: null, dateStr: today, dayRec: null, tomorrow: null, actions: [], ...x });

test('the hour: stored, else 19:00; saved with the routines kept', () => {
  expect(windDownHour(null)).toBe(19);
  expect(windDownHour({ routines: { windDownHour: 21 } } as Presets)).toBe(21);
  expect(windDownHour({ routines: { windDownHour: 30 } } as Presets)).toBe(19);
  expect(hourLabel(9)).toBe('09:00');
  const p = { routines: { plan: [{ id: 'x', key: null, label: 'X', enabled: true }] } } as Presets;
  expect(routinesWithHour(p, 20)).toEqual({ plan: p.routines!.plan, windDownHour: 20 });
  expect(windDownDue(p, new Date(2026, 11, 16, 18, 59))).toBe(false);
  expect(windDownDue(p, new Date(2026, 11, 16, 19, 0))).toBe(true);
});

test('the items: the routine without the folded steps, enabled only', () => {
  expect(windDownItems(null).map((x) => x.id)).toEqual(['wd-partner']);   // the habit app is off by default
});

test('state: two checks first, then the items; nothing done', () => {
  const st = windDownState(facts({ actions: [a('1', {}), a('2', { status: 'completed' }), a('3', { category: 'roadblock' })] }));
  expect(st.total).toBe(3);
  expect(st.done).toBe(0);
  expect(st.checks.map((c) => [c.label, c.value])).toEqual([['Review today', '1 open'], ['Plan tomorrow', 'Not yet']]);
  expect(windDownValue(st)).toBe('0 of 3 complete');
  expect(windDownNote(st)).toBe('3 left. Whatever you don\'t finish tonight, Catch-up will pick up tomorrow.');
  expect(windDownReady(st, null, new Date(2026, 11, 16, 20))).toBe(true);
  expect(windDownReady(st, null, new Date(2026, 11, 16, 12))).toBe(false);
});

test('state: reviewed, tomorrow planned and ticked is complete, done at the review', () => {
  const at = '2026-12-16T21:40:00';
  const st = windDownState(facts({
    dayRec: { caughtUpAt: at, windDown: { checks: { 'wd-partner': at } } },
    tomorrow: { planReviewedAt: '2026-12-16T21:00:00' } as Plan,
  }));
  expect(st.complete).toBe(true);
  expect(st.checks[0].value).toBe('Reviewed 21:40');
  expect(st.checks[1].value).toBe('Planned');
  expect(st.completedAt).toBe(at);
  expect(windDownValue(st)).toBe('Done at 21:40');
  expect(windDownNote(st)).toBe('All done. Tomorrow’s Catch-up will leave today alone.');
  // a tomorrow plan not yet reviewed
  expect(windDownState(facts({ tomorrow: {} as Plan })).checks[1].value).toBe('Not finished');
  // a draft is not a review
  expect(windDownState(facts({ dayRec: { draft: true, status: 'completed' } })).reviewed).toBe(false);
});

test('a tick is built on the Wind-down record as it stands', () => {
  const rec = { status: 'completed', windDown: { completedAt: 'x', checks: { a: 't1' } } };
  expect(wdCheckPatch(rec, 'b', true, 't2')).toEqual({ windDown: { completedAt: 'x', checks: { a: 't1', b: 't2' } } });
  expect(wdCheckPatch(rec, 'a', false, 't2')).toEqual({ windDown: { completedAt: 'x', checks: {} } });
  expect(wdCheckPatch(null, 'a', true, 't')).toEqual({ windDown: { checks: { a: 't' } } });
});
