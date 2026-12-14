import { Action, Plan } from '../types';
import { buildFlow, calEvents, dayFlowItems, plannedTrainingTypes } from '../flow';
import { backlogList, changeAction, moveToDate } from '../actions';

const D = '2026-12-14';
const A = (id: string, extra: Partial<Action> = {}): Action => ({ id, title: 'T' + id, date: D, status: 'planned', createdAt: '2026-12-01T0' + id, ...extra });
const at = (h: number, m: number) => new Date(2026, 11, 14, h, m);
const shape = (rows: { kind: string; key: string }[]) => rows.map((r) => (r.kind === 'gap' ? 'gap' : r.key)).join(' ');

describe('the day in Flow order', () => {
  test('stored flow first, then the rest; timed ones by time', () => {
    const plan: Plan = { date: D, dayFlow: [{ kind: 'training', type: 'resistance' }, { kind: 'action', id: '2' }], trainingTypes: ['resistance'],
      trainingDetails: { resistance: {} } };
    const items = dayFlowItems([A('1'), A('2'), A('3', { category: 'roadblock' })], plan, D);
    expect(items.map((i) => (i.kind === 'action' ? 'a' + i.c.id : 't' + i.type)).join(' ')).toBe('tresistance a2 a1');
  });
  test('a rest day plans no training; unknown types are ignored', () => {
    expect(plannedTrainingTypes({ date: D, restDay: true, trainingTypes: ['padel'] })).toEqual([]);
    expect(plannedTrainingTypes({ date: D, trainingTypes: ['padel', 'weight'] })).toEqual(['padel']);
  });
});

describe('events', () => {
  test('only what the app can trust, in order', () => {
    const ev = calEvents([
      { id: '1', title: 'Lunch', start: '12:30', end: '13:00', link: 'javascript:x', color: 'red' },
      { id: '2', title: 'Party', allDay: true },
      { id: '3', title: 'Run', start: '07:00', end: '24:00', link: 'https://x.example/e', color: '#5ea3cf' },
      { id: '4' }, null,
    ]);
    expect(ev.map((e) => e.id)).toEqual(['2', '3', '1']);
    expect(ev[2].link).toBeNull();
    expect(ev[2].color).toBeNull();
    expect(ev[1].link).toBe('https://x.example/e');
    expect(ev[1].end).toBe('24:00');
  });
});

describe('the timeline', () => {
  const acts = [A('1', { time: '10:00', durationMin: 60 }), A('2', { time: '17:00', durationMin: 60 }), A('3')];
  const ev = calEvents([{ id: 'd', title: 'Dentist', start: '08:00', end: '08:30' }, { id: 'c', title: 'Call', start: '12:30', end: '13:15' },
    { id: 'p', title: 'Sports day', allDay: true }]);
  test('events among Ledger\'s things, free time between, now in its place', () => {
    const f = buildFlow(acts, { date: D }, ev, D, D, at(14, 0));
    expect(shape(f.rows)).toBe('e:d gap a:1 gap e:c now gap a:2 a:3');
    expect(f.allDay.map((e) => e.title)).toEqual(['Sports day']);
    expect(f.total).toBe(3);
  });
  test('the gaps say how long', () => {
    const f = buildFlow(acts, { date: D }, ev, D, D, at(14, 0));
    expect(f.rows.filter((r) => r.kind === 'gap').map((r) => (r as { minutes: number }).minutes)).toEqual([90, 90, 225]);
  });
  test('before anything, now comes first', () => {
    const f = buildFlow(acts, { date: D }, ev, D, D, at(7, 0));
    expect(f.rows[0].kind).toBe('now');
  });
  test('only events have times: now sits among them', () => {
    const f = buildFlow([A('3')], { date: D }, ev, D, D, at(9, 0));
    expect(shape(f.rows)).toBe('a:3 e:d now gap e:c');
  });
  test('not today: no now line', () => {
    expect(buildFlow(acts, { date: '2026-12-15' }, ev, '2026-12-15', D, at(14, 0)).rows.some((r) => r.kind === 'now')).toBe(false);
  });
  test('the focus block sits before the first timed thing at or after it, until it\'s over', () => {
    const plan: Plan = { date: D, focusBlock: { time: '09:00', durationMin: 90, actionId: '1' } };
    expect(shape(buildFlow(acts, plan, [], D, D, at(8, 0)).rows).split(' ').slice(0, 3)).toEqual(['fb', 'now', 'a:1']);
    expect(buildFlow(acts, plan, [], D, D, at(11, 0)).rows.some((r) => r.kind === 'block')).toBe(false);
  });
  test('the block goes before an event at or after its start, on the right side of now, and is time taken', () => {
    const plan: Plan = { date: D, focusBlock: { time: '09:30', durationMin: 90, actionId: null, lockedAt: null } };
    const ev = calEvents([{ id: 'a', title: 'School', start: '08:15', end: '08:45' }, { id: 'b', title: 'Board', start: '10:00', end: '11:00' }]);
    const late = buildFlow([], plan, ev, D, D, at(9, 45)).rows;
    expect(shape(late)).toBe('e:a gap fb now e:b');
    expect(late.filter((r) => r.kind === 'gap').map((r) => (r as { minutes: number }).minutes)).toEqual([45]);
    expect(shape(buildFlow([], plan, ev, D, D, at(9, 0)).rows)).toBe('e:a now gap fb e:b');
    const acts2 = [A('9', { time: '11:30' })];
    const r = buildFlow(acts2, plan, ev, D, D, at(7, 0)).rows;
    expect(r.filter((x) => x.kind === 'gap').map((x) => (x as { minutes: number }).minutes)).toEqual([45, 30]);
  });
  test('training: its name, a class by name, done', () => {
    const plan: Plan = { date: D, trainingTypes: ['resistance', 'yoga'], trainingDetails: { resistance: { activityTime: '18:00', durationMin: 60, className: 'Body Pump' }, yoga: { completed: true } } };
    const f = buildFlow([], plan, [], D, D, at(9, 0));
    const t = f.rows.filter((r) => r.kind === 'training') as { title: string; done: boolean; time: string | null }[];
    expect(t.map((x) => x.title + (x.done ? '✓' : '') + (x.time || ''))).toEqual(['Class · Body Pump18:00', 'Mobility✓']);
    expect(f.done).toBe(1);
  });
});

