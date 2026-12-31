// Ask Claude's Apply and Undo (index.html acApplyChange, acApplyRecord, acApplyLedger,
// acApplyHome, acUndo, acUndoRecord, acUndoLedger). Each change is made here, as the person
// signed in, onto the record as it stands — and only when what it replaces is still as Claude
// saw it. What each change replaced is kept, so Undo can put it back, never over a later edit.
//
// Pure apart from Env: the reads and writes come in through it (data/assistant.ts gives it
// Firestore; the tests give it an in-memory store), so every rule here is tested.

import { actionTimelineEvents, TimelineEvent } from './actions';
import { acNorm, acPlanMeals, acUnchanged, actionStill, appendLines, Change, PlanMeal, Rec, REVIEWS, sessionStill, stillAfter, wasOf } from './assistant';
import { COMMS_LOG_MAX, convStatePatch } from './comms';
import { GOAL_VALUES_MAX, goalStatus, goalValues, GoalRec } from './goals';
import { dailyDoc, dailyId, HomeReq, itemDoc, MealsDoc, newRequestDoc, Template } from './home';
import { newMealId, planMeals } from './meals';
import { completedDetails } from './training';
import type { Action, Plan } from './types';
import type { Conversation } from './sheet';

export interface Docs {
  get(coll: string, id: string): Promise<Rec | null>;
  set(coll: string, id: string, data: Rec): Promise<void>;            // the whole record
  update(coll: string, id: string, patch: Rec): Promise<void>;        // these fields; the rest stay
  del(coll: string, id: string): Promise<void>;
  where(coll: string, field: string, value: string): Promise<(Rec & { id: string })[]>;
}
export interface HomeEnv {
  me: string; homeId: string;
  memberActive: (uid: string) => boolean;
  find: (id: string) => HomeReq | null;
  isListEditor: (r: HomeReq) => boolean;
  topOrder: (rid: string) => number;
  newId: () => string;
  newItemId: (rid: string) => string;
  createRequest: (id: string, rec: Rec, meta: Rec, items: string[]) => Promise<void>;
  addItems: (rid: string, items: { id: string; doc: Rec }[], giveChecklist: boolean) => Promise<void>;
  deleteItems: (rid: string, ids: string[]) => Promise<void>;
  finish: (r: HomeReq) => Promise<void>;
  remove: (r: HomeReq) => Promise<void>;
  // the rest of Home's full access (2026-12-01): daily tasks, the week's meals, list edits, repeating tasks
  admin: boolean;
  dailyOn: (uid: string) => boolean;
  mealsDoc: (ws: string) => MealsDoc | null;
  mealsPeople: (ws: string) => { id: string; name: string }[];
  template: (id: string) => Template | null;
  newRepeatId: (uid: string) => string;
  // a daily list's new lines, the list made with them when there's none yet (dailyWrite)
  dailyItems: (rid: string, listRec: Rec | null, items: { id: string; doc: Rec }[]) => Promise<void>;
  setRepeat: (uid: string, id: string, rec: Rec) => Promise<void>;
  delRepeat: (uid: string, id: string) => Promise<void>;
  // a merge into the week's meals record, made with its people the first time (mealsWrite)
  mealsWrite: (ws: string, exists: boolean, people: { id: string; name: string }[], patch: Rec) => Promise<void>;
  // a list's items, in one batch: each put whole, changed, or deleted
  listBatch: (rid: string, ops: ListOp[]) => Promise<void>;
  // a repeating task paused, resumed or ended (rcSetStatus)
  templateStatus: (id: string, status: string) => Promise<void>;
}
export type ListOp = { id: string; put: Rec } | { id: string; update: Rec } | { id: string; del: true };
export interface Env {
  docs: Docs;
  today: string;
  now: () => string;
  // an Action's changed fields, with its timeline facts (saveActionChange)
  saveAction: (id: string, patch: Rec, events: TimelineEvent[]) => Promise<void>;
  // an Action done: its pins go, the focus moves on (as tapping its circle does)
  completed: (id: string) => Promise<void>;
  home: HomeEnv | null;
}
export type Undo = Rec & { kind: string };
export type Result = { ok: true; undo: Undo } | { ok: false; why: string };

const ACTIONS = 'ledger_commitments', SESSIONS = 'ledger_sessions', PLANS = 'ledger_plans', PRIORITIES = 'ledger_priorities', WEEKS = 'ledger_weeks';
const HOURS = 'ledger_home_hours';
const HOUR_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
// someone's working hours (2026-12-31): the usual week, and each date that differs; dates more
// than 60 days gone are let go, as Ledger's own sheet does
function hoursRecord(cur: Rec | null, homeId: string, uid: string, weekly: Rec | null, change: Rec, today: string, me: string, now: string): Rec {
  const days: Rec = { ...obj(cur && cur.days) };
  Object.keys(change).forEach((d) => { if (change[d] == null) delete days[d]; else days[d] = change[d]; });
  const cutoff = new Date(Date.parse(today + 'T00:00:00Z') - 60 * 86400000).toISOString().slice(0, 10);
  Object.keys(days).forEach((d) => { if (d < cutoff) delete days[d]; });
  const was = obj(cur && cur.weekly);
  const week = weekly || HOUR_DAYS.reduce((o: Rec, d) => { o[d] = was[d] || null; return o; }, {});
  return { ...(cur || {}), homeId, uid, weekly: week, days, createdAt: (cur && cur.createdAt) || now, updatedByUid: me, updatedAt: now };
}
const CONVS = 'ledger_conversations', PEOPLE = 'ledger_people', MATTERS = 'ledger_matters', LIFE = 'ledger_life_context', META = 'ledger_meta';
export const PROPOSALS = 'ledger_assistant_proposals';
const AREA_COLL: Record<string, string> = { sj: 'ledger_sj', conversations: CONVS, matters: MATTERS, people: PEOPLE, challenges: 'ledger_challenges' };

