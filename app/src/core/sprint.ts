// Reset sprints — ported from index.html (startSprint, toggleSprintItem, renameSprintItem,
// removeSprintItem, reorderSprintItems, addSprintItems, endSprint, ackSprintTimer and the
// sprint model). A sprint is a day's list at ledger_sprints/<id>; what's kept for another
// sprint is ledger_meta/sprintKept. A focus on a sprint item moves on in the same write as
// the tick that finishes it, so no device sees a focus pointing at done work.

import { clipText, fmtDuration } from './dates';
import { anyFocusDoc, FocusAny } from './focusTimer';
import { FocusDoc } from './types';

export const SPRINT_DURATIONS: (number | null)[] = [10, 20, 30, null];

export interface SprintItem {
  id: string;
  text: string;
  completed: boolean;
  completedAt: string | null;
  outcome?: 'kept' | 'action';
  actionId?: string;
}
export interface Sprint {
  id: string;
  ownerUid: string | null;
  date: string;
  title: string;
  state: 'active' | 'finished' | 'stopped';
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number | null;
  timerDoneAt: string | null;
  items: SprintItem[];
  currentItemId: string | null;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}
export interface KeptItem { id: string; text: string; keptAt: string }
export type WrapChoice = 'keep' | 'action' | 'drop';

// who's writing: the focus record carries the owner and this phone
export interface Who { uid: string; device: string; today: string; nowIso: string }

export function activeSprint(list: Sprint[]): Sprint | null {
  const act = list.filter((s) => s.state === 'active');
  act.sort((a, b) => ((a.startedAt || '') < (b.startedAt || '') ? 1 : -1));
  return act[0] || null;
}
export const sprintItems = (s: Sprint | null | undefined): SprintItem[] => (s && Array.isArray(s.items) ? s.items : []);
export const sprintOpenItems = (s: Sprint | null | undefined) => sprintItems(s).filter((it) => !it.completed && !it.outcome);
export const sprintNext = (s: Sprint | null | undefined) => sprintOpenItems(s)[0] || null;
export const sprintCleared = (s: Sprint | null | undefined) => sprintItems(s).filter((it) => it.completed).length;
export function sprintElapsedMin(s: Sprint, nowMs: number = Date.now()): number {
  const end = s.endedAt ? new Date(s.endedAt).getTime() : nowMs;
  return Math.max(0, Math.round((end - new Date(s.startedAt).getTime()) / 60000));
}
export function sprintLeftMin(s: Sprint, nowMs: number = Date.now()): number | null {
  if (!s.durationMinutes) return null;
  return Math.max(0, Math.ceil((new Date(s.startedAt).getTime() + s.durationMinutes * 60000 - nowMs) / 60000));
}
export const sprintTimeUp = (s: Sprint, nowMs: number = Date.now()) => !!s.durationMinutes && s.state === 'active' && sprintLeftMin(s, nowMs) === 0;
export function sprintsDoneOn(list: Sprint[], dateStr: string): Sprint[] {
  return list.filter((s) => s.date === dateStr && s.state !== 'active')
    .sort((a, b) => ((a.startedAt || '') < (b.startedAt || '') ? -1 : 1));
}
// a line per thing; list marks and numbers come off, 30 things of 200 characters at most
export function sprintLines(text: string): string[] {
  return String(text || '').split('\n').map((l) => l.replace(/^\s*(?:[-*•○✓]|\d+[.)])\s*/, '').trim())
    .filter((l) => !!l).map((l) => l.slice(0, 200)).slice(0, 30);
}

// ---- focus on a sprint item ----
export const focusForSprintItem = (s: Sprint, it: SprintItem): FocusAny => ({ type: 'sprint_item', sourceId: s.id, childId: it.id, title: it.text });
export function focusIsSprintItem(f: FocusDoc | null | undefined, sid: string, itemId: string): boolean {
  return !!(f && f.status === 'active' && f.type === 'sprint_item' && f.sourceId === sid && f.childId === itemId);
}
export function focusOnSprint(f: FocusDoc | null | undefined, sid: string): boolean {
  return !!(f && f.status === 'active' && f.type === 'sprint_item' && f.sourceId === sid);
}
function cleared(w: Who): FocusDoc {
  return { ownerUid: w.uid, status: 'cleared', clearedAt: w.nowIso, updatedAt: w.nowIso, sourceDeviceId: w.device };
}
const itemFocus = (s: Sprint, it: SprintItem, w: Who) => anyFocusDoc(focusForSprintItem(s, it), w.uid, w.device, w.today, w.nowIso);

// a change to a sprint, and the focus to write with it (null leaves the focus alone)
export interface SprintWrite { sprint: Sprint; focus: FocusDoc | null }

function withNext(s: Sprint): Sprint {
  const nx = sprintNext(s);
  return { ...s, currentItemId: nx ? nx.id : null };
}

export function newSprint(id: string, lines: string[], duration: number | null, w: Who, newId: () => string): Sprint {
  const items = lines.map((t) => ({ id: newId(), text: t, completed: false, completedAt: null }));
  return {
    id, ownerUid: w.uid || null, date: w.today, title: 'Reset sprint', state: 'active', startedAt: w.nowIso, endedAt: null,
    durationMinutes: duration || null, timerDoneAt: null, items, currentItemId: items.length ? items[0].id : null,
    createdAt: w.nowIso, updatedAt: w.nowIso,
  };
}
// starting: the sprint, and its first thing as the focus when asked
export function startWrite(s: Sprint, focusFirst: boolean, w: Who): SprintWrite {
  return { sprint: s, focus: focusFirst && s.items.length ? itemFocus(s, s.items[0], w) : null };
}

