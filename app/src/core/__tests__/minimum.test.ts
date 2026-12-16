import {
  isMinimumAction, minimumActionPlan, minimumActionRecord, minimumActionsToRemove, minimumAreaMet, minimumAreasOn, minimumDayChoice,
  minimumDayCommit, minimumDayItems, minimumDayOn, minimumDayValue, minimumItemsClean, minimumPreselect, minimumRoutineKeep,
  minimumsForDay, minimumsFromItems, minimumsOf, minimumSplit, minimumStepAreas, minimumStepDraft, minimumsWith, primeMinimumProgress,
  showedUpAny, showedUpIndex, showedUpLine, showedUpOn, showedUpStats, windDownMinimumKeeps,
} from '../minimum';
import { windDownState } from '../windDown';
import { addDays } from '../dates';
import type { Action, Plan, Presets, RoutineItem } from '../types';

const today = '2026-12-16';
const a = (id: string, x: Partial<Action>): Action => ({ id, title: id, date: today, status: 'planned', category: 'work', ...x } as Action);
const plan = (x: Record<string, unknown>, date = today): Plan => ({ date, ...x } as Plan);
const presets = { minimums: { training: { text: ' 10 press-ups ' }, comms: { text: 'Reply to one person' }, bogus: { text: 'x' }, work: { text: '' } } } as unknown as Presets;

test('minimums from presets: known areas in order, trimmed, empty ones left out', () => {
  expect(minimumsOf(null)).toEqual([]);
  expect(minimumsOf(presets).map((m) => [m.area, m.text, m.category])).toEqual([
    ['training', '10 press-ups', 'training'], ['comms', 'Reply to one person', 'communicate'],
  ]);
  expect(minimumsOf({ minimums: { food: { text: 'x'.repeat(100) } } } as unknown as Presets)[0].text).toHaveLength(80);
  expect(minimumStepAreas().map((x) => x.key)).toEqual(['training', 'food', 'comms', 'work', 'home', 'other']);
});

test('Settings: one area, built on the stored minimums; empty deletes it', () => {
  const next = minimumsWith(presets, 'food', ' log one meal ');
  expect(next.food).toEqual({ text: 'log one meal' });
  expect(next.training).toEqual({ text: ' 10 press-ups ' });
  expect(minimumsWith(presets, 'training', '  ').training).toBeUndefined();
});

test('the day: on, choice, its own items over the defaults', () => {
  expect(minimumDayChoice(null)).toBeNull();
  expect(minimumDayChoice(plan({ minimumDay: { on: false } }))).toBe('normal');
  expect(minimumDayChoice(plan({ minimumDay: { on: true } }))).toBe('minimum');
  expect(minimumDayValue(false, 'prime', 'T')).toEqual({ on: false, at: 'T', by: 'prime' });
  expect(minimumItemsClean({ training: ' two sets ', food: '', nope: 'x', other: 'walk' })).toEqual({ training: 'two sets', other: 'walk' });
  expect(minimumsFromItems({ other: 'walk', training: 'two sets' }).map((m) => m.area)).toEqual(['training', 'other']);
  const on = plan({ minimumDay: { on: true, items: { training: 'two sets per muscle group', other: 'walk' } } });
  expect(minimumDayOn(on)).toBe(true);
  expect(minimumDayItems(plan({ minimumDay: { on: false, items: { other: 'walk' } } }))).toBeNull();
  expect(minimumsForDay(on, presets).map((m) => m.text)).toEqual(['two sets per muscle group', 'walk']);
  expect(minimumsForDay(plan({ minimumDay: { on: true } }), presets).map((m) => m.area)).toEqual(['training', 'comms']);
});

