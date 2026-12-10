import { Action } from '../types';
import {
  changeAction, completesInLedger, newAction, sortByOrderHint, todayActions, toggleDone, whyChange,
} from '../actions';

const A = (id: string, extra: Partial<Action> = {}): Action => ({
  id, title: 'Task ' + id, date: '2026-12-10', status: 'planned', createdAt: '2026-12-01T0' + id, ...extra,
});

describe('ordering', () => {
  test('explicit order first, then creation order', () => {
    const out = sortByOrderHint([A('1'), A('2'), A('3')], ['3', '1']).map((c) => c.id);
    expect(out).toEqual(['3', '1', '2']);
  });
  test('timed Actions keep timed slots, sorted by time', () => {
    const out = sortByOrderHint([A('1', { time: '15:00' }), A('2'), A('3', { time: '09:00' })], []).map((c) => c.id);
    expect(out).toEqual(['3', '2', '1']);
  });
  test('today splits roadblocks, open and done, other days left out', () => {
    const t = todayActions([
      A('1'), A('2', { status: 'completed' }), A('3', { category: 'roadblock' }), A('4', { date: '2026-12-11' }),
    ], '2026-12-10', { date: '2026-12-10', actionOrder: [] });
    expect(t.open.map((c) => c.id)).toEqual(['1']);
    expect(t.done.map((c) => c.id)).toEqual(['2']);
    expect(t.roadblocks.map((c) => c.id)).toEqual(['3']);
    expect(t.outstanding).toBe(1);
  });
});

describe('tick off', () => {
  test('done writes status and exec state, and a completed event', () => {
    const r = toggleDone(A('1', { execState: 'in_progress' }));
    expect(r.patch).toEqual({ status: 'completed', execState: 'done', statusContext: null });
    expect(r.events).toEqual([{ type: 'completed', metadata: { fromStatus: 'not_started' } }]);
  });
  test('done on an Action that never had an exec state still records done (as the web does, prev known)', () => {
    const r = toggleDone(A('1'));
    expect(r.patch.status).toBe('completed');
    expect(r.patch.execState).toBe('done');
  });
  test('reopen starts again and says so', () => {
    const r = toggleDone(A('1', { status: 'completed', execState: 'done' }));
    expect(r.patch).toEqual({ status: 'planned', execState: 'not_started', statusContext: null });
    expect(r.events[0]).toEqual({ type: 'status', metadata: { fromStatus: 'done', toStatus: 'not_started', reopened: true } });
  });
  test('the patch never names fields it does not change', () => {
    const r = toggleDone(A('1', { why: 'x', sj: true, checklist: [{ id: 'a' }] }));
    expect(Object.keys(r.patch).sort()).toEqual(['execState', 'status', 'statusContext']);
  });
  test('sweep, conversation and matter Actions finish in Ledger', () => {
    expect(completesInLedger(A('1', { sourceType: 'sweep' }))).toMatch(/sweep/);
    expect(completesInLedger(A('1', { conversationId: 'c' }))).toMatch(/conversation/);
    expect(completesInLedger(A('1', { matterId: 'm' }))).toMatch(/matter/);
    expect(completesInLedger(A('1'))).toBeNull();
    expect(completesInLedger(A('1', { sourceType: 'sweep', status: 'completed' }))).toBeNull();
  });
});

describe('edits', () => {
  test('a move counts, loses key-task standing and records moved', () => {
    const r = changeAction(A('1', { isKeyTask: true, moveCount: 1, originalDate: '2026-12-09' }), { date: '2026-12-11' });
    expect(r.patch).toEqual({ date: '2026-12-11', moveCount: 2, isKeyTask: false });
    expect(r.events).toEqual([{ type: 'moved', metadata: { fromDate: '2026-12-10', toDate: '2026-12-11' } }]);
  });
  test('a move keeps the first date as originalDate when there was none', () => {
    const r = changeAction(A('1', { createdAt: '2026-12-08T10:00:00Z' }), { date: '2026-12-11' });
    expect(r.patch.originalDate).toBe('2026-12-08');
  });
  test('an unchanged field is no change', () => {
    expect(changeAction(A('1'), { title: 'Task 1' }).patch).toEqual({});
  });
  test('why: written only when changed, then his', () => {
    expect(whyChange(A('1', { why: 'Keeps the client', whySuggested: true }), 'Keeps the client')).toEqual({});
    expect(whyChange(A('1', { why: 'a', whySuggested: true }), '  b  ')).toEqual({ why: 'b', whySuggested: false });
    expect(whyChange(A('1'), '')).toEqual({});
    expect(whyChange(A('1', { why: '' }), '')).toEqual({});
    expect(whyChange(A('1'), 'x'.repeat(200)).why).toHaveLength(140);
  });
  test('a new Action has the web shape', () => {
    expect(newAction('2026-12-10', ' Call  the bank ', '2026-12-10T08:00:00.000Z')).toEqual({
      date: '2026-12-10', originalDate: '2026-12-10', title: 'Call the bank', priorityId: null, minVersion: null,
      status: 'planned', disruptionReason: null, category: 'work', createdAt: '2026-12-10T08:00:00.000Z',
    });
  });
});
