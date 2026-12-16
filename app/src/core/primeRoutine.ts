// The routine editor, ported from index.html (openRoutineEditor, openRoutineItemEditor,
// routineLinkName, saveRoutine, getRoutine's Wind-down folding). Reorder, switch on and off,
// rename, add and delete. A built-in step keeps its `key` whatever its label says: the key is
// the link to the record, the label only what shows. Saved as presets.routines[section],
// built on the routines as they stand (ledger_meta/presets).

import { Presets, RoutineItem } from './types';
import { routineAll } from './prime';

export type RoutineSection = 'plan' | 'move' | 'windDown';

export const ROUTINE_SECTION_LABEL: Record<RoutineSection, string> = { plan: 'Plan', move: 'Move', windDown: 'Evening Wind-down' };

export const WIND_DOWN_DEFAULTS: RoutineItem[] = [
  { id: 'wd-food', key: 'foodLog', label: 'Finish food log', enabled: true },
  { id: 'wd-quality', key: 'dayQuality', label: 'Review food & day status', enabled: true },
  { id: 'wd-gluten', key: 'gluten', label: 'Review suspected gluten exposure', enabled: true },
  { id: 'wd-partner', key: null, label: 'Accountability partner check-in', enabled: true },
  { id: 'wd-tomorrow', key: 'reviewTomorrow', label: 'Review tomorrow', enabled: true },
  { id: 'wd-habit', key: null, label: 'Update habit app', enabled: false, custom: true },
];

// Wind-down's food, day status and gluten steps live in its review screen, and "Review
// tomorrow" is its own check: the editor keeps the rest (WD_FOLDED).
const WD_FOLDED = ['foodLog', 'dayQuality', 'gluten', 'reviewTomorrow'];

// The keys Ledger holds a real record for; everything else is a plain checklist item.
export const ROUTINE_RECORD_KEYS = ['meals', 'keys', 'plan', 'intention', 'sweep', 'focusBlock', 'weighIn', 'bodyPhoto',
  'foodLog', 'dayQuality', 'gluten', 'reviewTomorrow'];
export const isLinked = (key: string | null | undefined): boolean => !!key && ROUTINE_RECORD_KEYS.includes(key);

export function routineLinkName(key: string | null | undefined): string {
  switch (key) {
    case 'meals': return 'planned meals';
    case 'keys': return 'key tasks';
    case 'plan': return "the day's plan";
    case 'intention': return 'the intention field';
    case 'sweep': return 'the comms sweep';
    case 'weighIn': return 'the weight log';
    case 'bodyPhoto': return 'the daily photo';
    case 'foodLog': return 'nutrition (closed)';
    case 'dayQuality': return 'the nutrition day rating';
    case 'gluten': return 'the exposure check';
    case 'reviewTomorrow': return "tomorrow's plan";
    default: return 'a Ledger record';
  }
}

// the items the editor shows, in their stored order (getRoutine)
export function editableRoutine(section: RoutineSection, presets: Presets | null): RoutineItem[] {
  if (section !== 'windDown') return routineAll(section, presets);
  const stored = presets?.routines?.windDown as RoutineItem[] | undefined;
  let out: RoutineItem[];
  if (!stored || !stored.length) out = WIND_DOWN_DEFAULTS.map((it) => ({ ...it }));
  else {
    out = stored.map((it) => ({ ...it }));
    WIND_DOWN_DEFAULTS.forEach((d) => { if (!out.some((it) => it.id === d.id)) out.push({ ...d }); });
  }
  return out.filter((it) => !WD_FOLDED.includes(String(it.key)));
}

export const routineSub = (section: RoutineSection): string => (section === 'windDown'
  ? "Review today and Plan tomorrow always come first; these follow. Switch off what you don't use."
  : "Switch off what you don't use. Renaming a linked step keeps its link.");

export const itemSub = (it: RoutineItem): string => (isLinked(it.key) ? 'Linked to ' + routineLinkName(it.key) : 'Checklist item');

export function itemEditorSub(it: RoutineItem | null): string {
  if (it && isLinked(it.key)) return 'Renaming this keeps it linked to ' + routineLinkName(it.key) + '.';
  if (!it) return 'A plain checklist item — nothing in Ledger will answer for it.';
  return it.custom ? 'A plain checklist item.' : 'A built-in step. Switch it off in the routine rather than deleting it.';
}

// ---- edits: each returns a new list ----
export const toggled = (items: RoutineItem[], id: string): RoutineItem[] =>
  items.map((it) => (it.id === id ? { ...it, enabled: it.enabled === false } : it));

export function relabelled(items: RoutineItem[], id: string, label: string): RoutineItem[] {
  const text = label.trim();
  if (!text) return items;
  return items.map((it) => (it.id === id ? { ...it, label: text } : it));     // the key is untouched
}

export function added(items: RoutineItem[], label: string, id: string): RoutineItem[] {
  const text = label.trim();
  if (!text) return items;
  return [...items, { id, key: null, label: text, enabled: true, custom: true }];
}

// only a custom item can be deleted; a built-in step is switched off instead
export const removed = (items: RoutineItem[], id: string): RoutineItem[] =>
  items.filter((it) => !(it.id === id && it.custom));

export function moved(items: RoutineItem[], id: string, by: -1 | 1): RoutineItem[] {
  const i = items.findIndex((it) => it.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= items.length) return items;
  const out = items.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export const newRoutineId = (rand: () => number = Math.random): string =>
  'rt-' + Date.now().toString(36) + rand().toString(36).slice(2, 8);

// presets.routines with this section replaced, every other section (and windDownHour) kept
export function routinesWith(presets: Presets | null, section: RoutineSection, items: RoutineItem[]): NonNullable<Presets['routines']> {
  return { ...((presets && presets.routines) || {}), [section]: items };
}
