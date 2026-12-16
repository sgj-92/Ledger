import {
  activeSprint, addItems, endWrite, moveItem, newSprint, removeWrite, renameWrite, restoreItem, sprintLeftMin, sprintLines, sprintNext,
  sprintsDoneOn, sprintTimeUp, startWrite, toggleWrite, Sprint, Who,
} from '../sprint';
import { FocusDoc } from '../types';

const w: Who = { uid: 'u1', device: 'd1', today: '2026-12-16', nowIso: '2026-12-16T10:00:00.000Z' };
let k = 0;
const id = () => 'i' + (++k);
const mk = (lines = ['Put washing on', 'Shower', 'Tidy desk'], dur: number | null = 20) => { k = 0; return newSprint('s1', lines, dur, w, id); };
const focusOn = (s: Sprint, itemId: string): FocusDoc => ({ ownerUid: 'u1', status: 'active', type: 'sprint_item', sourceId: s.id, childId: itemId, title: 'x', updatedAt: '', sourceDeviceId: 'd1' });

describe('sprints', () => {
  test('lines lose list marks, keep 30 of 200 characters', () => {
    expect(sprintLines('- Shower\n2) Eat lunch\n\n  • Tidy  \n✓ done')).toEqual(['Shower', 'Eat lunch', 'Tidy', 'done']);
    expect(sprintLines(Array(40).fill('a').join('\n'))).toHaveLength(30);
    expect(sprintLines('x'.repeat(300))[0]).toHaveLength(200);
  });

  test('a new sprint is today’s, active, with its first thing next', () => {
    const s = mk();
    expect(s).toMatchObject({ date: '2026-12-16', state: 'active', title: 'Reset sprint', durationMinutes: 20, currentItemId: 'i1', ownerUid: 'u1' });
    expect(startWrite(s, true, w).focus).toMatchObject({ type: 'sprint_item', sourceId: 's1', childId: 'i1', title: 'Put washing on', status: 'active' });
    expect(startWrite(s, false, w).focus).toBeNull();
    expect(newSprint('s2', ['a'], null, w, id).durationMinutes).toBeNull();
  });

  test('ticking the focused thing moves the focus on in the same write; the last clears it', () => {
    let s = mk(['a', 'b']);
    const r = toggleWrite(s, 'i1', focusOn(s, 'i1'), w)!;
    expect(r.sprint.items[0]).toMatchObject({ completed: true, completedAt: w.nowIso });
    expect(r.sprint.currentItemId).toBe('i2');
    expect(r.focus).toMatchObject({ childId: 'i2', title: 'b' });
    s = r.sprint;
    expect(toggleWrite(s, 'i2', focusOn(s, 'i2'), w)!.focus).toMatchObject({ status: 'cleared' });
    // a thing that isn't the focus leaves the focus alone; undoing never moves it
    expect(toggleWrite(mk(), 'i2', focusOn(mk(), 'i1'), w)!.focus).toBeNull();
    expect(toggleWrite(s, 'i1', focusOn(s, 'i1'), w)!.focus).toBeNull();
  });

  test('rename keeps its place and renames the focus; remove moves the focus on, and Undo puts it back', () => {
    const s = mk();
    const rn = renameWrite(s, 'i2', '  Long   shower ', focusOn(s, 'i2'), w)!;
    expect(rn.sprint.items[1].text).toBe('Long shower');
    expect(rn.focus).toMatchObject({ title: 'Long shower', childId: 'i2' });
    expect(renameWrite(s, 'i2', 'Shower', null, w)).toBeNull();
    const rm = removeWrite(s, 'i1', focusOn(s, 'i1'), w)!;
    expect(rm.sprint.items.map((x) => x.id)).toEqual(['i2', 'i3']);
    expect(rm.focus).toMatchObject({ childId: 'i2' });
    expect(restoreItem(rm.sprint, rm.gone, rm.at, w.nowIso)!.items.map((x) => x.id)).toEqual(['i1', 'i2', 'i3']);
    expect(restoreItem(s, rm.gone, rm.at, w.nowIso)).toBeNull();
  });

  test('moving and adding keep Next right', () => {
    const s = mk();
    const m = moveItem(s, 'i3', -1, w.nowIso)!;
    expect(m.items.map((x) => x.id)).toEqual(['i1', 'i3', 'i2']);
    expect(moveItem(s, 'i1', -1, w.nowIso)).toBeNull();
    const done = { ...s, items: s.items.map((x) => ({ ...x, completed: true })), currentItemId: null };
    const a = addItems(done, ['Eat lunch'], w.nowIso, () => 'n1')!;
    expect(a.currentItemId).toBe('n1');
    expect(sprintNext(a)!.text).toBe('Eat lunch');
  });

  test('time left and time up', () => {
    const s = { ...mk(), startedAt: '2026-12-16T10:00:00.000Z' };
    expect(sprintLeftMin(s, Date.parse('2026-12-16T10:05:30.000Z'))).toBe(15);
    expect(sprintTimeUp(s, Date.parse('2026-12-16T10:21:00.000Z'))).toBe(true);
    expect(sprintLeftMin({ ...s, durationMinutes: null })).toBeNull();
  });

  test('wrap up: kept, made an Action or dropped; finished only when all were done', () => {
    let s = mk();
    s = toggleWrite(s, 'i1', null, w)!.sprint;
    const r = endWrite(s, { i2: 'action', i3: 'keep' }, [], focusOn(s, 'i2'), w, (it) => 'act-' + it.id);
    expect(r.write.sprint).toMatchObject({ state: 'stopped', endedAt: w.nowIso, currentItemId: null });
    expect(r.write.sprint.items.find((x) => x.id === 'i2')).toMatchObject({ outcome: 'action', actionId: 'act-i2' });
    expect(r.kept).toEqual([{ id: 'i3', text: 'Tidy desk', keptAt: w.nowIso }]);
    expect(r.write.focus).toMatchObject({ status: 'cleared' });
    expect(r.message).toBe('Reset sprint · 1 cleared · 1 made an Action · 1 kept for later');
    const drop = endWrite(s, { i2: 'drop', i3: 'drop' }, [], null, w, () => '');
    expect(drop.write.sprint.items.map((x) => x.id)).toEqual(['i1']);
    expect(drop.kept).toBeNull();
    expect(drop.write.focus).toBeNull();
    const all = endWrite({ ...s, items: s.items.map((x) => ({ ...x, completed: true })) }, {}, [], null, w, () => '');
    expect(all.write.sprint.state).toBe('finished');
    expect(all.message).toBe('Reset sprint · 3 cleared');
  });

  test('the running sprint is the latest active one; the day’s finished ones in order', () => {
    const a = { ...mk(), id: 'a', startedAt: '2026-12-16T09:00:00Z' };
    const b = { ...mk(), id: 'b', startedAt: '2026-12-16T11:00:00Z' };
    const c = { ...mk(), id: 'c', state: 'finished' as const, startedAt: '2026-12-16T08:00:00Z' };
    expect(activeSprint([a, b, c])!.id).toBe('b');
    expect(sprintsDoneOn([a, b, c], '2026-12-16').map((x) => x.id)).toEqual(['c']);
  });
});
