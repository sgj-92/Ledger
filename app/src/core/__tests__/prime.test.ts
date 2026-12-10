import { Action, Plan } from '../types';
import {
  checkPatch, enabledRoutine, mergedPrime, primeState, progressLabel, routineAll, savePatch, skipPatch,
} from '../prime';

const D = '2026-12-10';
const facts = (plan: Plan | null, actions: Action[] = [], extra = {}) => ({ plan, actions, dateStr: D, ...extra });

describe('routines', () => {
  test('defaults when none stored', () => {
    expect(enabledRoutine('plan', null).map((i) => i.key)).toEqual(['intention', 'keys', 'focusBlock', 'meals', 'plan', 'sweep']);
    expect(enabledRoutine('move', null)).toHaveLength(5);
  });
  test('stored order wins; new defaults join the end; disabled are left out', () => {
    const presets = { routines: { move: [
      { id: 'move-water', key: 'water', label: 'Water', enabled: true },
      { id: 'move-weigh', key: 'weighIn', label: 'Weigh', enabled: false },
      { id: 'c1', key: null, label: 'Cold shower', enabled: true, custom: true },
    ] } };
    const all = routineAll('move', presets).map((i) => i.id);
    expect(all.slice(0, 3)).toEqual(['move-water', 'move-weigh', 'c1']);
    expect(all).toContain('move-stretch');
    expect(enabledRoutine('move', presets).map((i) => i.id)).not.toContain('move-weigh');
  });
  test('an old default plan order takes the new one', () => {
    const old = ['plan-meals', 'plan-keys', 'plan-plan', 'plan-intention', 'plan-sweep'].map((id) => ({ id, key: null, label: id }));
    const out = routineAll('plan', { routines: { plan: old } }).map((i) => i.id);
    expect(out.slice(0, 5)).toEqual(['plan-intention', 'plan-keys', 'plan-focus', 'plan-meals', 'plan-plan']);
  });
});

describe('state', () => {
  test('nothing done', () => {
    const st = primeState(null, facts({ date: D }));
    expect(st.resolved).toBe(0);
    expect(st.total).toBe(11);
    expect(st.complete).toBe(false);
    expect(progressLabel(st)).toBe('Plan 0/6 · Move 0/5');
  });
  test('evidence from the records', () => {
    const plan: Plan = {
      date: D, meals: ['Oats'], planReviewedAt: 'x', focusBlock: { time: '10:00', durationMin: 60 },
      sweep: { sweptAt: 'y' }, morningPrime: { intention: 'Ship it' },
    };
    const keys: Action[] = [1, 2, 3].map((i) => ({ id: 'k' + i, title: 't', date: D, status: 'planned', isKeyTask: true }));
    const st = primeState(null, facts(plan, keys));
    expect(st.plan.complete).toBe(true);
    const fb = st.plan.items.find((x) => x.item.key === 'focusBlock')!;
    expect(fb.value).toBe('10:00–11:00');
    expect(fb.tickable).toBe(false);
  });
  test('ticks, skips and weigh-in evidence resolve Move', () => {
    const plan: Plan = { date: D, morningPrime: {
      checks: { move: { 'move-supps': 't', 'move-water': 't' } },
      skipped: { 'move-stretch': { at: 't', reason: null }, 'move-photo': { at: 't', reason: null } },
    } };
    const st = primeState(null, facts(plan, [], { weighedIn: true }));
    expect(st.move.complete).toBe(true);
    expect(st.move.done).toBe(3);
    expect(st.move.items.find((x) => x.item.id === 'move-stretch')!.skipped).toBe(true);
  });
  test('a step for later is resolved, and done once its Action is', () => {
    const plan: Plan = { date: D, morningPrime: { later: { 'plan-sweep': { at: 't', actionId: 'prime-x' } } } };
    const act: Action = { id: 'prime-x', title: 'Prime · Comms sweep', date: D, status: 'planned' };
    let s = primeState(null, facts(plan, [act])).plan.items.find((x) => x.item.id === 'plan-sweep')!;
    expect(s.later).toBe(true);
    s = primeState(null, facts(plan, [{ ...act, status: 'completed' }])).plan.items.find((x) => x.item.id === 'plan-sweep')!;
    expect(s.done).toBe(true);
  });
  test('the draft intention counts before it is saved', () => {
    const st = primeState(null, facts({ date: D }, [], { intentionDraft: 'Be calm' }));
    expect(st.plan.items[0].done).toBe(true);
  });
});

describe('patches', () => {
  test('a tick replaces a skip', () => {
    const rec = { skipped: { 'move-water': { at: 't', reason: null } }, checks: { plan: { a: 'x' } } };
    const p = checkPatch(rec, 'move', 'move-water', true, 'now');
    expect(p.checks).toEqual({ plan: { a: 'x' }, move: { 'move-water': 'now' } });
    expect(p.skipped).toEqual({});
    expect(checkPatch({ checks: { move: { w: 't' } } }, 'move', 'w', false, 'now').checks).toEqual({ move: {} });
  });
  test('skip and unskip', () => {
    expect(skipPatch({}, 'move-water', true, 'now')).toEqual({ skipped: { 'move-water': { at: 'now', reason: null } } });
    expect(skipPatch({ skipped: { a: { at: 't', reason: null } } }, 'a', false, 'now')).toEqual({ skipped: {} });
  });
  test('save completes only when earned, and keeps the first completion', () => {
    const open = primeState(null, facts({ date: D }));
    expect(savePatch(open, ' Calm ', 'now')).toEqual({ intention: 'Calm', mealsAcknowledged: true });
    const done = { ...open, complete: true, completedAt: null };
    expect(savePatch(done, 'x', 'now').completedAt).toBe('now');
    expect(savePatch({ ...done, completedAt: 'first' }, 'x', 'now').completedAt).toBe('first');
  });
  test('the merged record keeps everything else on it', () => {
    const plan: Plan = { date: D, morningPrime: { intention: 'a', later: { x: { at: 't', actionId: 'y' } }, someFuture: 1 } };
    expect(mergedPrime(plan, { intention: 'b' }, 'now')).toEqual({
      intention: 'b', later: { x: { at: 't', actionId: 'y' } }, someFuture: 1, updatedAt: 'now',
    });
  });
});
