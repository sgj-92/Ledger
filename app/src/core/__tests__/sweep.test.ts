import { Action } from '../types';
import {
  addEntries, openByDate, reconcileReplies, replyActionTitle, sweepCounts, sweepGroups, sweepList, sweepParse, sweepPatch, tickItem, markReplied, Plans,
} from '../sweep';

const T = '2026-12-14', NOW = '2026-12-14T09:00:00.000Z';
const chans = ['WhatsApp Personal', 'Email', 'LinkedIn'];
const item = (id: string, x: Record<string, unknown> = {}) => ({ id, name: 'N' + id, channel: 'Email', done: false, doneAt: null, at: '2026-12-10T08:00:00.000Z', ...x });

describe('the sweep list', () => {
  test('open names carry forward 14 days; a name replied today stays; older replied ones go', () => {
    const plans: Plans = {
      '2026-11-29': { date: '2026-11-29', sweep: { items: [item('old')] } },          // 15 days back: gone
      '2026-12-01': { date: '2026-12-01', sweep: { items: [item('a'), item('b', { done: true, doneAt: '2026-12-02T10:00:00' })] } },
      '2026-12-13': { date: '2026-12-13', sweep: { items: [item('c', { done: true, doneAt: '2026-12-14T08:00:00' })] } },
      [T]: { date: T, sweep: { items: [item('d')] } },
    };
    const list = sweepList(plans, T);
    expect(list.map((x) => x.item.id)).toEqual(['a', 'c', 'd']);
    expect(list.map((x) => x.carried)).toEqual([true, true, false]);
    expect(sweepCounts(plans, T).open.map((x) => x.item.id)).toEqual(['a', 'd']);
  });

  test('parsing names and channels', () => {
    expect(sweepParse('James — email\nTom (LinkedIn)\n- Mo whatsapp personal\nSmith, John', null, chans)).toEqual([
      { name: 'James', channel: 'Email' }, { name: 'Tom', channel: 'LinkedIn' }, { name: 'Mo', channel: 'WhatsApp Personal' },
      { name: 'Smith', channel: 'John' },
    ]);
    // with a channel chosen, "Smith, John" stays a name
    expect(sweepParse('Smith, John', 'Email', chans)).toEqual([{ name: 'Smith, John', channel: 'Email' }]);
  });

  test('patches build on the day as it is', () => {
    const sw = { items: [item('a')], checked: ['Email'], sweptAt: 'x' };
    const n1 = sweepPatch(sw, addEntries([{ name: 'Sara', channel: null }], NOW, () => 'new'), NOW);
    expect(n1.items!.map((x) => x.id)).toEqual(['a', 'new']);
    expect(n1.sweptAt).toBe('x');
    const n2 = sweepPatch(n1, tickItem('a', NOW), NOW);
    expect(n2.items![0]).toMatchObject({ done: true, doneAt: NOW });
    expect(sw.items[0].done).toBe(false);   // the original is untouched
    const n3 = sweepPatch(n1, markReplied(['a', 'new'], NOW), NOW);
    expect(n3.items!.every((x) => x.done)).toBe(true);
  });

  test('groups follow his channel order; starred first, done last', () => {
    const rows = [
      { date: T, carried: false, item: item('1', { channel: null }) },
      { date: T, carried: false, item: item('2', { channel: 'LinkedIn', done: true, doneAt: NOW }) },
      { date: T, carried: false, item: item('3', { channel: 'LinkedIn' }) },
      { date: T, carried: false, item: item('4', { channel: 'LinkedIn', starred: true }) },
      { date: T, carried: false, item: item('5', { channel: 'Email' }) },
    ];
    const g = sweepGroups(rows, chans);
    expect(g.map((x) => x.channel)).toEqual(['Email', 'LinkedIn', '']);
    expect(g[1].rows.map((x) => x.item.id)).toEqual(['4', '3', '2']);
    expect(g[1].open).toBe(2);
    expect(openByDate(rows)).toEqual({ [T]: ['1', '3', '4', '5'] });
    expect(replyActionTitle(item('9', { name: 'Ana', channel: 'Text' }))).toBe('Reply to Ana (Text)');
  });
});

describe('the Replies Action', () => {
  const A = (x: Partial<Action>): Action => ({ id: 'sweep-' + T, title: 'Replies', date: T, status: 'planned', sourceType: 'sweep', ...x });
  const withOpen: Plans = { [T]: { date: T, sweep: { items: [item('a', { at: '2026-12-14T10:00:00.000Z' })] } } };
  const allDone: Plans = { [T]: { date: T, sweep: { items: [item('a', { done: true, doneAt: NOW })] } } };

  test('made when a name is noted, or the open one from an earlier day moves on', () => {
    expect(reconcileReplies(T, {}, [], NOW)).toEqual({ kind: 'none' });
    const j = reconcileReplies(T, withOpen, [], NOW);
    expect(j).toMatchObject({ kind: 'save', id: 'sweep-' + T, isNew: true, record: { title: 'Replies', sourceType: 'sweep', category: 'communicate' } });
    const moved = reconcileReplies(T, withOpen, [A({ id: 'sweep-2026-12-12', date: '2026-12-12' })], NOW);
    expect(moved).toMatchObject({ kind: 'save', id: 'sweep-2026-12-12', isNew: false, record: { date: T, status: 'planned' } });
  });
  test('done once everyone is replied to; deleted when the list empties', () => {
    expect(reconcileReplies(T, allDone, [A({})], NOW)).toMatchObject({ kind: 'save', record: { status: 'completed', sweepDoneAt: NOW } });
    expect(reconcileReplies(T, {}, [A({})], NOW)).toEqual({ kind: 'delete', id: 'sweep-' + T });
  });
  test('ticked off another way, it marks the rest replied; a later name opens it again', () => {
    expect(reconcileReplies(T, withOpen, [A({ status: 'completed' })], NOW)).toEqual({ kind: 'markAll', actionId: 'sweep-' + T, setDoneAt: true });
    expect(reconcileReplies(T, withOpen, [A({ status: 'completed', sweepDoneAt: '2026-12-14T09:30:00.000Z' })], NOW))
      .toMatchObject({ kind: 'save', record: { status: 'planned', sweepDoneAt: null } });
    expect(reconcileReplies(T, withOpen, [A({ status: 'completed', sweepDoneAt: '2026-12-14T11:00:00.000Z' })], NOW))
      .toEqual({ kind: 'markAll', actionId: 'sweep-' + T, setDoneAt: false });
  });
});
