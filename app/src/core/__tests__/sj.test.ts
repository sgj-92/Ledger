import type { Action } from '../types';
import type { Conv, MatterRec } from '../commsCentre';
import {
  newSJ, sjActionsOf, sjArchived, sjBits, sjBuckets, sjComms, sjConvsOf, sjCountsLine, sjDetailsPatch, sjDoneRecent, sjLinkCandidates, sjOpenOf, uniqueActions,
} from '../sj';

const today = '2026-12-15';
const a = (id: string, x: Partial<Action>): Action => ({ id, title: 'T ' + id, date: today, status: 'planned', sj: true, ...x });

const acts: Action[] = [
  a('t2', { time: '14:00' }),
  a('t1', { time: '09:00', clientId: 'c1' }),
  a('t3', {}),                                                     // untimed: last
  a('o1', { date: '2026-12-10', status: 'not_done', clientId: 'c1' }),   // reviewed Not done still overdue
  a('w1', { date: '2026-12-20', execState: 'waiting', teamId: 'k1', clientId: 'c1' }),
  a('w2', { date: '2026-12-01', execState: 'blocked' }),
  a('l1', { date: '2026-12-18' }),
  a('d1', { status: 'completed', clientId: 'c1' }),
  a('r1', { category: 'roadblock' }),
  a('n1', { sj: false }),
  a('u1', { date: '' }),                                            // undated: counted, shown nowhere
  a('x1', { date: '2026-12-12', status: 'disrupted', execState: 'waiting' }),  // disrupted is not waiting
];

test('the tab’s buckets follow the web rules', () => {
  const b = sjBuckets(acts, today);
  expect(b.todays.map((c) => c.id)).toEqual(['t1', 't2', 't3']);
  expect(b.overdue.map((c) => c.id)).toEqual(['o1', 'x1']);
  expect(b.waiting.map((c) => c.id)).toEqual(['w2', 'w1']);
  expect(b.later.map((c) => c.id)).toEqual(['l1']);
  expect(b.doneToday).toBe(1);
  expect(b.all.map((c) => c.id)).toContain('u1');
  expect(b.all.map((c) => c.id)).not.toContain('r1');
});

test('uniqueActions keeps the first copy of each', () => {
  expect(uniqueActions([acts[0], acts[1]], [acts[1], acts[2]]).map((c) => c.id)).toEqual(['t2', 't1', 't3']);
});

const matters: MatterRec[] = [{ id: 'm2', title: 'Old', status: 'closed' }];
const convs: Conv[] = [
  { id: 'v1', title: 'A', attentionState: 'waiting_on_person', category: 'business', lastActivityAt: '2026-12-14T09:00:00Z' },
  { id: 'v2', title: 'B', category: 'personal', sjId: 'c1', lastActivityAt: '2026-12-10T09:00:00Z' },        // missing state = needs me
  { id: 'v3', title: 'C', attentionState: 'needs_me', category: 'business', lastActivityAt: '2026-12-12T09:00:00Z', sjId: 'c1' },
  { id: 'v4', title: 'D', attentionState: 'needs_me', category: 'business', matterId: 'm2', sjId: 'c1' },      // closed matter
  { id: 'v5', title: 'E', attentionState: 'closed', category: 'business', sjId: 'c1', lastActivityAt: '2026-12-13T09:00:00Z' },
  { id: 'v6', title: 'F', attentionState: 'needs_me', category: 'personal', lastActivityAt: '2026-12-15T09:00:00Z' },
];

test('a record’s counts line', () => {
  expect(sjCountsLine({ id: 'c1' }, acts, convs, matters)).toBe('2 open actions · 1 waiting · 2 need a reply');
  expect(sjCountsLine({ id: 'k1' }, acts, convs, matters)).toBe('1 waiting');
  expect(sjCountsLine({ id: 'zz' }, acts, convs, matters)).toBe('Nothing open');
  expect(sjCountsLine({ id: 'c1' }, [], [convs[2]], matters)).toBe('1 needs a reply');
});

test('the Comms card: business or linked, active, needs-me first then newest', () => {
  const c = sjComms(convs, matters);
  expect(c.list.map((v) => v.id)).toEqual(['v3', 'v2', 'v1']);
  expect(c.needs).toBe(2);
});

test('a record’s page: open actions, conversations, link candidates, done lately', () => {
  expect(sjOpenOf({ id: 'c1' }, acts).map((c) => c.id)).toEqual(['o1', 't1', 'w1']);
  expect(sjActionsOf({ id: 'c1' }, acts).length).toBe(4);
  expect(sjConvsOf({ id: 'c1' }, convs).map((v) => v.id)).toEqual(['v5', 'v3', 'v2', 'v4']);   // closed ones included
  expect(sjLinkCandidates({ id: 'c1' }, convs, matters).map((v) => v.id)).toEqual(['v1', 'v6']);
  expect(sjDoneRecent({ id: 'c1' }, [...acts, a('old', { status: 'completed', clientId: 'c1', date: '2026-11-01' })], today)).toBe(1);
});

test('row bits, new records and edits', () => {
  const recs = [{ id: 'c1', kind: 'client', name: 'Acme Ltd' }, { id: 'k1', kind: 'team', name: 'Kaz' }];
  expect(sjBits(acts[4], recs)).toBe('Acme Ltd · with Kaz');
  expect(sjBits(acts[1], recs)).toBe('Acme Ltd');
  expect(sjBits(a('q', { sj: false, clientId: 'c1' }), recs)).toBe('');
  expect(newSJ('team', '  Kaz ', '  ', 'now')).toEqual({ kind: 'team', name: 'Kaz', detail: null, notes: '', status: 'active', createdAt: 'now', updatedAt: 'now' });
  expect(sjDetailsPatch('x'.repeat(90), 'Finance', 'now')).toEqual({ name: 'x'.repeat(80), detail: 'Finance', updatedAt: 'now' });
  expect(sjArchived([{ id: '1', kind: 'client', status: 'archived' }, { id: '2', kind: 'client' }, { id: '3', kind: 'team', status: 'archived' }], 'client').map((r) => r.id)).toEqual(['1']);
});
