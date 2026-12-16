import type { Action, Plan } from '../types';
import {
  CzChallenge, CzData, CzTask, CzWeekly, challengeDayResult, challengeDerived, challengeSpanLabel, challengeStepsTarget, challengeTaskMet,
  challengeTaskOn, challengeTaskProgress, challengeTasksOn, challengeTodayLine, clampDay, czActionTitle, czApplyEdit, czDaysComplete, czEnsure,
  czLogPatch, czOffOn, czReconcile, czRemoveTask, czSyncStatus, czTargetLabel, czTaskMeta, czTaskPatch, czWeekLabel, czWeekOf, czWeekRange,
  czWeeklyOn, czWeeklyProgress, czWeeklyStatus, czWeeklyTargetLabel, czwApplyEdit, czwChanges, czwPatch, czwRemove, mergePlanPatches, withWrites,
} from '../challenges';

const today = '2026-12-15';
const base = (x: Partial<CzChallenge> = {}): CzChallenge => ({ id: 'c1', title: 'Reset', status: 'active', startDate: '2026-12-03', endDate: '2027-01-01', tasks: [], ...x });
const data = (x: Partial<CzData> = {}): CzData => ({ plans: {}, steps: {}, actions: [], today, ...x });
const plan = (date: string, x: Record<string, unknown>): Plan => ({ date, ...x });
const pu: CzTask = { id: 't1', title: 'Press ups', kind: 'count', target: 50, unit: 'reps' };
const st: CzTask = { id: 't2', title: 'Steps', kind: 'steps', target: 10000 };
const ck: CzTask = { id: 't3', title: 'No sugar', kind: 'check', asAction: true };

test('the challenge: days, span, the derived line and the day the detail shows', () => {
  const c = base();
  expect(challengeSpanLabel(c, '2026-12-14', '2026-12-20')).toBe('Days 12–18 of 30');
  expect(challengeSpanLabel(c, '2027-02-01', '2027-02-07')).toBeNull();
  expect(challengeDerived('2026-12-03', '2027-01-01', today)).toEqual({ text: '30 days · today is Day 13 of 30', warn: false });
  expect(challengeDerived('2026-12-20', '2026-12-29', today).text).toBe('10 days · starts in 5 days');
  expect(challengeDerived('2026-12-20', '2026-12-19', today).warn).toBe(true);
  expect(clampDay(c, '2026-12-30', today)).toBe(today);
  expect(clampDay(c, '2026-11-01', today)).toBe('2026-12-03');
});

test('a task on a date: its base, the versions up to then, the day’s own edit; removed is off', () => {
  const t: CzTask = { ...pu, versions: [{ from: '2026-12-10', patch: { target: 60 } }, { from: '2026-12-20', patch: { target: 80 } }] };
  const c = base({ tasks: [t] });
  const d = data({ plans: { '2026-12-12': plan('2026-12-12', { challengeTaskEdits: { c1: { t1: { target: 40 } } } }), [today]: plan(today, { challengeTaskEdits: { c1: { t1: { removed: true } } } }) } });
  expect(challengeTaskOn(d, c, t, '2026-12-05')!.target).toBe(50);
  expect(challengeTaskOn(d, c, t, '2026-12-11')!.target).toBe(60);
  expect(challengeTaskOn(d, c, t, '2026-12-12')!.target).toBe(40);
  expect(challengeTaskOn(d, c, t, today)).toBeNull();
  expect(challengeTaskOn(d, c, t, today, true)!.target).toBe(60);
  expect(challengeTaskOn(d, c, { ...t, fromDate: '2026-12-14', untilDate: '2026-12-14' }, '2026-12-13')).toBeNull();
  expect(czOffOn(d, c, today).map((x) => x.id)).toEqual(['t1']);
});

