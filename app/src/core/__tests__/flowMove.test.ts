import { Action, Plan } from '../types';
import { dayFlowItems } from '../flow';
import {
  dayFlowPatch, dropOrder, flowDraggable, flowKey, flowKeys, flowLeftAbove, flowSelNextActs, flowSelectable,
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
  test('untimed things drag, done or not; timed ones stay', () => {
    expect(flowDraggable({ kind: 'action', c: A('1') }, plan)).toBe(true);
    expect(flowDraggable({ kind: 'action', c: A('1', { status: 'completed' }) }, plan)).toBe(true);
    expect(flowDraggable({ kind: 'action', c: A('1', { time: '09:00' }) }, plan)).toBe(false);
    expect(flowDraggable({ kind: 'training', type: 'padel' }, plan)).toBe(false);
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
