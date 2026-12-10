import { Action } from '../types';
import {
  clearedFocusDoc, defaultBlockTime, extendTimer, fmtClock, focusBlockChoices, focusBlockOf, focusBlockPhase,
  focusBlockStartDoc, focusDoc, focusForAction, focusIsAction, focusLeftMs, withTimer,
} from '../focus';

const ACT: Action = { id: 'a1', title: 'Write the proposal', date: '2026-12-10', status: 'planned' };
const at = (h: number, m: number) => new Date(2026, 11, 10, h, m, 0);

// the keys the Firestore rules allow on ledger_meta/currentFocus (focusShape)
const FOCUS_KEYS = ['ownerUid', 'type', 'sourceId', 'childId', 'title', 'date', 'setAt', 'updatedAt', 'clearedAt',
  'sourceDeviceId', 'status', 'timerMin', 'endsAt'];

describe('current focus', () => {
  test('an active focus has the rules shape', () => {
    const d = focusDoc(focusForAction(ACT), 'u1', 'dev1', '2026-12-10', '2026-12-10T09:00:00.000Z');
    expect(Object.keys(d).every((k) => FOCUS_KEYS.includes(k))).toBe(true);
    expect(d).toMatchObject({ ownerUid: 'u1', type: 'action', sourceId: 'a1', status: 'active', title: 'Write the proposal' });
    expect(focusIsAction(d, 'a1')).toBe(true);
  });
  test('cleared', () => {
    const d = clearedFocusDoc('u1', 'dev1', 'now');
    expect(d.status).toBe('cleared');
    expect(Object.keys(d).every((k) => FOCUS_KEYS.includes(k))).toBe(true);
    expect(focusIsAction(d, 'a1')).toBe(false);
  });
  test('timer: set, extend, clear, count down', () => {
    const base = focusDoc(focusForAction(ACT), 'u1', 'dev1', '2026-12-10', 'x');
    const t0 = Date.UTC(2026, 11, 10, 9, 0, 0);
    const t = withTimer(base, 25, 'dev1', t0);
    expect(t.timerMin).toBe(25);
    expect(focusLeftMs(t, t0 + 60000)).toBe(24 * 60000);
    const e = extendTimer(t, 10, 'dev1', t0 + 60000);
    expect(e.timerMin).toBe(35);
    expect(focusLeftMs(e, t0)).toBe(35 * 60000);
    const c = withTimer(e, null, 'dev1', t0);
    expect(c.timerMin).toBeNull();
    expect(c.endsAt).toBeNull();
    expect(Number.isInteger(t.timerMin)).toBe(true);   // the rules want an int
  });
  test('clock', () => {
    expect(fmtClock(25 * 60000)).toBe('25:00');
    expect(fmtClock(61 * 60000 + 5000)).toBe('1:01:05');
    expect(fmtClock(1)).toBe('0:01');
  });
});

describe('focus block', () => {
  const plan = { date: '2026-12-10', focusBlock: { time: '10:00', durationMin: 90, actionId: 'a1', lockedAt: 'x' } };
  test('read from the plan, with defaults', () => {
    expect(focusBlockOf(plan)).toEqual({ time: '10:00', durationMin: 90, actionId: 'a1', lockedAt: 'x' });
    expect(focusBlockOf({ date: 'd', focusBlock: { time: 'bad' } })).toBeNull();
    expect(focusBlockOf({ date: 'd', focusBlock: { time: '07:30' } })?.durationMin).toBe(60);
  });
  test('phases', () => {
    const fb = focusBlockOf(plan)!;
    expect(focusBlockPhase(fb, '2026-12-10', '2026-12-10', at(9, 59))).toBe('before');
    expect(focusBlockPhase(fb, '2026-12-10', '2026-12-10', at(10, 0))).toBe('now');
    expect(focusBlockPhase(fb, '2026-12-10', '2026-12-10', at(11, 30))).toBe('after');
    expect(focusBlockPhase(fb, '2026-12-11', '2026-12-10', at(12, 0))).toBe('before');
  });
  test('start during the block: the time it has left', () => {
    const fb = focusBlockOf(plan)!;
    const d = focusBlockStartDoc(fb, ACT, 'u1', 'dev', '2026-12-10', at(11, 0))!;
    expect(d.timerMin).toBe(30);
    expect(d.sourceId).toBe('a1');
    expect(focusBlockStartDoc(fb, ACT, 'u1', 'dev', '2026-12-10', at(11, 28))!.timerMin).toBe(5);   // at least 5
    expect(focusBlockStartDoc(fb, ACT, 'u1', 'dev', '2026-12-10', at(8, 0))!.timerMin).toBe(90);
    expect(focusBlockStartDoc(fb, { ...ACT, status: 'completed' }, 'u1', 'dev', '2026-12-10', at(11, 0))).toBeNull();
    expect(focusBlockStartDoc(fb, null, 'u1', 'dev', '2026-12-10', at(11, 0))).toBeNull();
  });
  test('choices: open, not roadblocks or Prime steps, key tasks first', () => {
    const list: Action[] = [
      { ...ACT, id: 'x' }, { ...ACT, id: 'k', isKeyTask: true }, { ...ACT, id: 'r', category: 'roadblock' },
      { ...ACT, id: 'p', sourceType: 'prime' }, { ...ACT, id: 'd', status: 'completed' },
    ];
    expect(focusBlockChoices(list).map((c) => c.id)).toEqual(['k', 'x']);
  });
  test('default start', () => {
    expect(defaultBlockTime('2026-12-10', '2026-12-10', at(9, 10))).toBe('09:30');
    expect(defaultBlockTime('2026-12-10', '2026-12-10', at(9, 20))).toBe('10:00');
    expect(defaultBlockTime('2026-12-10', '2026-12-10', at(21, 0))).toBe('09:30');
    expect(defaultBlockTime('2026-12-11', '2026-12-10', at(9, 10))).toBe('09:30');
  });
});