test('a weekly daily goal is a task too, unless the challenge already has a steps task', () => {
  const wk: CzWeekly = { id: 'w1', title: 'Steps', kind: 'steps', target: 70000, dailyGoal: 10000 };
  const wc: CzWeekly = { id: 'w2', title: 'Squats', kind: 'count', target: 350, dailyGoal: 50 };
  const d = data();
  expect(challengeTasksOn(d, base({ weeklyTargets: [wk, wc] }), today).map((t) => t.id)).toEqual(['wg-w1', 'wg-w2']);
  expect(challengeTasksOn(d, base({ tasks: [st], weeklyTargets: [wk, wc] }), today).map((t) => t.id)).toEqual(['t2', 'wg-w2']);
  expect(challengeTasksOn(d, base({ weeklyTargets: [wc] }), today)[1 - 1]).toMatchObject({ weeklyId: 'w2', fromWeekly: true, target: 50, unit: 'reps', asAction: false });
  expect(challengeStepsTarget(d, base({ weeklyTargets: [wk] }), today)).toBe(10000);
  expect(challengeStepsTarget(d, base({ tasks: [{ ...st, target: 8000 }] }), today)).toBe(8000);
  expect(challengeStepsTarget(d, base(), '2027-03-01')).toBeNull();
});

test('values, met, progress: the log, the Steps record, and the day’s Action', () => {
  const c = base({ tasks: [pu, st, ck] });
  const a: Action = { id: 'cz-c1-t3-' + today, title: 'No sugar', date: today, status: 'completed', challengeId: 'c1', challengeTaskId: 't3', czDate: today };
  const d = data({ plans: { [today]: plan(today, { challengeLog: { c1: { t1: { value: 30, at: 'x' } } } }) }, steps: { [today]: { steps: 8420 } }, actions: [a] });
  expect(challengeTaskProgress(d, c, pu, today)).toBe('30 / 50 reps');
  expect(challengeTaskProgress(d, c, pu, today, true)).toBe('30 / 50');
  expect(challengeTaskProgress(d, c, st, today)).toBe('8,420 / 10,000');
  expect(challengeTaskProgress(d, c, st, today, true)).toBe('8.4k / 10k');
  expect(challengeTaskProgress(d, c, ck, today)).toBe('Done');
  expect(challengeTaskMet(d, c, ck, today)).toBe(true);
  expect(challengeTaskProgress(d, c, pu, '2026-12-14')).toBe('— / 50 reps');
  expect(challengeTaskProgress(d, c, { ...pu, target: null }, today)).toBe('30 reps');
  expect(challengeDayResult(d, c, today)).toEqual({ met: 1, total: 3 });
  // met only via its Action
  const a2: Action = { id: 'x', title: 'P', date: today, status: 'completed', challengeId: 'c1', challengeTaskId: 't1', czDate: today };
  expect(challengeTaskProgress({ ...d, actions: [a2] }, c, pu, today)).toBe('30 / 50 reps · done in Actions');
  expect(challengeTaskProgress({ ...d, actions: [a2] }, c, pu, today, true)).toBe('Done');
  expect(czTaskMeta({ ...d, actions: [a2] }, c, { ...pu, asAction: true }, today, true)).toBe('30 / 50 reps · done in Actions');
  expect(czTaskMeta(d, c, { ...pu, asAction: true }, today, true)).toBe('30 / 50 reps · in Actions');
  expect(czTaskMeta(d, c, st, today, false)).toBe('10,000 steps a day · linked to Steps');
  expect(challengeTodayLine(d, c)).toEqual({ text: 'Today · 1 of 3 done', all: false });
  expect(challengeTodayLine(d, base({ startDate: '2027-01-01', endDate: '2027-01-10', tasks: [pu] }))).toBeNull();
  expect(czTargetLabel(ck)).toBe('Every day');
  expect(czTargetLabel({ ...pu, target: null })).toBe('Logged daily');
});

