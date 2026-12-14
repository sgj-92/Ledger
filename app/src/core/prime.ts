// Morning Prime, ported from index.html (DEFAULT_ROUTINES, getRoutineAll, enabledRoutine,
// routineEvidence, routineItemState, routineSectionState, mpState, setRoutineCheck,
// setRoutineSkip, the Save button's completion rule). Its record is the day's plan:
// ledger_plans/<date>.morningPrime.
//
// Ledger Native reads the evidence from the records it loads: the plan (meals, review, the
// focus block, the Comms sweep), the day's Actions (key tasks) and the day's weigh-in and
// body photo. The steps it doesn't do itself (meals, the plan review, the sweep, weighing
// in, the photo) open in Ledger.

import { Action, MorningPrimeRecord, Plan, Presets, RoutineItem } from './types';
import { focusBlockOf } from './focus';
import { KEY_TASK_MAX } from './actions';
import { timeRangeLabel } from './dates';

export const DEFAULT_ROUTINES: { plan: RoutineItem[]; move: RoutineItem[] } = {
  plan: [
    { id: 'plan-intention', key: 'intention', label: 'One-line intention', enabled: true },
    { id: 'plan-keys', key: 'keys', label: 'Choose key tasks', enabled: true },
    { id: 'plan-focus', key: 'focusBlock', label: 'Lock your focus block', enabled: true },
    { id: 'plan-meals', key: 'meals', label: 'Plan main meals', enabled: true },
    { id: 'plan-plan', key: 'plan', label: "Review today's plan", enabled: true },
    { id: 'plan-sweep', key: 'sweep', label: 'Comms sweep', enabled: true },
  ],
  move: [
    { id: 'move-weigh', key: 'weighIn', label: 'Toilet & weigh-in', enabled: true },
    { id: 'move-photo', key: 'bodyPhoto', label: 'Body photo', enabled: true },
    { id: 'move-supps', key: 'supplements', label: 'Morning supplements', enabled: true },
    { id: 'move-water', key: 'water', label: 'Drink 500ml water', enabled: true },
    { id: 'move-stretch', key: 'stretch', label: 'Quick stretch', enabled: true },
  ],
};

export type Section = 'plan' | 'move';

export function routineAll(section: Section, presets: Presets | null): RoutineItem[] {
  const defs = DEFAULT_ROUTINES[section];
  const stored = presets?.routines?.[section] as RoutineItem[] | undefined;
  if (!stored || !stored.length) return defs.map((it) => ({ ...it }));
  let out = stored.map((it) => {
    const copy = { ...it };
    if (copy.id === 'plan-plan' && copy.label === 'Finish health & fitness') copy.label = "Review today's plan";
    if (copy.id === 'plan-keys' && copy.label === 'Set 3 key tasks') copy.label = 'Choose key tasks';
    return copy;
  });
  defs.forEach((d) => { if (!out.some((it) => it.id === d.id)) out.push({ ...d }); });
  if (section === 'plan') {
    const OLD = ['plan-meals', 'plan-keys', 'plan-plan', 'plan-intention', 'plan-sweep'];
    const NEW = defs.map((d) => d.id);
    const seq = out.filter((it) => OLD.includes(it.id)).map((it) => it.id);
    if (seq.join('|') === OLD.join('|')) {
      const byId: Record<string, RoutineItem> = {};
      out.forEach((it) => { byId[it.id] = it; });
      let k = 0;
      out = out.map((it) => (OLD.includes(it.id) ? byId[NEW[k++]] : it));
    }
  }
  return out;
}

export function enabledRoutine(section: Section, presets: Presets | null): RoutineItem[] {
  return routineAll(section, presets).filter((it) => it.enabled !== false);
}

export interface Evidence { done: boolean; value: string; soft?: boolean }

// What this app can tell from the plan and the day's Actions. `extra` carries the facts
// it reads elsewhere (null while not known).
export interface PrimeFacts {
  plan: Plan | null;
  actions: Action[];          // all loaded Actions (the day's, at least)
  dateStr: string;
  intentionDraft?: string | null;
  weighedIn?: boolean | null;
  bodyPhoto?: boolean | null;
}

function mp(plan: Plan | null): MorningPrimeRecord {
  return (plan && plan.morningPrime) || {};
}

export function intentionValue(f: PrimeFacts): string {
  return f.intentionDraft != null ? f.intentionDraft : mp(f.plan).intention || '';
}

export function keyTasks(actions: Action[], dateStr: string): Action[] {
  return actions.filter((c) => c.date === dateStr && c.isKeyTask && c.category !== 'roadblock');
}