test('the step: prefilled from defaults, or the day’s own while it is on', () => {
  expect(minimumStepDraft(null, presets)).toEqual({ training: ' 10 press-ups ', food: '', comms: 'Reply to one person', work: '', home: '', other: '' });
  expect(minimumStepDraft(null, null).other).toBe('');
  const on = plan({ minimumDay: { on: true, items: { other: 'walk' } } });
  expect(minimumStepDraft(on, presets)).toEqual({ training: '', food: '', comms: '', work: '', home: '', other: 'walk' });
  expect(minimumStepDraft(plan({ minimumDay: { on: false, items: { other: 'walk' } } }), presets).comms).toBe('Reply to one person');
});

test('Commit: built on the record, first at/by kept when changing', () => {
  const first = minimumDayCommit(null, { training: ' two sets ', food: '' }, 'prime', 'T1');
  expect(first).toEqual({ on: true, at: 'T1', by: 'prime', items: { training: 'two sets' } });
  const again = minimumDayCommit({ ...first, extra: 1 } as never, { other: 'walk' }, 'today', 'T2');
  expect(again).toEqual({ on: true, at: 'T1', by: 'prime', extra: 1, items: { other: 'walk' } });
  expect(minimumDayCommit({ on: false, at: 'T0', by: 'today' }, { other: 'x' }, 'prime', 'T3')).toMatchObject({ at: 'T3', by: 'prime' });
});

test('the Action: fixed id, the area’s category, sourced as minimum', () => {
  const x = minimumActionRecord(today, { area: 'comms', text: 'Reply to one person', category: 'communicate' }, 'T');
  expect(x).toMatchObject({ id: 'minimum-2026-12-16-comms', date: today, title: 'Reply to one person', category: 'communicate', status: 'planned', sourceType: 'minimum', minimumArea: 'comms' });
  expect(isMinimumAction(x)).toBe(true);
});

test('the Action plan: add the new, rename the changed, remove the cleared; a ticked one is kept', () => {
  const acts = [
    a('minimum-2026-12-16-training', { sourceType: 'minimum', minimumArea: 'training', title: 'old', category: 'training' }),
    a('minimum-2026-12-16-comms', { sourceType: 'minimum', minimumArea: 'comms', title: 'Reply', category: 'communicate' }),
    a('minimum-2026-12-16-work', { sourceType: 'minimum', minimumArea: 'work', title: 'done one', status: 'completed' }),
    a('minimum-2026-12-16-home', { sourceType: 'minimum', minimumArea: 'home', title: 'ticked', status: 'completed' }),
    a('other-1', {}),
  ];
  const ch = minimumActionPlan(today, { training: 'two sets', work: 'renamed', other: 'walk' }, acts, 'T');
  expect(ch.add.map((x) => x.id)).toEqual(['minimum-2026-12-16-other']);
  expect(ch.add[0]).toMatchObject({ category: 'personal', title: 'walk' });
  expect(ch.rename).toEqual([{ id: 'minimum-2026-12-16-training', title: 'two sets' }]);
  expect(ch.remove).toEqual(['minimum-2026-12-16-comms']);
  expect(minimumActionPlan(today, { comms: 'Reply' }, acts, 'T').add).toEqual([]);   // twice adds nothing
});

test('turning it off removes only the day’s minimum Actions not done', () => {
  const acts = [
    a('minimum-2026-12-16-training', { sourceType: 'minimum' }),
    a('minimum-2026-12-16-comms', { sourceType: 'minimum', status: 'completed' }),
    a('x', {}),
    a('minimum-2026-12-15-work', { sourceType: 'minimum', date: '2026-12-15' }),
  ];
  expect(minimumActionsToRemove(today, acts).map((c) => c.id)).toEqual(['minimum-2026-12-16-training']);
});