test('a day’s log is written on the day’s plan; null clears just that task', () => {
  const p = plan(today, { challengeLog: { c1: { t1: { value: 3, at: 'a' } }, c0: { x: { value: 1 } } }, meals: ['x'] });
  expect(czLogPatch(p, 'c1', 't2', true, 'b')).toEqual({ challengeLog: { c1: { t1: { value: 3, at: 'a' }, t2: { value: true, at: 'b' } }, c0: { x: { value: 1 } } } });
  expect(czLogPatch(p, 'c1', 't1', null, 'b')).toEqual({ challengeLog: { c1: {}, c0: { x: { value: 1 } } } });
  expect(czLogPatch(null, 'c1', 't1', 5, 'b')).toEqual({ challengeLog: { c1: { t1: { value: 5, at: 'b' } } } });
});

test('weekly targets: the challenge’s own weeks, the week’s status and words', () => {
  const c = base();
  expect(czWeekOf(c, today)).toBe(2);
  expect(czWeekRange(c, 5)).toEqual({ start: '2026-12-31', end: '2027-01-01' });
  expect(czWeekLabel(c, 2)).toBe('Week 2 of 5 · 10 – 16 Dec');
  const t: CzWeekly = { id: 'w2', title: 'Squats', kind: 'count', target: 350, dailyGoal: 50 };
  const d = data({ plans: {
    '2026-12-10': plan('2026-12-10', { challengeLog: { c1: { w2: { value: 60 } } } }),
    '2026-12-12': plan('2026-12-12', { challengeLog: { c1: { w2: { value: 40 } } } }),
  } });
  expect(czWeeklyStatus(d, c, t, 2)).toMatchObject({ total: 100, target: 350, remaining: 250, daysLeft: 2, perDay: 125, atGoal: 1, logged: 2 });
  expect(czWeeklyProgress(d, c, t, 2, true)).toBe('100 / 350');
  expect(czWeeklyProgress(d, c, t, 2)).toBe('100 / 350 reps · 250 to go · about 125 a day · 1 day at 50');
  expect(czWeeklyTargetLabel(t)).toBe('350 reps a week · aim for 50 a day');
  const s: CzWeekly = { id: 'w1', title: 'Steps', kind: 'steps', target: 70000, dailyGoal: 10000 };
  expect(czWeeklyProgress(data({ steps: { '2026-12-14': { steps: 12000 } } }), c, s, 2)).toBe('12,000 / 70,000 steps · 58,000 to go · about 29,000 a day · 1 day at 10k');
  expect(czWeeklyProgress(d, c, t, 1)).toBe('0 / 350 reps · 350 short · 0 days at 50');
});

test('editing a task: just this day, from this day on, every day', () => {
  const t: CzTask = { ...pu, versions: [{ from: '2026-12-20', patch: { target: 80 } }] };
  const c = base({ tasks: [t] });
  const d = data({ plans: {
    '2026-12-08': plan('2026-12-08', { challengeTaskEdits: { c1: { t1: { target: 10 } } } }),
    '2026-12-18': plan('2026-12-18', { challengeTaskEdits: { c1: { t1: { target: 20, title: 'Pushups' } } } }),
  } });
  const day = czApplyEdit(d, c, t, today, 'day', { target: 45 }, 'now');
  expect(day.challenge).toBeNull();
  expect(day.plans).toEqual({ [today]: { challengeTaskEdits: { c1: { t1: { target: 45 } } } } });
  const fw = czApplyEdit(d, c, t, today, 'forward', { target: 45 }, 'now');
  expect((fw.challenge!.tasks as CzTask[])[0].versions).toEqual([{ from: '2026-12-20', patch: { target: 45 } }, { from: today, patch: { target: 45 } }]);
  expect(fw.plans).toEqual({ '2026-12-18': { challengeTaskEdits: { c1: { t1: { title: 'Pushups' } } } } });
  const all = czApplyEdit(d, c, t, today, 'all', { target: 45 }, 'now');
  expect((all.challenge!.tasks as CzTask[])[0]).toMatchObject({ target: 45, versions: [] });
  expect(Object.keys(all.plans).sort()).toEqual(['2026-12-08', '2026-12-18']);
  expect(all.plans['2026-12-08']).toEqual({ challengeTaskEdits: { c1: {} } });
  // "from this day on" on the first day is every day; nothing changed writes nothing
  expect((czApplyEdit(d, c, t, '2026-12-03', 'forward', { target: 45 }, 'now').challenge!.tasks as CzTask[])[0].target).toBe(45);
  expect(czApplyEdit(d, c, t, today, 'forward', {}, 'now')).toEqual({ challenge: null, plans: {} });
  // a one-day task carried on from that day
  const one: CzTask = { ...pu, fromDate: today, untilDate: today };
  expect((czApplyEdit(d, base({ tasks: [one] }), one, today, 'forward', {}, 'now').challenge!.tasks as CzTask[])[0].untilDate).toBeUndefined();
});

