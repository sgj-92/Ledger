// Moving things on Today's Flow, ported from index.html (flowKey, mergeSubsetOrder, saveDayFlow,
// moveFlowItem, flowSelectable, moveFlowGroupAfter, flowSelNextActs, flowLeftAbove,
// moveRestAfter, and makeSortable's group drop). A timed thing sits at its time: the flow's time
// order keeps timed things in time order whatever the stored order, so by hand it moves only
// among the untimed things between it and the timed things either side (flowMoveRange).
// The flow is stored as references on the day's plan (plan.dayFlow); when Actions pass each
// other, the day's actionOrder follows, so Overview and Flow keep one order of Actions.
import { Action, Plan } from './types';
import { hhmm } from './dates';
import { actionTime, sortByOrderHint } from './actions';
import { FlowItem, TrainingDetail, dayFlowItems } from './flow';

export type FlowRef = { kind: 'action'; id: string } | { kind: 'training'; type: string } | { kind: 'sprint'; id: string };

export function flowKey(it: FlowItem): string { return it.kind === 'action' ? 'a:' + it.c.id : 't:' + it.type; }

function trainingDetail(plan: Plan | null, type: string): TrainingDetail {
  const d = plan && (plan.trainingDetails as Record<string, TrainingDetail> | undefined);
  return (d && d[type]) || {};
}
export function flowItemTime(it: FlowItem, plan: Plan | null): string | null {
  return it.kind === 'action' ? actionTime(it.c) : hhmm(trainingDetail(plan, it.type).activityTime);
}
export function flowItemDone(it: FlowItem, plan: Plan | null): boolean {
  return it.kind === 'action' ? it.c.status === 'completed' : !!trainingDetail(plan, it.type).completed;
}

// Reordering what is shown never moves what is not: the shown ids, in their new order, fill the
// slots they held in the full sequence.
export function mergeSubsetOrder(fullIds: string[], shownIds: string[]): string[] {
  const shown: Record<string, true> = {};
  shownIds.forEach((id) => { shown[id] = true; });
  let k = 0;
  return fullIds.map((id) => (shown[id] ? shownIds[k++] : id));
}

// Held by the capsule and dragged: an untimed thing, or a timed one that isn't done (Shaun,
// 2026-12-16: "Cardio should be able to be moved before my tasks as they don't have a time
// attached, but blocked from moving after another event"). A timed one keeps its time and moves
// only among the untimed things around it: see flowMoveRange.
export const flowDraggable = (it: FlowItem, plan: Plan | null): boolean => !flowItemTime(it, plan) || !flowItemDone(it, plan);

// Where a row can go, as the drop's index among the other shown rows (min..max, inclusive). An
// untimed one can go anywhere. A timed one stays strictly between the timed things before and
// after it in the day: it passes only untimed rows, and never a timed one, shown or folded
// away. Events are placed just before the first timed thing at or after their start (or at the
// end), so stopping at the timed neighbours also keeps it from passing an event.
// The same rule as index.html's flowClampTimed / flowCanStep.
export function flowMoveRange(allKeys: string[], shownKeys: string[], key: string, isTimed: (key: string) => boolean): { min: number; max: number } {
  const p = shownKeys.indexOf(key);
  const others = shownKeys.filter((k) => k !== key);
  if (p < 0) return { min: 0, max: 0 };
  if (!isTimed(key)) return { min: 0, max: others.length };
  const at = allKeys.indexOf(key);
  // nothing timed from that row to this one, that row included
  const passable = (k: string) => {
    const j = allKeys.indexOf(k);
    if (j < 0 || at < 0) return false;
    const lo = Math.min(j, at), hi = Math.max(j, at);
    for (let x = lo; x <= hi; x++) if (x !== at && isTimed(allKeys[x])) return false;
    return true;
  };
  let min = p, max = p;
  while (min > 0 && passable(others[min - 1])) min--;
  while (max < others.length && passable(others[max])) max++;
  return { min, max };
}
// Can it take one step that way (Move up / Move down, and VoiceOver's actions)?
export function flowCanStep(allKeys: string[], shownKeys: string[], key: string, dir: -1 | 1, isTimed: (key: string) => boolean): boolean {
  const p = shownKeys.indexOf(key);
  if (p < 0) return false;
  const r = flowMoveRange(allKeys, shownKeys, key, isTimed);
  return dir < 0 ? r.min < p : r.max > p;
}

// Select mode chooses what is placed by hand: an unfinished Action or training without a time
export function flowSelectable(it: FlowItem, plan: Plan | null): boolean {
  if (flowItemDone(it, plan)) return false;
  return !flowItemTime(it, plan);
}