describe('the Backlog', () => {
  test('unfinished, in the past, not roadblocks, oldest first', () => {
    const list = backlogList([A('1', { date: '2026-12-10', createdAt: undefined }), A('2', { date: '2026-12-08', originalDate: '2026-12-01' }), A('3', { date: '2026-12-10', status: 'completed' }),
      A('4', { date: '2026-12-09', category: 'roadblock' }), A('5', { date: D })], D);
    expect(list.map((c) => c.id)).toEqual(['2', '1']);
  });
  test('moved to today: one record, planned again if it was not done, counted as a move', () => {
    const c = A('1', { date: '2026-12-10', status: 'not_done', disruptionReason: 'ill', isKeyTask: true, createdAt: undefined });
    const ch = changeAction(c, moveToDate(c, D, D, 'now'));
    expect(ch.patch).toMatchObject({ date: D, status: 'planned', disruptionReason: null, movedFromBacklogAt: 'now', moveCount: 1, isKeyTask: false, originalDate: '2026-12-10' });
    expect(ch.events.map((e) => e.type)).toEqual(['status', 'moved']);
  });
});

describe('Backlog labels', () => {
  const { actionStateLabel, actionAgeLabel } = require('../actions');
  test('the state travels with it', () => {
    expect(actionStateLabel(A('1', { execState: 'waiting', statusContext: 'Sam' }))).toBe('Waiting on Sam');
    expect(actionStateLabel(A('1', { status: 'disrupted', disruptionReason: 'ill' }))).toBe('Disrupted · ill');
    expect(actionStateLabel(A('1', { status: 'partial' }))).toBe('Partially completed');
    expect(actionStateLabel(A('1'))).toBe('');
  });
  test('age from createdAt, never invented', () => {
    expect(actionAgeLabel(A('1', { createdAt: new Date(2026, 11, 13, 9).toISOString() }), D, at(10, 0))).toBe('1 day old');
    expect(actionAgeLabel(A('1', { createdAt: new Date(2026, 11, 4, 9).toISOString() }), D, at(10, 0))).toBe('10 days old');
    expect(actionAgeLabel(A('1', { createdAt: undefined }), D, at(10, 0))).toBe('');
    expect(actionAgeLabel(A('1', { createdAt: new Date(2026, 11, 4).toISOString(), status: 'completed' }), D, at(10, 0))).toBe('');
  });
});