const CHANGED: Result = { ok: false, why: 'it changed since Claude looked' };
const fail = (why: string): Result => ({ ok: false, why });
const done = (undo: Undo): Result => ({ ok: true, undo });
const s = (v: unknown) => (v == null ? '' : String(v));
const arr = <T = unknown>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const obj = (v: unknown): Rec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {});
const stripId = (r: Rec): Rec => { const { id: _id, ...rest } = r; return rest; };

// a day's plan, built on as it is; a day with none starts from the web's base record
async function setPlan(d: Docs, date: string, plan: Rec | null, patch: Rec): Promise<void> {
  if (plan) await d.update(PLANS, date, patch);
  else await d.set(PLANS, date, { restDay: false, trainingTypes: [], meals: [], ...patch });
}
async function upsert(d: Docs, coll: string, id: string, cur: Rec | null, patch: Rec): Promise<void> {
  if (cur) await d.update(coll, id, patch); else await d.set(coll, id, patch);
}
const stamp = (x: Rec) => s(x.updatedAt || x.loggedAt || x.createdAt);
async function stepsFor(d: Docs, date: string): Promise<(Rec & { id: string }) | null> {
  const list = (await d.where(SESSIONS, 'date', date)).filter((x) => x.type === 'steps' && parseInt(s(x.steps), 10) >= 0);
  return list.reduce<(Rec & { id: string }) | null>((best, x) => (!best || stamp(x) > stamp(best) ? x : best), null);
}
async function nutritionFor(d: Docs, date: string): Promise<(Rec & { id: string }) | null> {
  return (await d.where(SESSIONS, 'date', date)).find((x) => x.type === 'nutrition') || null;
}

export async function applyChange(c: Change, env: Env): Promise<Result> {
  try { return await apply(c, env); } catch { return fail('Ledger couldn’t check it just now'); }
}

async function apply(c: Change, env: Env): Promise<Result> {
  const d = env.docs, now = env.now();
  if (c.kind === 'action_create') {
    if (await d.get(ACTIONS, c.id)) return fail('it’s already there');
    await d.set(ACTIONS, c.id, stripId(obj(c.after)));
    return done({ kind: 'remove', id: c.id });
  }
  if (c.kind === 'action_update' || c.kind === 'action_delete') {
    const cur = await d.get(ACTIONS, c.id);
    if (!cur) return fail('it’s no longer there');
    if (!actionStill(cur, c)) return CHANGED;
    if (c.kind === 'action_delete') {
      await d.del(ACTIONS, c.id);
      return done({ kind: 'recreate', id: c.id, record: { ...cur } });
    }
    const patch = obj(c.patch), was = wasOf(cur, patch);
    await env.saveAction(c.id, patch, actionTimelineEvents(cur as Partial<Action>, { ...cur, ...patch } as Partial<Action>));
    let matterLog: Rec | null = null;
    if (patch.status === 'completed') {
      await env.completed(c.id);
      // a matter records it (not one in a conversation, which asks what's next instead)
      const mid = !cur.conversationId && cur.matterId ? s(cur.matterId) : '';
      const m = mid ? await d.get(MATTERS, mid) : null;
      if (m) {
        const entry = { at: now, kind: 'done', text: s(cur.title) };
        await d.update(MATTERS, mid, { log: [...arr(m.log), entry].slice(-COMMS_LOG_MAX) });
        matterLog = { matterId: mid, at: now };
      }
    }
    return done({ kind: 'restore', id: c.id, fields: was, expect: patch, matterLog });
  }
  if (c.kind === 'plan_meals_add') {
    const plan = await d.get(PLANS, c.id);
    const added: PlanMeal[] = arr(c.add).map((t) => ({ id: newMealId(), text: s(t), completed: false, completedAt: null, nutritionEntryId: null }));
    await setPlan(d, c.id, plan, { meals: [...planMeals(plan as { meals?: unknown[] } | null, c.id), ...added] });
    return done({ kind: 'meals', date: c.id, ids: added.map((m) => m.id) });
  }
  if (/^record_/.test(c.kind)) return applyRecord(c, env);
  if (/^(daily_|home_|checklist_|recurring_)/.test(c.kind)) return applyHome(c, env);
  return applyLedger(c, env);
}