// The plan patch that saves a flow (saveDayFlow). The web also places Reset sprints in the flow
// ({ kind: 'sprint', id }); this app doesn't show them there, so each stored sprint ref is kept,
// after the thing it followed (or at the start, if it led).
export function dayFlowPatch(actions: Action[], plan: Plan | null, dateStr: string, keys: string[]): { dayFlow: FlowRef[]; actionOrder?: string[] } {
  const refs: FlowRef[] = keys.map((k) => (k.charAt(0) === 'a' ? { kind: 'action', id: k.slice(2) } : { kind: 'training', type: k.slice(2) }));
  const stored = (plan && Array.isArray(plan.dayFlow) ? plan.dayFlow : []) as { kind?: string; id?: string; type?: string }[];
  let after: string | null = null;
  const sprints: { id: string; after: string | null }[] = [];
  stored.forEach((r) => {
    if (!r) return;
    if (r.kind === 'sprint' && r.id) sprints.push({ id: r.id, after });
    else if (r.kind === 'action' && r.id) after = 'a:' + r.id;
    else if (r.kind === 'training' && r.type) after = 't:' + r.type;
  });
  // put them back last-first, so sprints that followed one another keep their order
  sprints.slice().reverse().forEach((sp) => {
    const at = sp.after ? keys.indexOf(sp.after) + 1 : 0;
    refs.splice(sp.after && at === 0 ? refs.length : at, 0, { kind: 'sprint', id: sp.id });
  });
  const patch: { dayFlow: FlowRef[]; actionOrder?: string[] } = { dayFlow: refs };
  const acts = actions.filter((c) => c.date === dateStr && c.category !== 'roadblock');
  const current = sortByOrderHint(acts, plan ? plan.actionOrder : undefined).map((c) => c.id);
  const flowIds = refs.filter((r): r is { kind: 'action'; id: string } => r.kind === 'action').map((r) => r.id);
  if (flowIds.join('|') !== current.join('|')) patch.actionOrder = flowIds;
  return patch;
}

// The day's keys in Flow order
export const flowKeys = (actions: Action[], plan: Plan | null, dateStr: string): string[] => dayFlowItems(actions, plan, dateStr).map(flowKey);

// One step up or down (the non-drag way): null when it can't go further
export function moveFlowItem(keys: string[], key: string, dir: -1 | 1): string[] | null {
  const i = keys.indexOf(key), j = i + dir;
  if (i < 0 || j < 0 || j >= keys.length) return null;
  const out = keys.slice();
  out[i] = out[j]; out[j] = key;
  return out;
}

// A drop: the shown things in their new order. A chosen row carries the rest of the choice: they
// close up around it, in their own order.
export function dropOrder(allKeys: string[], shownAfter: string[], moved: string, group: string[]): string[] {
  let keys = shownAfter;
  if (group.length > 1 && group.includes(moved)) {
    const rest = keys.filter((k) => k === moved || !group.includes(k));
    const p = rest.indexOf(moved);
    keys = rest.slice(0, p).concat(group, rest.slice(p + 1));
  }
  return mergeSubsetOrder(allKeys, keys);
}

// The chosen ones after another thing (null: the start of the day), in their own order
export function moveFlowGroupAfter(keys: string[], moving: string[], afterKey: string | null): string[] | null {
  const set: Record<string, true> = {};
  moving.forEach((k) => { set[k] = true; });
  const group = keys.filter((k) => set[k]);
  const rest = keys.filter((k) => !set[k]);
  const j = afterKey ? rest.indexOf(afterKey) + 1 : 0;
  if (!group.length || (afterKey && j === 0)) return null;
  return rest.slice(0, j).concat(group, rest.slice(j));
}

// The chosen Actions that go to the next day; training belongs to its day's plan, so it stays
export function flowSelNextActs(actions: Action[], keys: string[]): Action[] {
  return keys.filter((k) => k.charAt(0) === 'a')
    .map((k) => actions.find((x) => x.id === k.slice(2)))
    .filter((c): c is Action => !!c && c.status !== 'completed' && c.sourceType !== 'sweep');
}

// When the day has slipped: every unfinished, untimed Action above a timed thing moves to just
// after it, keeping their order. Done ones, and anything with its own time, stay.
export function flowLeftAbove(items: FlowItem[], key: string): FlowItem[] {
  const i = items.map(flowKey).indexOf(key);
  return i < 0 ? [] : items.slice(0, i).filter((it) => it.kind === 'action' && !actionTime(it.c) && it.c.status !== 'completed');
}
export function moveRestAfter(items: FlowItem[], key: string): string[] | null {
  const moving = flowLeftAbove(items, key).map(flowKey);
  if (!moving.length) return null;
  const keys = items.map(flowKey).filter((k) => !moving.includes(k));
  const j = keys.indexOf(key);
  return keys.slice(0, j + 1).concat(moving, keys.slice(j + 1));
}
