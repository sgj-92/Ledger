import {
  added, editableRoutine, itemEditorSub, itemSub, moved, newRoutineId, relabelled, removed, routinesWith, toggled,
} from '../primeRoutine';
import { Presets, RoutineItem } from '../types';

describe('the routine editor', () => {
  test('Plan and Move start from the defaults; Wind-down folds its review steps', () => {
    expect(editableRoutine('move', null).map((x) => x.key)).toEqual(['weighIn', 'bodyPhoto', 'supplements', 'water', 'stretch']);
    expect(editableRoutine('windDown', null).map((x) => x.id)).toEqual(['wd-partner', 'wd-habit']);
    const stored: Presets = { routines: { windDown: [{ id: 'wd-habit', key: null, label: 'Habits', enabled: true, custom: true }] } };
    // stored order wins, a default it hasn't seen joins the end, folded ones stay out
    expect(editableRoutine('windDown', stored).map((x) => x.label)).toEqual(['Habits', 'Accountability partner check-in']);
  });

  test('toggle, rename (keeping the key), add, delete only custom, move', () => {
    const items = editableRoutine('move', null);
    const off = toggled(items, 'move-water');
    expect(off.find((x) => x.id === 'move-water')!.enabled).toBe(false);
    expect(toggled(off, 'move-water').find((x) => x.id === 'move-water')!.enabled).toBe(true);
    const ren = relabelled(items, 'move-weigh', '  Scales  ');
    expect(ren[0]).toMatchObject({ id: 'move-weigh', key: 'weighIn', label: 'Scales' });
    expect(relabelled(items, 'move-weigh', '   ')).toBe(items);
    const plus = added(items, ' Read ', 'rt-1');
    expect(plus[plus.length - 1]).toEqual({ id: 'rt-1', key: null, label: 'Read', enabled: true, custom: true });
    expect(removed(plus, 'rt-1')).toHaveLength(items.length);
    expect(removed(plus, 'move-weigh')).toHaveLength(plus.length);      // a built-in step stays
    expect(moved(items, 'move-photo', -1).map((x) => x.id).slice(0, 2)).toEqual(['move-photo', 'move-weigh']);
    expect(moved(items, 'move-weigh', -1)).toBe(items);
    expect(moved(items, 'move-stretch', 1)).toBe(items);
    expect(newRoutineId(() => 0.5)).toMatch(/^rt-/);
  });

  test('saving keeps the other sections and the wind-down hour', () => {
    const p: Presets = { routines: { plan: [{ id: 'x', key: null, label: 'X' }], windDownHour: 20 } };
    const next: RoutineItem[] = [{ id: 'y', key: null, label: 'Y', custom: true }];
    expect(routinesWith(p, 'move', next)).toEqual({ plan: [{ id: 'x', key: null, label: 'X' }], windDownHour: 20, move: next });
    expect(routinesWith(null, 'plan', next)).toEqual({ plan: next });
  });

  test('wording follows Ledger', () => {
    const items = editableRoutine('plan', null);
    expect(itemSub(items[0])).toBe('Linked to the intention field');
    expect(itemSub({ id: 'c', key: 'supplements', label: 'S' })).toBe('Checklist item');
    expect(itemEditorSub(null)).toBe('A plain checklist item — nothing in Ledger will answer for it.');
    expect(itemEditorSub({ id: 's', key: 'water', label: 'W' })).toBe('A built-in step. Switch it off in the routine rather than deleting it.');
    expect(itemEditorSub({ id: 'c', key: null, label: 'C', custom: true })).toBe('A plain checklist item.');
    expect(itemEditorSub(items[1])).toBe('Renaming this keeps it linked to key tasks.');
  });
});
