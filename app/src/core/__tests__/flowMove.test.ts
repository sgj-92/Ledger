import { Action, Plan } from '../types';
import { dayFlowItems } from '../flow';
import {
  dayFlowPatch, dropOrder, flowCanStep, flowDraggable, flowMoveRange, flowKey, flowKeys, flowLeftAbove, flowSelNextActs, flowSelectable,
  mergeSubsetOrder, moveFlowGroupAfter, moveFlowItem, moveRestAfter,
} from '../flowMove';

const D = '2026-12-14';
const A = (id: string, extra: Partial<Action> = {}): Action => ({ id, title: 'T' + id, date: D, status: 'planned', createdAt: '2026-12-01T0' + id, ...extra });

describe('merging a shown order into the full one', () => {
  test('shown ids fill the slots they held', () => {
    expect(mergeSubsetOrder(['a', 'x', 'b', 'y', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'x', 'a', 'y', 'b']);
  });
});

describe('what moves', () => {
  const plan: Plan = { date: D, trainingTypes: ['padel', 'yoga'], trainingDetails: { padel: { activityTime: '18:00' }, yoga: { completed: true } } };
  test('untimed things drag, done or not; timed ones drag until done', () => {
    expect(flowDraggable({ kind: 'action', c: A('1') }, plan)).toBe(true);
    expect(flowDraggable({ kind: 'action', c: A('1', { status: 'completed' }) }, plan)).toBe(true);
    expect(flowDraggable({ kind: 'action', c: A('1', { time: '09:00' }) }, plan)).toBe(true);
    expect(flowDraggable({ kind: 'action', c: A('1', { time: '09:00', status: 'completed' }) }, plan)).toBe(false);
    expect(flowDraggable({ kind: 'training', type: 'padel' }, plan)).toBe(true);
    const donePadel: Plan = { ...plan, trainingDetails: { padel: { activityTime: '18:00', completed: true } } };
    expect(flowDraggable({ kind: 'training', type: 'padel' }, donePadel)).toBe(false);
  });
  test('Select chooses unfinished, untimed things', () => {
    expect(flowSelectable({ kind: 'action', c: A('1') }, plan)).toBe(true);
    expect(flowSelectable({ kind: 'action', c: A('1', { status: 'completed' }) }, plan)).toBe(false);
    expect(flowSelectable({ kind: 'training', type: 'yoga' }, plan)).toBe(false);
    expect(flowSelectable({ kind: 'training', type: 'padel' }, plan)).toBe(false);
  });
});

describe('saving the flow', () => {
  const acts = [A('1'), A('2'), A('3')];
  test('refs, and the day order when Actions passed each other', () => {
    const plan: Plan = { date: D, actionOrder: ['1', '2', '3'] };
    const p = dayFlowPatch(acts, plan, D, ['a:2', 'a:1', 't:padel', 'a:3']);
    expect(p.dayFlow).toEqual([{ kind: 'action', id: '2' }, { kind: 'action', id: '1' }, { kind: 'training', type: 'padel' }, { kind: 'action', id: '3' }]);
    expect(p.actionOrder).toEqual(['2', '1', '3']);
  });
  test('no actionOrder when only training moved', () => {
    const plan: Plan = { date: D, actionOrder: ['1', '2', '3'] };
    expect(dayFlowPatch(acts, plan, D, ['t:padel', 'a:1', 'a:2', 'a:3']).actionOrder).toBeUndefined();
  });
  test("the web's sprints keep their places", () => {
    const plan: Plan = { date: D, dayFlow: [{ kind: 'sprint', id: 's0' }, { kind: 'action', id: '1' }, { kind: 'sprint', id: 's1' }, { kind: 'sprint', id: 's2' }, { kind: 'action', id: '2' }] };
    const p = dayFlowPatch(acts, plan, D, ['a:2', 'a:1', 'a:3']);
    expect(p.dayFlow.map((r) => (r.kind === 'training' ? r.type : r.id))).toEqual(['s0', '2', '1', 's1', 's2', '3']);
  });
  test('a saved order reads back as saved', () => {
    const plan: Plan = { date: D, trainingTypes: ['padel'] };
    const keys = ['a:3', 't:padel', 'a:1', 'a:2'];
    const saved = { ...plan, ...dayFlowPatch(acts, plan, D, keys) } as Plan;
    expect(flowKeys(acts, saved, D)).toEqual(keys);
  });
});

describe('moving', () => {
  test('a step up or down', () => {
    expect(moveFlowItem(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveFlowItem(['a', 'b', 'c'], 'c', 1)).toBeNull();
  });
  test('a dragged row carries the rest of the choice', () => {
    // b and d chosen; b dropped after c: d closes up behind it
    expect(dropOrder(['a', 'b', 'c', 'd', 'e'], ['a', 'c', 'b', 'd', 'e'], 'b', ['b', 'd'])).toEqual(['a', 'c', 'b', 'd', 'e']);
    expect(dropOrder(['a', 'b', 'c', 'd', 'e'], ['b', 'a', 'c', 'd', 'e'], 'b', ['b', 'e'])).toEqual(['b', 'e', 'a', 'c', 'd']);
    // not part of the choice: only it moves
    expect(dropOrder(['a', 'b', 'c'], ['b', 'a', 'c'], 'b', ['c', 'a'])).toEqual(['b', 'a', 'c']);
    // a drop among the shown leaves the hidden where they were
    expect(dropOrder(['a', 'x', 'b', 'c'], ['c', 'a', 'b'], 'c', [])).toEqual(['c', 'x', 'a', 'b']);
  });
  test('the chosen ones after something, or at the start', () => {
    expect(moveFlowGroupAfter(['a', 'b', 'c', 'd'], ['d', 'a'], 'c')).toEqual(['b', 'c', 'a', 'd']);
    expect(moveFlowGroupAfter(['a', 'b', 'c', 'd'], ['c'], null)).toEqual(['c', 'a', 'b', 'd']);
    expect(moveFlowGroupAfter(['a', 'b'], ['a'], 'zz')).toBeNull();
  });
  test('next day: unfinished Actions, not sweeps or training', () => {
    const acts = [A('1'), A('2', { status: 'completed' }), A('3', { sourceType: 'sweep' })];
    expect(flowSelNextActs(acts, ['a:1', 'a:2', 'a:3', 't:padel']).map((c) => c.id)).toEqual(['1']);
  });
  test("what's left above a timed thing moves after it", () => {
    const acts = [A('1'), A('2', { status: 'completed' }), A('3'), A('4', { time: '09:00' }), A('5')];
    const plan: Plan = { date: D, dayFlow: ['1', '2', '3', '4', '5'].map((id) => ({ kind: 'action', id })) };
    const items = dayFlowItems(acts, plan, D);
    // 4 is timed: applyTimeOrder keeps it in the slot it holds
    expect(items.map(flowKey)).toEqual(['a:1', 'a:2', 'a:3', 'a:4', 'a:5']);
    expect(flowLeftAbove(items, 'a:4').map(flowKey)).toEqual(['a:1', 'a:3']);
    expect(moveRestAfter(items, 'a:4')).toEqual(['a:2', 'a:4', 'a:1', 'a:3', 'a:5']);
    expect(moveRestAfter(items, 'a:1')).toBeNull();
  });
});

// Shaun, 2026-12-16: "Cardio should be able to be moved before my tasks as they don't have a
// time attached, but blocked from moving after another event"
describe('a timed thing among untimed ones', () => {
  const timedSet = (ks: string[]) => (k: string) => ks.includes(k);
  // Replies, Cardio 09:16, Strength, then a 12:00 Action
  const all = ['a:replies', 't:cardio', 't:resistance', 'a:lunch'];
  const isTimed = timedSet(['t:cardio', 'a:lunch']);
  test('it can go above an untimed one and below one, never past a timed one', () => {
    expect(flowMoveRange(all, all, 't:cardio', isTimed)).toEqual({ min: 0, max: 2 });
    expect(flowCanStep(all, all, 't:cardio', -1, isTimed)).toBe(true);
    expect(flowCanStep(all, all, 't:cardio', 1, isTimed)).toBe(true);
    const down = moveFlowItem(all, 't:cardio', 1)!;
    expect(flowCanStep(down, down, 't:cardio', 1, isTimed)).toBe(false);   // a:lunch is timed
    expect(flowMoveRange(all, all, 'a:lunch', isTimed)).toEqual({ min: 2, max: 3 });
  });
  test('untimed ones go anywhere, as before', () => {
    expect(flowMoveRange(all, all, 'a:replies', isTimed)).toEqual({ min: 0, max: 3 });
    expect(flowCanStep(all, all, 'a:replies', -1, isTimed)).toBe(false);
    expect(flowCanStep(all, all, 'a:replies', 1, isTimed)).toBe(true);
  });
  test('a timed one folded away (Hide done and past) still stops it', () => {
    const full = ['a:x', 't:padel', 'a:y', 'a:z', 'a:w'];
    const shown = ['a:x', 'a:z', 'a:w'];   // padel done and folded; a:y done too
    const isT = timedSet(['t:padel', 'a:z']);
    expect(flowMoveRange(full, shown, 'a:z', isT)).toEqual({ min: 1, max: 2 });
    expect(flowCanStep(full, shown, 'a:z', -1, isT)).toBe(false);
    expect(flowCanStep(full, shown, 'a:z', 1, isT)).toBe(true);
  });
  test('moved above an untimed one, it keeps its time and its timed place in the flow', () => {
    const plan: Plan = { date: D, trainingTypes: ['cardio', 'resistance'], trainingDetails: { cardio: { activityTime: '09:16' } } };
    const acts = [A('1')];
    const keys = flowKeys(acts, plan, D);
    expect(keys).toEqual(['a:1', 't:cardio', 't:resistance']);
    const moved = moveFlowItem(keys, 't:cardio', -1)!;
    const p2: Plan = { ...plan, ...dayFlowPatch(acts, plan, D, moved) };
    expect(flowKeys(acts, p2, D)).toEqual(['t:cardio', 'a:1', 't:resistance']);
  });
});