test('met per area: sessions, Actions, the sweep, the minimum Action; other only by its Action', () => {
  const ix = showedUpIndex(
    [{ type: 'padel', date: '2026-12-09' }, { type: 'nutrition', date: '2026-12-08' }, { type: 'weight', date: '2026-12-07' }],
    [
      a('c1', { category: 'communicate', status: 'completed', date: '2026-12-10' }),
      a('w1', { category: 'work', status: 'completed', date: '2026-12-11' }),
      a('f1', { category: 'family', status: 'planned', date: '2026-12-11' }),
      a('m1', { sourceType: 'minimum', minimumArea: 'home', category: 'family', status: 'completed', date: '2026-12-12' }),
      a('m2', { sourceType: 'minimum', minimumArea: 'other', category: 'personal', status: 'completed', date: '2026-12-13' }),
      a('p1', { category: 'personal', status: 'completed', date: '2026-12-14' }),
      a('r1', { category: 'roadblock', status: 'completed', date: '2026-12-05' }),
    ],
    [plan({ sweep: { sweptAt: 'x' } }, '2026-12-06')],
  );
  expect(minimumAreaMet('training', ix['2026-12-09'])).toBe(true);
  expect(minimumAreaMet('training', ix['2026-12-07'])).toBe(false);
  expect(minimumAreaMet('food', ix['2026-12-08'])).toBe(true);
  expect(minimumAreaMet('comms', ix['2026-12-10'])).toBe(true);
  expect(minimumAreaMet('comms', ix['2026-12-06'])).toBe(true);
  expect(minimumAreaMet('work', ix['2026-12-11'])).toBe(true);
  expect(minimumAreaMet('home', ix['2026-12-11'])).toBe(false);
  expect(minimumAreaMet('home', ix['2026-12-12'])).toBe(true);
  expect(minimumAreaMet('other', ix['2026-12-13'])).toBe(true);
  expect(minimumAreaMet('other', ix['2026-12-14'])).toBe(false);   // a personal Action isn't the free line
  expect(ix['2026-12-05']).toBeUndefined();                          // a roadblock is no evidence
});

test('showedUp: a day’s own minimums count that day, else the defaults; a ticked minimum always counts', () => {
  const defaults = minimumsOf(presets);   // training, comms
  const ix = showedUpIndex(
    [{ type: 'padel', date: '2026-12-14' }],
    [a('m', { sourceType: 'minimum', minimumArea: 'other', status: 'completed', date: '2026-12-15' })],
    [plan({ minimumDay: { on: true, items: { other: 'walk' } } }, '2026-12-15'), plan({ minimumDay: { on: true, items: { food: 'one meal' } } }, '2026-12-14')],
  );
  expect(minimumAreasOn(defaults, ix['2026-12-14'])).toEqual(['food']);
  expect(minimumAreasOn(defaults, undefined)).toEqual(['training', 'comms']);
  expect(showedUpOn(defaults, ix['2026-12-15'])).toBe(true);
  expect(showedUpOn(defaults, ix['2026-12-14'])).toBe(false);   // the 14th set only food
  const ix2 = showedUpIndex([], [a('m', { sourceType: 'minimum', minimumArea: 'training', status: 'completed' })],
    [plan({ minimumDay: { on: true, items: { other: 'walk' } } })]);
  expect(showedUpOn(defaults, ix2[today])).toBe(true);           // cleared after it was ticked: still counts
  expect(showedUpAny([], ix2)).toBe(true);
  expect(showedUpAny([], showedUpIndex([], [], []))).toBe(false);
});

test('the stats: run ends today if met, else yesterday; 365+ cap; longest and minimum days', () => {
  const defaults = minimumsOf(presets);
  const sessions = [0, 1, 2].map((i) => ({ type: 'cardio', date: addDays(today, -i) }));
  const older = [10, 11, 12, 13, 14].map((i) => ({ type: 'hiit', date: addDays(today, -i) }));
  const plans = [plan({ minimumDay: { on: true } }, addDays(today, -1)), plan({ minimumDay: { on: true } }, addDays(today, -40))];
  expect(showedUpStats(today, defaults, showedUpIndex([...sessions, ...older], [], plans)))
    .toEqual({ run: 3, metToday: true, longest: 5, minimumDays30: 1, capped: false });
  const y = showedUpStats(today, defaults, showedUpIndex(sessions.slice(1), [], []));
  expect([y.run, y.metToday]).toEqual([2, false]);
  const all = Array.from({ length: 400 }, (_, i) => ({ type: 'yoga', date: addDays(today, -i) }));
  const c = showedUpStats(today, defaults, showedUpIndex(all, [], []));
  expect([c.run, c.capped]).toEqual([365, true]);
  expect(showedUpStats(today, [], showedUpIndex(sessions, [], [])).run).toBe(0);
});