test('what an edit changes: this day’s shape, and for wider scopes anything that differs in range', () => {
  const t: CzTask = { ...pu, versions: [{ from: '2026-12-20', patch: { target: 80 } }] };
  const c = base({ tasks: [t] });
  const d = data();
  const vals = { title: 'Press ups', target: 50, unit: 'reps', asAction: false };
  expect(czTaskPatch(d, c, t, t, vals, 'day', today, false)).toEqual({});
  expect(czTaskPatch(d, c, t, t, vals, 'forward', today, false)).toEqual({ target: 50 });
  expect(czTaskPatch(d, c, t, t, { ...vals, asAction: true }, 'day', today, true)).toEqual({ asAction: true, removed: false });
});

test('removing a task: one day, from a day on, or the whole challenge', () => {
  const c = base({ tasks: [pu, st] });
  const d = data();
  expect(czRemoveTask(d, c, pu, today, 'day', 'now').plans).toEqual({ [today]: { challengeTaskEdits: { c1: { t1: { removed: true } } } } });
  expect((czRemoveTask(d, c, pu, today, 'forward', 'now').challenge!.tasks as CzTask[])[0].untilDate).toBe('2026-12-14');
  expect((czRemoveTask(d, c, pu, '2026-12-03', 'forward', 'now').challenge!.tasks as CzTask[]).map((x) => x.id)).toEqual(['t2']);
  expect((czRemoveTask(d, c, pu, today, 'all', 'now').challenge!.tasks as CzTask[]).map((x) => x.id)).toEqual(['t2']);
});

test('weekly edits and removals', () => {
  const t: CzWeekly = { id: 'w2', title: 'Squats', kind: 'count', target: 350, weekEdits: { 1: { target: 300 }, 3: { target: 200 } }, versions: [] };
  const c = base({ weeklyTargets: [t] });
  const wk = czwApplyEdit(c, t, 2, 'week', { target: 400 }, 'now').weeklyTargets as CzWeekly[];
  expect(wk[0].weekEdits).toEqual({ 1: { target: 300 }, 2: { target: 400 }, 3: { target: 200 } });
  const fw = czwApplyEdit(c, t, 2, 'forward', { target: 400 }, 'now').weeklyTargets as CzWeekly[];
  expect(fw[0].weekEdits).toEqual({ 1: { target: 300 } });
  expect(fw[0].versions).toEqual([{ fromWeek: 2, patch: { target: 400 } }]);
  expect(czWeeklyOn(c, fw[0], 4)!.target).toBe(400);
  expect(czWeeklyOn(c, fw[0], 1)!.target).toBe(300);
  const rm = czwRemove(c, t, 2, 'forward', 'now').weeklyTargets as CzWeekly[];
  expect(rm[0]).toMatchObject({ untilWeek: 1, weekEdits: { 1: { target: 300 } } });
  expect((czwRemove(c, t, 1, 'forward', 'now').weeklyTargets as CzWeekly[]).length).toBe(0);
  expect(czwPatch(t, t, { title: 'Squats', target: 350, unit: null, dailyGoal: null }, 'forward', 2, false)).toEqual({ target: 350 });
  expect(czwChanges(t, 'week', {})).toBe(false);
  expect(czwChanges({ ...t, untilWeek: 2 }, 'forward', {})).toBe(true);
});