export function routineEvidence(key: string, f: PrimeFacts): Evidence | null {
  const plan = f.plan;
  if (key === 'meals') {
    const meals = (plan && Array.isArray(plan.meals) ? plan.meals : []) as unknown[];
    const ack = !!mp(plan).mealsAcknowledged;
    return { done: meals.length > 0 || ack, value: meals.length ? meals.length + ' planned' : ack ? 'None today' : '' };
  }
  if (key === 'keys') {
    const keys = keyTasks(f.actions, f.dateStr);
    const reviewed = !!mp(plan).keysReviewedAt || keys.length >= KEY_TASK_MAX;
    return { done: reviewed, value: keys.length ? keys.length + ' selected' : reviewed ? 'None today' : '' };
  }
  if (key === 'plan') {
    return { done: !!(plan && plan.planReviewedAt), value: plan && plan.planReviewedAt ? 'Complete' : 'Needs review' };
  }
  if (key === 'focusBlock') {
    const fb = focusBlockOf(plan);
    return { done: !!fb, value: fb ? timeRangeLabel(fb.time, fb.durationMin) : '' };
  }
  if (key === 'intention') {
    return { done: !!intentionValue(f).trim(), value: '' };
  }
  if (key === 'sweep') {
    const sw = (plan && (plan.sweep as { sweptAt?: string } | undefined)) || {};
    return { done: !!sw.sweptAt, value: sw.sweptAt ? 'Swept' : '' };
  }
  if (key === 'weighIn') return { done: !!f.weighedIn, value: f.weighedIn ? 'Logged' : '', soft: true };
  if (key === 'bodyPhoto') return { done: !!f.bodyPhoto, value: f.bodyPhoto ? 'Logged' : '', soft: true };
  return null;
}

const RECORD_KEYS = ['meals', 'keys', 'plan', 'intention', 'sweep', 'focusBlock', 'weighIn', 'bodyPhoto'];
// Steps this app does itself; the other record steps open in Ledger.
export const NATIVE_STEP_KEYS = ['intention', 'keys', 'focusBlock', 'sweep', 'meals', 'weighIn', 'plan', 'bodyPhoto'];

export interface ItemState {
  item: RoutineItem;
  section: Section;
  done: boolean;
  ownDone: boolean;
  skipped: boolean;
  later: boolean;
  laterAction: Action | null;
  resolved: boolean;
  fromRecord: boolean;
  value: string;
  tickable: boolean;
  linked: boolean;
}

export function itemState(section: Section, item: RoutineItem, f: PrimeFacts): ItemState {
  const rec = mp(f.plan);
  const ev = item.key ? routineEvidence(item.key, f) : null;
  const tickable = !ev || ev.soft === true;
  const ticked = !!(rec.checks && rec.checks[section] && rec.checks[section][item.id]);
  const own = !!(ev && ev.done) || (tickable && ticked);
  const lr = (rec.later && rec.later[item.id]) || null;
  const lact = lr ? f.actions.find((c) => c.id === lr.actionId) || null : null;
  const done = own || !!(lact && lact.status === 'completed');
  const later = !done && !!lr && !!lact;
  const skipped = !done && !later && !!(rec.skipped && rec.skipped[item.id]);
  return {
    item, section, done, ownDone: own, skipped, later, laterAction: lact,
    resolved: done || skipped || later,
    fromRecord: !!(ev && ev.done),
    value: ev ? ev.value || '' : '',
    tickable,
    linked: !!item.key && RECORD_KEYS.includes(item.key),
  };
}

export interface SectionState { items: ItemState[]; done: number; resolved: number; total: number; complete: boolean }

export function sectionState(section: Section, presets: Presets | null, f: PrimeFacts): SectionState {
  const items = enabledRoutine(section, presets).map((it) => itemState(section, it, f));
  const done = items.filter((x) => x.done).length;
  const resolved = items.filter((x) => x.resolved).length;
  return { items, done, resolved, total: items.length, complete: items.length === 0 || resolved === items.length };
}

export interface PrimeState {
  plan: SectionState;
  move: SectionState;
  complete: boolean;
  completedAt: string | null;
  skippedDay: string | null;
  resolved: number;
  total: number;
  intention: string;
}

export function primeState(presets: Presets | null, f: PrimeFacts): PrimeState {
  const plan = sectionState('plan', presets, f);
  const move = sectionState('move', presets, f);
  const rec = mp(f.plan);
  return {
    plan, move,
    complete: plan.complete && move.complete,
    completedAt: rec.completedAt || null,
    skippedDay: rec.skippedDay || null,
    resolved: plan.resolved + move.resolved,
    total: plan.total + move.total,
    intention: intentionValue(f),
  };
}

export function progressLabel(st: PrimeState): string {
  const bits: string[] = [];
  if (st.plan.total) bits.push('Plan ' + (st.plan.complete ? '✓' : st.plan.resolved + '/' + st.plan.total));
  if (st.move.total) bits.push('Move ' + (st.move.complete ? '✓' : st.move.resolved + '/' + st.move.total));
  return bits.join(' · ');
}

// ---- patches to plan.morningPrime (merged onto the record as it stands) ----
export function checkPatch(rec: MorningPrimeRecord, section: Section, itemId: string, on: boolean, nowIso: string): Partial<MorningPrimeRecord> {
  const all = { ...(rec.checks || {}) };
  const sec = { ...(all[section] || {}) };
  if (on) sec[itemId] = nowIso; else delete sec[itemId];
  all[section] = sec;
  const patch: Partial<MorningPrimeRecord> = { checks: all };
  if (on && rec.skipped && rec.skipped[itemId]) {
    const skipped = { ...rec.skipped };
    delete skipped[itemId];
    patch.skipped = skipped;
  }
  return patch;
}

