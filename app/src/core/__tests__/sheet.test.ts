import { Action } from '../types';
import { changeAction } from '../actions';
import {
  actionEventText, checklistAdd, checklistEdit, checklistToggle, convName, durationChoices, goalLabel, goalPickList,
  movesList, remindAt, showOutcomes, sortUpdates, stateFields, weekOf, addedLabel, createdLabel, hasOwnChecklist,
} from '../sheet';

const D = '2026-12-14';
const A = (extra: Partial<Action> = {}): Action => ({ id: '1', title: 'T', date: D, status: 'planned', ...extra });

describe('status', () => {
  test('each state as the record holds it', () => {
    expect(stateFields(A(), 'in_progress', '', null)).toEqual({ status: 'partial', execState: 'in_progress', statusContext: null, disruptionReason: null });
    expect(stateFields(A({ status: 'partial' }), 'waiting', '  payroll ', null)).toMatchObject({ status: 'partial', execState: 'waiting', statusContext: 'payroll' });
    expect(stateFields(A(), 'blocked', '', null)).toMatchObject({ status: 'planned', execState: 'blocked', statusContext: null });
    expect(stateFields(A(), 'disrupted', '', 'Health')).toMatchObject({ status: 'disrupted', execState: null, disruptionReason: 'Health' });
    expect(stateFields(A(), 'done', '', null)).toMatchObject({ status: 'completed', execState: 'done' });
  });
  test('saved through changeAction: the facts for the timeline', () => {
    const ch = changeAction(A(), stateFields(A(), 'waiting', 'Sam', null));
    expect(ch.patch).toMatchObject({ execState: 'waiting', statusContext: 'Sam' });
    expect(ch.events).toEqual([{ type: 'status', metadata: { fromStatus: 'not_started', toStatus: 'waiting', context: 'Sam' } }]);
  });
  test('disrupted and not done only for the record', () => {
    expect(showOutcomes(A(), D)).toBe(false);
    expect(showOutcomes(A({ date: '2026-12-10' }), D)).toBe(true);
  });
});

describe('when', () => {
  test('durations keep an odd one', () => { expect(durationChoices(50)).toContain(50); expect(durationChoices(30)).toHaveLength(7); });
  test('remind chips follow its time, never before midnight', () => {
    expect(remindAt('at', '09:30')).toBe('09:30');
    expect(remindAt('before', '09:30')).toBe('09:20');
    expect(remindAt('before', '00:05')).toBe('00:00');
  });
});

describe('checklist', () => {
  let n = 0; const id = () => 'i' + ++n;
  test('a pasted list becomes items; done ones go last', () => {
    let l = checklistAdd([], '- one\n2. two\n\n[ ] three', id);
    expect(l.map((x) => x.text)).toEqual(['one', 'two', 'three']);
    l = checklistToggle(l, l[0].id, 'now');
    expect(l.map((x) => x.text + (x.done ? '✓' : ''))).toEqual(['two', 'three', 'one✓']);
    l = checklistAdd(l, 'four', id);
    expect(l.map((x) => x.text)).toEqual(['two', 'three', 'four', 'one']);
    l = checklistEdit(l, l[0].id, '  ');
    expect(l).toHaveLength(3);
  });
  test('not on Replies or a Home request with its own list', () => {
    expect(hasOwnChecklist(A({ sourceType: 'sweep' }))).toBe(false);
    expect(hasOwnChecklist(A({ sourceType: 'home_request', sourceRequestId: 'r' }))).toBe(false);
    expect(hasOwnChecklist(A())).toBe(true);
  });
});

describe('Moves, goals, links', () => {
  test('week start, Monday or Sunday', () => {
    expect(weekOf('2026-12-14')).toBe('2026-12-14');
    expect(weekOf('2026-12-20')).toBe('2026-12-14');
    expect(weekOf('2026-12-14', 'sunday')).toBe('2026-12-13');
  });
  test('open outcomes of the week, and a linked one from anywhere', () => {
    const weeks = { '2026-12-14': { outcomes: [{ id: 'b', text: 'B', order: 2 }, { id: 'a', text: 'A', order: 1 }, { id: 'c', text: 'C', result: 'done', order: 3 }] },
      '2026-12-07': { outcomes: [{ id: 'z', text: 'Old' }] } };
    expect(movesList(weeks, D, 'monday', null).map((o) => o.id)).toEqual(['a', 'b']);
    expect(movesList(weeks, D, 'monday', 'z').map((o) => o.id)).toEqual(['a', 'b', 'z']);
    expect(movesList(weeks, D, 'monday', 'c').map((o) => o.id)).toEqual(['a', 'b', 'c']);
  });
  test('goals: active, quarter ones first, labelled', () => {
    const g = goalPickList([{ id: 'y', title: 'Year', horizon: 'year', period: '2026' }, { id: 'q', title: 'Ship', horizon: 'quarter', period: '2026-Q4' },
      { id: 'x', title: 'Gone', status: 'dropped' }], null);
    expect(g.map((x) => x.id)).toEqual(['q', 'y']);
    expect(goalLabel(g[0])).toBe('Q4 · Ship');
  });
  test('a conversation by title, else its people', () => {
    expect(convName({ id: '1', participants: [{ name: 'Sam' }, { name: 'Jo' }] })).toBe('Sam, Jo');
    expect(convName({ id: '1' })).toBe('Untitled conversation');
  });
});

describe('the private timeline', () => {
  test('facts in words, notes as written, in order', () => {
    const l = sortUpdates([
      { id: '2', type: 'comment', text: 'Called them', at: 3 },
      { id: '1', type: 'status', metadata: { toStatus: 'waiting', context: 'the bank', order: 0 }, at: 1 },
      { id: '3', type: 'moved', metadata: { toDate: '2026-12-15', order: 1 }, at: 1 },
    ]);
    expect(l.map((e) => actionEventText(e, D))).toEqual(['Waiting on the bank', 'Moved to tomorrow', 'Called them']);
    expect(actionEventText({ id: '4', type: 'status', metadata: { reopened: true }, at: 0 }, D)).toBe('Reopened');
    expect(actionEventText({ id: '5', type: 'completed', at: 0 }, D)).toBe('Done ✓');
  });
  test('origin notes', () => {
    expect(addedLabel('2026-12-01')).toBe('Added 1 Dec');
    expect(createdLabel(A({ createdAt: '2026-12-02T09:00:00Z' }), new Date(2026, 11, 14))).toBe('Created 2 December 2026');
  });
});