// any record in an area Claude may change (2026-12-01)
async function applyRecord(c: Change, env: Env): Promise<Result> {
  const d = env.docs, patch = { ...obj(c.patch) };
  if (c.area === 'plan') {
    const plan = await d.get(PLANS, c.id), raw = plan || {};
    if (!acUnchanged(raw, c.before)) return CHANGED;
    if (Array.isArray(patch.meals)) patch.meals = acPlanMeals(planMeals(plan as { meals?: unknown[] } | null, c.id), arr(patch.meals).map(s), newMealId);
    const was = wasOf(raw, patch);
    await setPlan(d, c.id, plan, patch);
    return done({ kind: 'plan_fields', date: c.id, fields: was, expect: patch });
  }
  if (c.area === 'settings') {
    const cur = await d.get(META, 'presets');
    const was = wasOf(cur || {}, patch);
    await upsert(d, META, 'presets', cur, patch);
    return done({ kind: 'presets_fields', fields: was, expect: patch });
  }
  if (c.area === 'reminders') {
    const cur = await d.get(META, 'reminders');
    const rc: Rec = { items: arr(cur && cur.items), nudges: !cur || cur.nudges !== false };
    const was = wasOf(rc, patch);
    await upsert(d, META, 'reminders', cur, { ...patch, updatedAt: env.now() });
    return done({ kind: 'remind_fields', fields: was, expect: patch });
  }
  const coll = AREA_COLL[s(c.area)];
  if (!coll) return fail('Ledger doesn’t know this kind of record');
  const cur = await d.get(coll, c.id);
  if (c.kind === 'record_create') {
    if (cur) return fail('it’s already there');
    await d.set(coll, c.id, stripId(obj(c.after)));
    return done({ kind: 'rec_remove', area: c.area, id: c.id });
  }
  if (!cur) return fail('it’s no longer there');
  if (c.kind === 'record_delete') {
    await d.del(coll, c.id);
    return done({ kind: 'rec_put', area: c.area, id: c.id, record: { ...cur } });
  }
  if (!acUnchanged(cur, c.before)) return CHANGED;
  const was = wasOf(cur, patch);
  await d.update(coll, c.id, patch);
  return done({ kind: 'rec_fields', area: c.area, id: c.id, fields: was, expect: patch });
}