export function skipPatch(rec: MorningPrimeRecord, itemId: string, on: boolean, nowIso: string): Partial<MorningPrimeRecord> {
  const all = { ...(rec.skipped || {}) };
  if (on) all[itemId] = { at: nowIso, reason: null }; else delete all[itemId];
  return { skipped: all };
}

// Save: the intention, and completion when it's earned (both halves resolved) — never
// asserted by tapping.
export function savePatch(st: PrimeState, intention: string, nowIso: string): Partial<MorningPrimeRecord> {
  const patch: Partial<MorningPrimeRecord> = { intention: intention.trim(), mealsAcknowledged: true };
  if (st.complete) patch.completedAt = st.completedAt || nowIso;
  return patch;
}

// The whole record as it should be written: the stored Morning Prime with the patch on top
// and a fresh updatedAt (patchMorningPrime in index.html).
export function mergedPrime(plan: Plan | null, patch: Partial<MorningPrimeRecord>, nowIso: string): MorningPrimeRecord {
  return { ...mp(plan), ...patch, updatedAt: nowIso };
}

// ---- a step for later (index.html primeSendLater, primeUndoLater, reconcilePrimeLater) ----
// The step becomes one of the day's Actions ("Prime · <step>"); Morning Prime notes it in
// later.{item id}. The step is done once its Action is, and doing the step ticks the Action.
const PRIME_LATER_CATEGORY: Record<string, string> = { sweep: 'communicate' };
export function primeLaterActionId(dateStr: string, itemId: string): string {
  return 'prime-' + dateStr + '-' + String(itemId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
}
export function primeLaterAction(dateStr: string, section: Section, item: RoutineItem, existing: Action | null, nowIso: string): { id: string; record: Omit<Action, 'id'>; isNew: boolean } {
  const id = primeLaterActionId(dateStr, item.id);
  if (existing) { const { id: _x, ...rest } = existing; return { id, record: { ...rest, status: 'planned' }, isNew: false }; }
  return {
    id, isNew: true,
    record: {
      date: dateStr, originalDate: dateStr, title: ('Prime · ' + String(item.label || 'Morning Prime step')).slice(0, 200),
      category: (item.key && PRIME_LATER_CATEGORY[item.key]) || 'personal', status: 'planned', priorityId: null, minVersion: null,
      disruptionReason: null, sourceType: 'prime', primeDate: dateStr, primeSection: section === 'move' ? 'move' : 'plan', primeItem: item.id, createdAt: nowIso,
    },
  };
}
export function laterPatch(rec: MorningPrimeRecord, dateStr: string, itemIds: string[], nowIso: string): Partial<MorningPrimeRecord> {
  const later = { ...(rec.later || {}) }, skipped = { ...(rec.skipped || {}) };
  itemIds.forEach((it) => { later[it] = { at: nowIso, actionId: primeLaterActionId(dateStr, it) }; delete skipped[it]; });
  return { later, skipped };
}
export function undoLaterPatch(rec: MorningPrimeRecord, itemId: string): Partial<MorningPrimeRecord> {
  const later = { ...(rec.later || {}) };
  delete later[itemId];
  return { later };
}
// the Later Actions whose steps are done another way, to tick off
export function laterToTick(st: PrimeState): Action[] {
  return [...st.plan.items, ...st.move.items].filter((x) => x.ownDone && x.laterAction && x.laterAction.status !== 'completed').map((x) => x.laterAction as Action);
}
// "Finish the rest later": what's unresolved goes to later, and Prime closes
export function unresolvedSteps(st: PrimeState): ItemState[] {
  return [...st.plan.items, ...st.move.items].filter((x) => !x.resolved);
}

// ---- skipping the whole of it for today (2026-11-15) ----
// The open steps read "Skipped today" (reason 'day'), and Prime closes; Undo takes back only
// what this did.
export function skipDayPatch(st: PrimeState, rec: MorningPrimeRecord, nowIso: string): Partial<MorningPrimeRecord> {
  const skipped = { ...(rec.skipped || {}) };
  unresolvedSteps(st).forEach((x) => { skipped[x.item.id] = { at: nowIso, reason: 'day' }; });
  return { skipped, skippedDay: nowIso, completedAt: nowIso };
}
export function unskipDayPatch(rec: MorningPrimeRecord): Partial<MorningPrimeRecord> {
  const keep: NonNullable<MorningPrimeRecord['skipped']> = {};
  Object.keys(rec.skipped || {}).forEach((k) => { const v = rec.skipped![k]; if (!(v && v.reason === 'day')) keep[k] = v; });
  return { skipped: keep, skippedDay: null, completedAt: null };
}

// the routine step a Prime Action stands for, while Prime still has it (primeStepOf)
export function primeStepOf(c: Action, presets: Presets | null): RoutineItem | null {
  if (c.sourceType !== 'prime' || !c.primeItem) return null;
  return enabledRoutine(c.primeSection === 'move' ? 'move' : 'plan', presets).find((x) => x.id === c.primeItem) || null;
}