test('the line', () => {
  const r = (x: Partial<ReturnType<typeof showedUpStats>>) => ({ run: 0, metToday: false, longest: 0, minimumDays30: 0, capped: false, ...x });
  expect(showedUpLine(r({ metToday: true, run: 1 }))).toBe('✓ Showed up today');
  expect(showedUpLine(r({ metToday: true, run: 4 }))).toBe('✓ Showed up today · 4 days running');
  expect(showedUpLine(r({ metToday: true, run: 365, capped: true }))).toBe('✓ Showed up today · 365+ days running');
  expect(showedUpLine(r({ run: 3 }))).toBe('Showed up 3 days running — one minimum keeps it going');
  expect(showedUpLine(r({ run: 1 }))).toBe('Showed up 1 day running — one minimum keeps it going');
  expect(showedUpLine(r({}))).toBe('One minimum starts a run');
});

test('Prime on a minimum day: only the intention counts', () => {
  const it = (key: string | null, resolved: boolean) => ({ item: { id: key || 'x', key, label: 'L', enabled: true } as RoutineItem, resolved });
  expect(minimumRoutineKeep('plan', it('intention', false).item)).toBe(true);
  expect(minimumRoutineKeep('move', it('intention', false).item)).toBe(false);
  expect(primeMinimumProgress([it('intention', false), it(null, false)], '')).toEqual({ resolved: 0, total: 1, complete: false });
  expect(primeMinimumProgress([it('intention', true), it(null, false)], '')).toEqual({ resolved: 1, total: 1, complete: true });
  expect(primeMinimumProgress([it(null, false)], 'Go gently')).toEqual({ resolved: 1, total: 1, complete: true });
});

test('Wind-down on a minimum day: only Review today counts, the rest folds', () => {
  expect(windDownMinimumKeeps('wd-check-review')).toBe(true);
  expect(windDownMinimumKeeps('wd-check-plan')).toBe(false);
  const st = windDownState({ presets: null, dateStr: today, dayRec: null, tomorrow: null, actions: [], minimum: true });
  expect(st.checks.map((c) => c.id)).toEqual(['wd-check-review']);
  expect(st.items).toEqual([]);
  expect([st.done, st.total]).toEqual([0, 1]);
  expect(st.rest.checks.map((c) => c.id)).toEqual(['wd-check-plan']);
  expect(st.rest.items.length).toBeGreaterThan(0);
  const normal = windDownState({ presets: null, dateStr: today, dayRec: null, tomorrow: null, actions: [] });
  expect(normal.checks).toHaveLength(2);
  expect(normal.rest).toEqual({ checks: [], items: [] });
});

test('Catch-up preselects Minimum day; Today splits the minimums out in the areas’ order', () => {
  const on = plan({ minimumDay: { on: true } });
  expect(minimumPreselect(null, on)).toBe('minimum');
  expect(minimumPreselect('partial', on)).toBe('partial');
  expect(minimumPreselect(null, null)).toBeNull();
  const sp = minimumSplit([a('o', { sourceType: 'minimum', minimumArea: 'other' }), a('x', {}), a('t', { sourceType: 'minimum', minimumArea: 'training' })]);
  expect([sp.minimum.map((c) => c.id), sp.rest.map((c) => c.id)]).toEqual([['t', 'o'], ['x']]);
});