// logs and the rest of Ledger (phase 2, 2026-11-01)
async function applyLedger(c: Change, env: Env): Promise<Result> {
  const d = env.docs, now = env.now(), before = obj(c.before);
  if (c.kind === 'session_create') {
    if (await d.get(SESSIONS, c.id)) return fail('it’s already there');
    const rec = stripId(obj(c.after)), date = s(rec.date), type = s(rec.type);
    const u: Undo = { kind: 'session_del', id: c.id };
    // planned training that day: the session completes it, as logging from the plan does
    const plan = date ? await d.get(PLANS, date) : null;
    const td = obj(plan && plan.trainingDetails);
    if (plan && !plan.restDay && arr(plan.trainingTypes).includes(type) && !obj(td[type]).completed) {
      u.plan = { date, type, was: td[type] || null };
      await d.update(PLANS, date, { trainingDetails: completedDetails(plan as unknown as Plan, type, c.id, now) });
    }
    await d.set(SESSIONS, c.id, rec);
    return done(u);
  }
  if (c.kind === 'session_update' || c.kind === 'session_delete') {
    const se = await d.get(SESSIONS, c.id);
    if (!se) return fail('it’s no longer there');
    if (!sessionStill(se, c)) return CHANGED;
    if (c.kind === 'session_delete') {
      await d.del(SESSIONS, c.id);
      return done({ kind: 'session_put', id: c.id, record: { ...se } });
    }
    const patch = obj(c.patch);
    await d.update(SESSIONS, c.id, { ...patch, updatedAt: now });
    return done({ kind: 'session_restore', id: c.id, fields: wasOf(se, patch), expect: patch });
  }
  if (c.kind === 'steps_set') {
    const date = s(c.date), steps = c.steps;
    const sc = c.before ? await d.get(SESSIONS, c.id) : await stepsFor(d, date);
    if (c.before && (!sc || Number(sc.steps) !== Number(before.steps))) return CHANGED;
    if (!c.before && sc) return fail('steps were logged for that day meanwhile');
    if (sc) {
      const id = c.before ? c.id : s((sc as Rec).id);
      await d.update(SESSIONS, id, { steps, loggedAt: now, updatedAt: now });
      return done({ kind: 'session_restore', id, fields: { steps: sc.steps }, expect: { steps } });
    }
    await d.set(SESSIONS, c.id, { type: 'steps', date, steps, loggedAt: now, updatedAt: now, createdAt: now, createdVia: 'claude' });
    return done({ kind: 'session_del', id: c.id });
  }
  if (c.kind === 'food_add') {
    const date = s(c.date), lines = arr(c.lines).map(s), nu = await nutritionFor(d, date);
    if (c.before && nu && nu.id === c.id && c.rating && acNorm(nu.dayRating) !== acNorm(before.dayRating)) return CHANGED;
    if (nu) {
      const prev = s(nu.foodDiary);
      const patch: Rec = { foodDiary: appendLines(prev, lines) };
      if (c.rating) patch.dayRating = c.rating;
      await d.update(SESSIONS, nu.id, patch);
      return done({ kind: 'session_restore', id: nu.id, fields: { foodDiary: prev, dayRating: nu.dayRating || null }, expect: patch });
    }
    await d.set(SESSIONS, c.id, {
      type: 'nutrition', date, notes: '', activityTime: '', createdAt: now, createdVia: 'claude',
      dayRating: c.rating || null, glutenFree: false, minimalProcessed: false, sufficientWater: false, waterAmount: '',
      foodDiary: lines.join('\n'), calories: null, glutenExposure: false, glutenSource: '', glutenTime: '', glutenConfidence: null, glutenNote: '',
      planMealLines: [], closed: false, closedAt: null,
    });
    return done({ kind: 'session_del', id: c.id });
  }
  if (c.kind === 'goal_value') {
    const g = await d.get(PRIORITIES, c.id);
    if (!g) return fail('that goal is gone');
    const date = s(c.date), vals0 = goalValues(g as unknown as GoalRec);
    const on = vals0.find((v) => v.date === date);
    if ((on ? Number(on.value) : null) !== (before.value == null ? null : Number(before.value))) return CHANGED;
    const values = vals0.filter((v) => v.date !== date).concat({ date, value: Number(c.value), note: null })
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(-GOAL_VALUES_MAX);
    await d.update(PRIORITIES, c.id, { values });
    return done({ kind: 'goal_values', id: c.id, values: arr(g.values).slice(), date, expect: c.value });
  }
  if (c.kind === 'day_note') {
    const plan = await d.get(PLANS, c.id), notes = s(plan && plan.dayNotes), next = appendLines(notes, [s(c.text)]);
    await setPlan(d, c.id, plan, { dayNotes: next });
    return done({ kind: 'plan_notes', date: c.id, was: notes, expect: next });
  }
  if (c.kind === 'intention') {
    const plan = await d.get(PLANS, c.id), mp = obj(plan && plan.morningPrime), cur = s(mp.intention);
    if (cur.trim() !== s(before.intention).trim()) return CHANGED;
    await setPlan(d, c.id, plan, { morningPrime: { ...mp, intention: s(c.text), updatedAt: now } });
    return done({ kind: 'intention', date: c.id, was: cur, expect: s(c.text) });
  }
  if (c.kind === 'comms_log') {
    const v = await d.get(CONVS, c.id);
    if (!v) return fail('that conversation is gone');
    const entry = { at: c.at, kind: c.logKind, text: c.text };
    await d.update(CONVS, c.id, { log: [...arr(v.log), entry].slice(-COMMS_LOG_MAX), lastActivityAt: now });
    return done({ kind: 'comms_unlog', id: c.id, at: c.at, text: c.text, last: v.lastActivityAt || null, lastSet: now });
  }
  if (c.kind === 'person_spoke') {
    const p = await d.get(PEOPLE, c.id), date = s(c.date);
    if (!p) return fail('they’re no longer on your list');
    if (arr(p.spoke).includes(date)) return fail('it’s already logged');
    await d.update(PEOPLE, c.id, { spoke: [...arr<string>(p.spoke), date].sort().slice(-60) });
    return done({ kind: 'person_unspoke', id: c.id, date });
  }
  if (c.kind === 'life_context') {
    if (await d.get(LIFE, c.id)) return fail('it’s already there');
    await d.set(LIFE, c.id, stripId(obj(c.after)));
    return done({ kind: 'lc_del', id: c.id });
  }
  if (c.kind === 'goal_create') {
    if (await d.get(PRIORITIES, c.id)) return fail('it’s already there');
    await d.set(PRIORITIES, c.id, stripId(obj(c.after)));
    return done({ kind: 'goal_del', id: c.id });
  }
  if (c.kind === 'goal_update') {
    const g = await d.get(PRIORITIES, c.id);
    if (!g) return fail('that goal is gone');
    const now0: Rec = { title: g.title, status: goalStatus(g as unknown as GoalRec), closedAt: g.closedAt || null };
    if (Object.keys(before).some((k) => acNorm(now0[k]) !== acNorm(before[k]))) return CHANGED;
    const patch = obj(c.patch);
    await d.update(PRIORITIES, c.id, patch);
    return done({ kind: 'goal_restore', id: c.id, fields: wasOf(g, patch), expect: patch });
  }
  if (c.kind === 'outcome_add') {
    const o = obj(c.outcome), w = await d.get(WEEKS, c.id), list = arr<Rec>(w && w.outcomes);
    if (list.some((x) => x.id === o.id)) return fail('it’s already there');
    const order = list.reduce((m, x) => Math.max(m, Number(x.order) || 0), 0) + 1;
    const outcomes = [...list, { result: null, note: null, order, ...o }];
    await upsert(d, WEEKS, c.id, w, w ? { outcomes, updatedAt: now } : { outcomes, updatedAt: now, createdAt: now });
    return done({ kind: 'outcome_del', ws: c.id, id: o.id });
  }
  if (c.kind === 'review_draft') {
    // into the review as a draft he edits; an approved review is never overwritten
    const area = s(c.area);
    if (!REVIEWS[area]) return fail('that review isn’t known');
    const w = await d.get(WEEKS, c.id);
    if (obj(obj(w && w.reviews)[area]).at) return fail('that review is already approved');
    const drafts = { ...obj(w && w.reviewDrafts) };
    const was = drafts[area] ? JSON.parse(JSON.stringify(drafts[area])) : null;
    drafts[area] = { ...obj(c.draft), draftedAt: now, by: 'claude' };
    await upsert(d, WEEKS, c.id, w, w ? { reviewDrafts: drafts, updatedAt: now } : { reviewDrafts: drafts, updatedAt: now, createdAt: now });
    return done({ kind: 'review_draft', ws: c.id, area, was });
  }
  if (c.kind === 'outcome_result') {
    const w = await d.get(WEEKS, c.id), list = arr<Rec>(w && w.outcomes), oc = list.find((x) => x.id === c.outcomeId);
    if (!w || !oc) return fail('that outcome is gone');
    if ((oc.result || null) !== (before.result || null)) return CHANGED;
    await d.update(WEEKS, c.id, { outcomes: list.map((x) => (x.id === oc.id ? { ...x, result: c.result || null } : x)), updatedAt: now });
    return done({ kind: 'outcome_result', ws: c.id, id: s(oc.id), was: oc.result || null, expect: c.result || null });
  }
  if (c.kind === 'conv_state') {
    const v = await d.get(CONVS, c.id);
    if (!v) return fail('that conversation is gone');
    if ((v.attentionState || 'needs_me') !== before.attentionState) return CHANGED;
    const patch = convStatePatch({ ...v, id: c.id } as unknown as Conversation, s(c.state), c.waitingOn == null ? null : s(c.waitingOn), c.followUp ? s(c.followUp) : null, now, env.today);
    await d.update(CONVS, c.id, patch);
    return done({ kind: 'conv_restore', id: c.id, expect: c.state,
      fields: { attentionState: v.attentionState || 'needs_me', waitingOn: v.waitingOn || null, nextFollowUpAt: v.nextFollowUpAt || null } });
  }
  return fail('Ledger doesn’t know this kind of change');
}