export function toggleWrite(s: Sprint, itemId: string, focus: FocusDoc | null, w: Who): SprintWrite | null {
  const it = sprintItems(s).find((x) => x.id === itemId);
  if (!it || s.state !== 'active') return null;
  const next = withNext({
    ...s, updatedAt: w.nowIso,
    items: sprintItems(s).map((x) => (x.id === itemId ? { ...x, completed: !x.completed, completedAt: x.completed ? null : w.nowIso } : x)),
  });
  const nx = sprintNext(next);
  const focusWas = focusIsSprintItem(focus, s.id, itemId) && !it.completed;
  return { sprint: next, focus: focusWas ? (nx ? itemFocus(next, nx, w) : cleared(w)) : null };
}

export function renameWrite(s: Sprint, itemId: string, text: string, focus: FocusDoc | null, w: Who): SprintWrite | null {
  const it = sprintItems(s).find((x) => x.id === itemId);
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!it || !t || t === it.text) return null;
  const next = { ...s, updatedAt: w.nowIso, items: sprintItems(s).map((x) => (x.id === itemId ? { ...x, text: t } : x)) };
  const f = focusIsSprintItem(focus, s.id, itemId) && focus
    ? { ...focus, title: clipText(t, 300), updatedAt: w.nowIso, sourceDeviceId: w.device } : null;
  return { sprint: next, focus: f };
}

export function removeWrite(s: Sprint, itemId: string, focus: FocusDoc | null, w: Who): (SprintWrite & { gone: SprintItem; at: number }) | null {
  const list = sprintItems(s), at = list.findIndex((x) => x.id === itemId);
  if (at === -1) return null;
  const gone = list[at];
  const next = withNext({ ...s, updatedAt: w.nowIso, items: list.filter((x) => x.id !== itemId) });
  const nx = sprintNext(next);
  const f = focusIsSprintItem(focus, s.id, itemId) ? (nx && s.state === 'active' ? itemFocus(next, nx, w) : cleared(w)) : null;
  return { sprint: next, focus: f, gone, at };
}
// Undo: the thing back where it was, unless it's already there
export function restoreItem(cur: Sprint, gone: SprintItem, at: number, nowIso: string): Sprint | null {
  if (sprintItems(cur).some((x) => x.id === gone.id)) return null;
  const items = sprintItems(cur).slice();
  items.splice(Math.min(at, items.length), 0, gone);
  return withNext({ ...cur, items, updatedAt: nowIso });
}

// a new order (the web drags; here a thing moves up or down one place)
export function moveItem(s: Sprint, itemId: string, by: -1 | 1, nowIso: string): Sprint | null {
  const items = sprintItems(s).slice(), i = items.findIndex((x) => x.id === itemId), j = i + by;
  if (i === -1 || j < 0 || j >= items.length) return null;
  [items[i], items[j]] = [items[j], items[i]];
  return withNext({ ...s, items, updatedAt: nowIso });
}

export function addItems(s: Sprint, lines: string[], nowIso: string, newId: () => string): Sprint | null {
  if (!lines.length) return null;
  const next: Sprint = { ...s, updatedAt: nowIso, items: sprintItems(s).concat(lines.map((t) => ({ id: newId(), text: t, completed: false, completedAt: null }))) };
  if (!next.currentItemId) { const nx = sprintNext(next); next.currentItemId = nx ? nx.id : null; }
  return next;
}

export const ackTimer = (s: Sprint, nowIso: string): Sprint => ({ ...s, timerDoneAt: nowIso, updatedAt: nowIso });

// Wrapping up: each open thing kept for another sprint, made an Action (by makeAction, which
// returns its id; the Actions are made first, so it only looks one up) or dropped. Nothing goes to the Backlog.
export interface EndResult { write: SprintWrite; kept: KeptItem[] | null; message: string }
export function endWrite(s: Sprint, outcomes: Record<string, WrapChoice>, keptBefore: KeptItem[], focus: FocusDoc | null, w: Who,
  makeAction: (it: SprintItem) => string): EndResult {
  const kept = keptBefore.slice();
  let made = 0;
  const items: SprintItem[] = [];
  sprintItems(s).forEach((it) => {
    if (it.completed || it.outcome) { items.push(it); return; }
    const o = outcomes[it.id] || 'keep';
    if (o === 'drop') return;
    if (o === 'action') { made++; items.push({ ...it, outcome: 'action', actionId: makeAction(it) }); return; }
    kept.push({ id: it.id, text: it.text, keptAt: w.nowIso });
    items.push({ ...it, outcome: 'kept' });
  });
  const allDone = sprintItems(s).every((it) => it.completed);
  const next: Sprint = { ...s, items, state: allDone ? 'finished' : 'stopped', endedAt: w.nowIso, currentItemId: null, updatedAt: w.nowIso };
  const c = sprintCleared(next), keptN = kept.length - keptBefore.length;
  const bits = [c ? c + ' cleared' : '', made ? made + ' made an Action' : '', keptN > 0 ? keptN + ' kept for later' : ''].filter(Boolean);
  return {
    write: { sprint: next, focus: focusOnSprint(focus, s.id) ? cleared(w) : null },
    kept: keptN ? kept : null,
    message: bits.length ? 'Reset sprint · ' + bits.join(' · ') : 'Reset sprint ended',
  };
}

// the line under the focus: time left, or what's left
export function sprintFocusMeta(s: Sprint, nowMs: number = Date.now()): string {
  const left = sprintLeftMin(s, nowMs), open = sprintOpenItems(s).length;
  return 'Reset sprint · ' + (left != null && left > 0 ? left + ' min left' : open + ' remaining');
}
export function sprintSummary(s: Sprint, nowMs: number = Date.now()): string {
  return sprintCleared(s) + ' cleared · ' + fmtDuration(Math.max(1, sprintElapsedMin(s, nowMs)));
}