test('Actions: made for today and later, once, and following a change', () => {
  const c = base({ tasks: [ck, pu] });
  const d = data();
  const e = czEnsure(d, c, today, 'now')!;
  expect(e.made).toEqual({ t3: 'cz-c1-t3-' + today });
  expect(e.items[0]).toMatchObject({ id: 'cz-c1-t3-' + today, title: 'No sugar', czTitle: 'No sugar', category: 'training', status: 'planned', challengeId: 'c1', challengeTaskId: 't3', czDate: today });
  expect(czEnsure(d, c, '2026-12-14', 'now')).toBeNull();
  expect(czEnsure(data({ plans: { [today]: plan(today, { challengeActions: { c1: { t3: 'x' } } }) } }), c, today, 'now')).toBeNull();
  expect(czActionTitle({ ...pu })).toBe('Press ups · 50 reps');
  expect(czActionTitle({ ...st })).toBe('Steps · 10,000 steps');

  // switched off: today's open Action goes and is forgotten; a renamed one keeps its name
  const a: Action = { id: 'cz-c1-t3-' + today, title: 'No sugar', czTitle: 'No sugar', date: today, status: 'planned', challengeId: 'c1', challengeTaskId: 't3', czDate: today };
  const d2 = data({ actions: [a], plans: { [today]: plan(today, { challengeActions: { c1: { t3: a.id } } }) } });
  const off = base({ tasks: [{ ...ck, asAction: false }, pu] });
  const r = czReconcile(d2, off, 't3');
  expect(r.deletes.map((x) => x.id)).toEqual([a.id]);
  expect(r.plans).toEqual({ [today]: { challengeActions: { c1: {} } } });
  const renamed = czReconcile(d2, base({ tasks: [{ ...ck, title: 'No sweets' }] }), 't3');
  expect(renamed.retitles).toEqual([{ a, title: 'No sweets' }]);
  expect(czReconcile({ ...d2, actions: [{ ...a, title: 'Mine' }] }, base({ tasks: [{ ...ck, title: 'No sweets' }] }), 't3').retitles).toEqual([]);
  // a completed one stays, even when the challenge is cancelled
  expect(czReconcile({ ...d2, actions: [{ ...a, status: 'completed' }] }, { ...c, status: 'cancelled' }).deletes).toEqual([]);
  // logging keeps the Action in step
  expect(czSyncStatus(d2, c, ck, today, true)).toEqual({ a, status: 'completed' });
  expect(czSyncStatus(d2, c, ck, today, false)).toBeNull();
});

test('days complete and applying writes', () => {
  const c = base({ tasks: [pu] });
  const d = data({ plans: {
    '2026-12-14': plan('2026-12-14', { challengeLog: { c1: { t1: { value: 50 } } } }),
    '2026-12-13': plan('2026-12-13', { challengeLog: { c1: { t1: { value: 10 } } } }),
  } });
  const h = czDaysComplete(d, c);
  expect(h.days.map((x) => x.date)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', today]);
  expect(h.days.find((x) => x.date === '2026-12-14')!.cls).toBe('all');
  expect(h).toMatchObject({ complete: 1, n: 13 });
  expect(mergePlanPatches({ a: { x: 1 } }, { a: { y: 2 }, b: { z: 3 } })).toEqual({ a: { x: 1, y: 2 }, b: { z: 3 } });
  const w = withWrites(d, { [today]: { challengeLog: { c1: { t1: { value: 50 } } } } });
  expect(challengeTaskMet(w, c, pu, today)).toBe(true);
});