// Home, as whoever applies it, through Home's own writes (so Home's rules decide each one)
async function applyHome(c: Change, env: Env): Promise<Result> {
  const h = env.home;
  if (!h) return fail('Home isn’t available right now');
  const now = env.now();
  if (c.kind === 'home_request') {
    const to = s(c.assigneeUid);
    if (!h.memberActive(to)) return fail('they’re no longer at Home');
    const id = h.newId(), items = arr(c.items).map(s), date = c.date ? s(c.date) : null;
    const rec = newRequestDoc(h.homeId, h.me, { forUid: to, byUid: h.me, text: s(c.text), timing: date ? 'date' : 'none', date, shared: false, items }, now);
    await h.createRequest(id, rec, { timing: date ? 'date' : 'none', date, onBehalf: false }, items);
    return done({ kind: 'request_del', id });
  }
  if (c.kind === 'checklist_add') {
    const r = h.find(s(c.requestId));
    if (!r || r.deletedAt) return fail('it’s no longer there');
    if (!h.isListEditor(r)) return fail('you can’t change that list');
    const top = h.topOrder(r.id);
    const list = arr(c.items).map((t, i) => ({ id: h.newItemId(r.id), doc: itemDoc(h.me, s(t), top + i + 1, now) }));
    await h.addItems(r.id, list, !r.hasChecklist);
    return done({ kind: 'home_items', rid: r.id, ids: list.map((x) => x.id) });
  }
  if (c.kind === 'home_request_done' || c.kind === 'home_request_remove') {
    const r = h.find(s(c.requestId));
    if (!r || r.deletedAt) return fail('it’s no longer there');
    if (c.kind === 'home_request_remove') await h.remove(r); else await h.finish(r);
    return done({ kind: 'none' });
  }
  if (c.kind === 'daily_add') {
    const uid = s(c.uid), date = s(c.date);
    if (!h.dailyOn(uid)) return fail('their daily tasks are off');
    if (date < env.today) return fail('that day has gone');
    const rid = dailyId(uid, date), have = h.find(rid), top = have ? h.topOrder(rid) : 0;
    const list = arr(c.tasks).map((t, i) => ({ id: h.newItemId(rid), doc: itemDoc(h.me, s(t), top + i + 1, now) }));
    await h.dailyItems(rid, have ? null : dailyDoc(h.homeId, h.me, uid, date, now), list);
    return done({ kind: 'home_items', rid, ids: list.map((x) => x.id) });
  }
  if (c.kind === 'daily_repeat_add') {
    const uid = s(c.uid);
    if (!h.dailyOn(uid)) return fail('their daily tasks are off');
    const id = h.newRepeatId(uid);
    await h.setRepeat(uid, id, { text: c.text, schedule: c.schedule, starred: !!c.starred, createdByUid: h.me, createdAt: now, updatedAt: now, updatedByUid: h.me });
    return done({ kind: 'repeat_del', uid, id });
  }
  if (c.kind === 'daily_repeat_remove') {
    const uid = s(c.uid), id = s(c.id), bf = obj(c.before);
    await h.delRepeat(uid, id);
    return done({ kind: 'repeat_put', uid, id, doc: { text: bf.text, schedule: bf.schedule, starred: !!bf.starred, createdByUid: h.me, createdAt: now, updatedAt: now, updatedByUid: h.me } });
  }
  if (c.kind === 'home_meals' || c.kind === 'home_meal_cooks') {
    if (!h.admin) return fail('only Shaun and Abi plan the meals');
    const ws = s(c.week), cooks = c.kind === 'home_meal_cooks';
    const days = cooks ? cookDays(arr<Rec>(c.sets).map((x) => ({ day: s(x.day), slot: s(x.slot), cook: x.cook }))) : mealDays(arr<Rec>(c.sets));
    const back = arr<Rec>(c.sets).map((x) => (cooks ? { day: x.day, slot: x.slot, cook: x.before || '' } : { day: x.day, pid: x.pid, slot: x.slot, text: x.before || '' }));
    const cur = h.mealsDoc(ws);
    await h.mealsWrite(ws, !!cur, h.mealsPeople(ws), c.people && !cur ? { days, people: c.people } : { days });
    return done({ kind: cooks ? 'meals_cooks' : 'meals_sets', week: ws, sets: back });
  }
  if (c.kind === 'home_hours') {
    if (!h.admin) return fail('only Shaun and Abi change working hours');
    const uid = s(c.uid), id = h.homeId + '_' + uid;
    if (!h.memberActive(uid)) return fail('they’re no longer at Home');
    const cur = await env.docs.get(HOURS, id), bf = obj(c.before);
    await env.docs.set(HOURS, id, hoursRecord(cur, h.homeId, uid, c.weekly ? obj(c.weekly) : null, obj(c.days), env.today, h.me, now));
    return done({ kind: 'hours_back', id, uid, exists: !!cur, weekly: c.weekly ? obj(bf.weekly) : null, days: obj(bf.days) });
  }
  if (c.kind === 'home_meal_people') {
    if (!h.admin) return fail('only Shaun and Abi plan the meals');
    const weeks = arr(c.weeks).map(s);
    for (let i = 0; i < weeks.length; i++) {
      const cur = h.mealsDoc(weeks[i]);
      if (!i || cur) await h.mealsWrite(weeks[i], !!cur, h.mealsPeople(weeks[i]), { people: c.people });
    }
    return done({ kind: 'meals_people', weeks, people: c.before });
  }
  if (c.kind === 'checklist_edit') {
    const r = h.find(s(c.requestId));
    if (!r || r.deletedAt) return fail('it’s no longer there');
    if (!h.isListEditor(r)) return fail('you can’t change that list');
    const ops: ListOp[] = [], back: Rec[] = [];
    arr<Rec>(c.edits).forEach((e) => {
      const iid = s(e.itemId), bf = obj(e.before);
      if (e.action === 'remove') { ops.push({ id: iid, del: true }); back.push({ id: iid, put: itemDoc(h.me, s(bf.text), Date.now() / 1000, now, !!bf.done) }); return; }
      const up: Rec = { updatedByUid: h.me, updatedAt: now };
      if (e.action === 'rename') up.text = e.text;
      else { const dn = e.action === 'tick'; up.done = dn; up.doneByUid = dn ? h.me : null; up.doneAt = dn ? now : null; }
      ops.push({ id: iid, update: up });
      back.push({ id: iid, text: bf.text, done: bf.done });
    });
    await h.listBatch(r.id, ops);
    return done({ kind: 'list_back', rid: r.id, items: back });
  }
  if (c.kind === 'recurring_status' || c.kind === 'recurring_end') {
    const t = h.template(s(c.id));
    if (!t || t.status === 'ended') return fail('it’s no longer running');
    if (!(t.createdByUid === h.me || h.admin)) return fail('you can’t change that one');
    const prev = t.status || 'active';
    await h.templateStatus(t.id, s(c.status));
    return done(c.status === 'ended' ? { kind: 'none' } : { kind: 'recur_status', id: t.id, status: prev });
  }
  return fail('Ledger doesn’t know this kind of change');
}

