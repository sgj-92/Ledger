// The focus timer's start sheet — ported from index.html (openFocusTimerStartSheet,
// focusChoices, focusForTraining, trainingOpenToday, trainingExercises, focusTarget). How long,
// then what: one of today's open things, or something new (an Action for today). The timer
// sits on the focus record itself (timerMin, endsAt), so every device counts down the same one.

import { clipText } from './dates';
import { categoryOf } from './actions';
import { TRAINING_TYPES, TYPE_LABEL } from './flow';
import { Action, FocusDoc, Plan } from './types';

export type FocusType = 'action' | 'sprint_item' | 'training' | 'prime';
export interface FocusAny { type: FocusType; sourceId: string; childId?: string | null; title: string }

export const FOCUS_START_DEFAULT = 25;

export function anyFocusDoc(t: FocusAny, ownerUid: string, deviceId: string, today: string, nowIso: string): FocusDoc {
  return {
    ownerUid, type: t.type, sourceId: t.sourceId, childId: t.childId || null, title: clipText(t.title, 300),
    date: today, setAt: nowIso, updatedAt: nowIso, sourceDeviceId: deviceId, status: 'active',
  };
}

export function sameTarget(cur: FocusDoc | null | undefined, t: FocusAny): boolean {
  return !!(cur && cur.status === 'active' && cur.type === t.type && cur.sourceId === t.sourceId && (cur.childId || null) === (t.childId || null));
}

// Start: the same focus gets the timer; anything else becomes the focus with it
export function startTimerDoc(cur: FocusDoc | null | undefined, t: FocusAny, min: number, ownerUid: string, deviceId: string, today: string, nowMs: number): FocusDoc {
  const nowIso = new Date(nowMs).toISOString();
  const base = sameTarget(cur, t) && cur ? { ...cur, updatedAt: nowIso, sourceDeviceId: deviceId } : anyFocusDoc(t, ownerUid, deviceId, today, nowIso);
  return { ...base, timerMin: min, endsAt: new Date(nowMs + min * 60000).toISOString() };
}

// ---- today's training, as a focus ----
function details(plan: Plan | null | undefined, type: string): Record<string, unknown> {
  const td = plan && plan.trainingDetails && typeof plan.trainingDetails === 'object' ? (plan.trainingDetails as Record<string, unknown>)[type] : null;
  return td && typeof td === 'object' ? (td as Record<string, unknown>) : {};
}
export function trainingOpenToday(plan: Plan | null | undefined): string[] {
  if (!plan || plan.restDay) return [];
  return (plan.trainingTypes || []).filter((t) => TRAINING_TYPES.includes(t) && !details(plan, t).completed);
}
export function trainingExercises(plan: Plan | null | undefined, type: string): string[] {
  const ex = details(plan, type).exercises;
  const out: string[] = [];
  (Array.isArray(ex) ? ex : []).forEach((e) => {
    const n = String((e && (e as { name?: unknown }).name) || '').trim();
    if (n && !out.includes(n)) out.push(n.slice(0, 100));
  });
  return out;
}
export const focusForTraining = (type: string, exName: string | null): FocusAny =>
  ({ type: 'training', sourceId: type, childId: exName || null, title: exName || TYPE_LABEL[type] || 'Training' });

export interface Choice { t: FocusAny; sub: string; on: boolean }
export interface ChoiceInput {
  today: string;
  openActions: Action[];                          // today's open Actions, in the day's order
  focus: FocusDoc | null;
  plan: Plan | null;
  prime: { open: boolean; label: string };
  sprint: { id: string; items: { id: string; text: string }[] } | null;   // the running sprint's open things
}
// what could be the focus now: Morning Prime while it's open, the sprint's open things, the
// day's open Actions (key tasks first), then today's training and each of its exercises
export function focusChoices(i: ChoiceInput): Choice[] {
  const on = (t: FocusAny) => sameTarget(i.focus, t);
  const rows: Choice[] = [];
  if (i.prime.open) {
    const t: FocusAny = { type: 'prime', sourceId: i.today, childId: null, title: 'Morning Prime' };
    rows.push({ t, sub: i.prime.label, on: on(t) });
  }
  if (i.sprint) {
    const sid = i.sprint.id;
    i.sprint.items.forEach((it) => { const t: FocusAny = { type: 'sprint_item', sourceId: sid, childId: it.id, title: it.text }; rows.push({ t, sub: 'Reset sprint', on: on(t) }); });
  }
  const acts = i.openActions.filter((c) => c.date === i.today && c.status !== 'completed' && c.category !== 'roadblock');
  const keyed = acts.filter((c) => c.isKeyTask).concat(acts.filter((c) => !c.isKeyTask));
  keyed.forEach((c) => {
    const t: FocusAny = { type: 'action', sourceId: c.id, childId: null, title: c.title };
    const cat = categoryOf(c.category || null);
    rows.push({ t, sub: [cat ? cat.label : '', c.isKeyTask ? 'Key task' : ''].filter(Boolean).join(' · '), on: on(t) });
  });
  trainingOpenToday(i.plan).forEach((type) => {
    const names = trainingExercises(i.plan, type), lbl = TYPE_LABEL[type] || 'Training';
    const t = focusForTraining(type, null);
    rows.push({ t, sub: 'Training' + (names.length ? ' · ' + names.length + (names.length === 1 ? ' exercise' : ' exercises') : ''), on: on(t) });
    names.forEach((n, k) => { const te = focusForTraining(type, n); rows.push({ t: te, sub: lbl + ' · ' + (k + 1) + ' of ' + names.length, on: on(te) }); });
  });
  // the focus now, first
  return rows.filter((r) => r.on).concat(rows.filter((r) => !r.on));
}