// the meals' days patch from Claude's sets (or Undo's): a slot's text for a person, or the day's note
function mealDays(sets: Rec[]): Rec {
  const days: Record<string, Rec> = {};
  sets.forEach((x) => {
    const day = s(x.day), d = (days[day] = days[day] || {});
    if (x.slot === 'note') d.note = x.text;
    else { const meals = (d.meals = obj(d.meals)) as Record<string, Rec>; meals[s(x.pid)] = { ...obj(meals[s(x.pid)]), [s(x.slot)]: x.text }; }
  });
  return days;
}
function cookDays(sets: { day: string; slot: string; cook: unknown }[]): Rec {
  const days: Record<string, { cooks: Rec }> = {};
  sets.forEach((x) => { (days[x.day] = days[x.day] || { cooks: {} }).cooks[x.slot] = x.cook; });
  return days;
}

// Undo, newest first: how many were left as they are (changed since, or can't be undone)
export async function undoAll(undos: Undo[], env: Env): Promise<number> {
  let kept = 0;
  for (const u of undos.slice().reverse()) {
    let r: boolean;
    try { r = await undoOne(u, env); } catch { r = false; }
    if (!r) kept++;
  }
  return kept;
}

async function undoOne(u: Undo, env: Env): Promise<boolean> {
  const d = env.docs, now = env.now(), id = s(u.id), expect = obj(u.expect), fields = obj(u.fields);
  switch (u.kind) {
    case 'remove':
      if (!(await d.get(ACTIONS, id))) return false;
      await d.del(ACTIONS, id); return true;
    case 'recreate':
      if (!(await d.get(ACTIONS, id))) await d.set(ACTIONS, id, stripId(obj(u.record)));
      return true;
    case 'restore': {
      const cur = await d.get(ACTIONS, id);
      if (!stillAfter(cur, expect)) return false;
      await env.saveAction(id, fields, actionTimelineEvents(cur as Partial<Action>, { ...cur, ...fields } as Partial<Action>));
      const ml = obj(u.matterLog), m = ml.matterId ? await d.get(MATTERS, s(ml.matterId)) : null;
      if (m) await d.update(MATTERS, s(ml.matterId), { log: arr<Rec>(m.log).filter((l) => l.at !== ml.at) });
      return true;
    }
    case 'meals': {
      const plan = await d.get(PLANS, s(u.date)), ids = arr(u.ids);
      if (plan) await d.update(PLANS, s(u.date), { meals: planMeals(plan as { meals?: unknown[] }, s(u.date)).filter((m) => !ids.includes(m.id)) });
      return true;
    }
    case 'home_items': if (!env.home) return false; await env.home.deleteItems(s(u.rid), arr<string>(u.ids)); return true;
    case 'request_del': {
      const r = env.home && env.home.find(id);
      if (!r || !env.home) return false;
      await env.home.remove(r); return true;
    }
    case 'repeat_del': if (!env.home) return false; await env.home.delRepeat(s(u.uid), id); return true;
    case 'repeat_put': if (!env.home) return false; await env.home.setRepeat(s(u.uid), id, obj(u.doc)); return true;
    case 'meals_sets':
    case 'meals_cooks': {
      const h = env.home;
      if (!h) return false;
      const ws = s(u.week), sets = arr<Rec>(u.sets);
      const days = u.kind === 'meals_cooks' ? cookDays(sets.map((x) => ({ day: s(x.day), slot: s(x.slot), cook: x.cook }))) : mealDays(sets);
      await h.mealsWrite(ws, !!h.mealsDoc(ws), h.mealsPeople(ws), { days }); return true;
    }
    case 'hours_back': {
      const h = env.home;
      if (!h) return false;
      const id = s(u.id), cur = await env.docs.get(HOURS, id);
      if (!u.exists) { if (cur) await env.docs.del(HOURS, id); return true; }
      if (!cur) return false;
      await env.docs.set(HOURS, id, hoursRecord(cur, h.homeId, s(u.uid), u.weekly ? obj(u.weekly) : null, obj(u.days), env.today, h.me, env.now()));
      return true;
    }
    case 'meals_people': {
      const h = env.home;
      if (!h) return false;
      for (const ws of arr(u.weeks).map(s)) if (h.mealsDoc(ws)) await h.mealsWrite(ws, true, h.mealsPeople(ws), { people: u.people });
      return true;
    }
    case 'list_back': {
      const h = env.home;
      if (!h) return false;
      const ops: ListOp[] = arr<Rec>(u.items).map((x) => (x.put
        ? { id: s(x.id), put: obj(x.put) }
        : { id: s(x.id), update: { text: x.text, done: x.done, doneByUid: x.done ? h.me : null, doneAt: x.done ? now : null, updatedByUid: h.me, updatedAt: now } }));
      await h.listBatch(s(u.rid), ops); return true;
    }
    case 'recur_status': {
      const t = env.home && env.home.template(id);
      if (!t || !env.home || t.status === 'ended') return false;
      await env.home.templateStatus(id, s(u.status)); return true;
    }
    case 'none': return false;
    // records
    case 'plan_fields': {
      const p = await d.get(PLANS, s(u.date));
      if (!acUnchanged(p || {}, expect)) return false;
      await setPlan(d, s(u.date), p, fields); return true;
    }
    case 'presets_fields': await upsert(d, META, 'presets', await d.get(META, 'presets'), fields); return true;
    case 'remind_fields': await upsert(d, META, 'reminders', await d.get(META, 'reminders'), { ...fields, updatedAt: now }); return true;
    case 'rec_remove': {
      const coll = AREA_COLL[s(u.area)];
      if (!(await d.get(coll, id))) return false;
      await d.del(coll, id); return true;
    }
    case 'rec_put': {
      const coll = AREA_COLL[s(u.area)];
      if (!(await d.get(coll, id))) await d.set(coll, id, stripId(obj(u.record)));
      return true;
    }
    case 'rec_fields': {
      const coll = AREA_COLL[s(u.area)], cur = await d.get(coll, id);
      if (!cur || !acUnchanged(cur, expect)) return false;
      await d.update(coll, id, fields); return true;
    }
    // logs and the rest
    case 'session_del': {
      await d.del(SESSIONS, id);
      const pu = obj(u.plan), pl = pu.date ? await d.get(PLANS, s(pu.date)) : null;
      if (pl) {
        const td = { ...obj(pl.trainingDetails) };
        if (pu.was) td[s(pu.type)] = pu.was; else delete td[s(pu.type)];
        await d.update(PLANS, s(pu.date), { trainingDetails: td });
      }
      return true;
    }
    case 'session_put':
      if (await d.get(SESSIONS, id)) return false;
      await d.set(SESSIONS, id, stripId(obj(u.record))); return true;
    case 'session_restore': {
      const s0 = await d.get(SESSIONS, id);
      if (!s0 || Object.keys(expect).some((k) => JSON.stringify(acNorm(s0[k])) !== JSON.stringify(acNorm(expect[k])))) return false;
      await d.update(SESSIONS, id, fields); return true;
    }
    case 'goal_values': {
      const g = await d.get(PRIORITIES, id), on = g && goalValues(g as unknown as GoalRec).find((v) => v.date === u.date);
      if (!on || Number(on.value) !== Number(u.expect)) return false;
      await d.update(PRIORITIES, id, { values: arr(u.values) }); return true;
    }
    case 'plan_notes': {
      const p = await d.get(PLANS, s(u.date));
      if (s(p && p.dayNotes) !== s(u.expect)) return false;
      await setPlan(d, s(u.date), p, { dayNotes: s(u.was) }); return true;
    }
    case 'intention': {
      const p = await d.get(PLANS, s(u.date)), mp = obj(p && p.morningPrime);
      if (s(mp.intention) !== s(u.expect)) return false;
      await setPlan(d, s(u.date), p, { morningPrime: { ...mp, intention: s(u.was), updatedAt: now } }); return true;
    }
    case 'comms_unlog': {
      const v = await d.get(CONVS, id);
      if (!v) return false;
      const patch: Rec = { log: arr<Rec>(v.log).filter((l) => !(l.at === u.at && l.text === u.text)) };
      if (v.lastActivityAt === u.lastSet) patch.lastActivityAt = u.last;
      await d.update(CONVS, id, patch); return true;
    }
    case 'lc_del': await d.del(LIFE, id); return true;
    case 'person_unspoke': {
      const p = await d.get(PEOPLE, id);
      if (!p || !arr(p.spoke).includes(u.date)) return false;
      await d.update(PEOPLE, id, { spoke: arr(p.spoke).filter((x) => x !== u.date) }); return true;
    }
    case 'goal_del': await d.del(PRIORITIES, id); return true;
    case 'goal_restore': {
      const g = await d.get(PRIORITIES, id);
      if (!g || Object.keys(expect).some((k) => acNorm(g[k]) !== acNorm(expect[k]))) return false;
      await d.update(PRIORITIES, id, fields); return true;
    }
    case 'outcome_del': {
      const w = await d.get(WEEKS, s(u.ws)), list = arr<Rec>(w && w.outcomes);
      if (!list.some((x) => x.id === u.id)) return false;
      await d.update(WEEKS, s(u.ws), { outcomes: list.filter((x) => x.id !== u.id), updatedAt: now }); return true;
    }
    case 'review_draft': {
      const area = s(u.area), w = await d.get(WEEKS, s(u.ws));
      if (!w || obj(obj(w.reviews)[area]).at) return false;
      const drafts = { ...obj(w.reviewDrafts) };
      if (u.was) drafts[area] = u.was; else delete drafts[area];
      await d.update(WEEKS, s(u.ws), { reviewDrafts: drafts, updatedAt: now }); return true;
    }
    case 'outcome_result': {
      const w = await d.get(WEEKS, s(u.ws)), list = arr<Rec>(w && w.outcomes), o = list.find((x) => x.id === u.id);
      if (!o || (o.result || null) !== u.expect) return false;
      await d.update(WEEKS, s(u.ws), { outcomes: list.map((x) => (x.id === u.id ? { ...x, result: u.was } : x)), updatedAt: now }); return true;
    }
    case 'conv_restore': {
      const v = await d.get(CONVS, id);
      if (!v || (v.attentionState || 'needs_me') !== u.expect) return false;
      await d.update(CONVS, id, fields); return true;
    }
  }
  return false;
}

// the proposal's own record (acRecord): applied, part-applied, cancelled or undone
export async function recordProposal(docs: Docs, id: string, fields: Rec, nowIso: string): Promise<void> {
  if (!id) return;
  try { await docs.update(PROPOSALS, id, { updatedAt: nowIso, ...fields }); } catch { /* as on the web: a note, not the change */ }
}
