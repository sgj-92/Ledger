// Ask Claude (index.html openAskClaudeSheet and its helpers; docs/CLAUDE_ASSISTANT.md).
// Claude reads the Ledger on Ledger's server and answers with a proposal; this file holds
// the pure parts: each change in words (acChangeView), how an answer splits into what is
// made at once and what waits for an OK (acSend), the card's and toast's wording, and the
// "still as Claude saw it" checks that every apply makes (acSame, acUnchanged).

import { categoryOf } from './actions';
import { ATTENTION_LABEL } from './comms';
import { LOG_KIND_LABEL } from './commsCentre';
import { fmtDuration, relativeDayLabel, timeRangeLabel } from './dates';
import { fmtMeasure, GOAL_AREA_LABEL } from './goals';
import { Schedule, scheduleLabel } from './home';
import { fmtSteps, LC_CATEGORIES, quarterLabel, TYPE_LABEL } from './me';
import { relativeWeekLabel, StartsOn } from './plan';
import { EXEC_LABEL } from './sheet';
import { CARB_LEVEL_LABEL, exSummary, Exercise } from './training';

export type Rec = Record<string, unknown>;
// one change as the server sends it: n (its number in the proposal), kind, the record's id,
// auto (made at once, with Undo) and whatever that kind carries (before, after, patch …)
export interface Change { n: number; kind: string; id: string; auto?: boolean; collection?: string; area?: string; before?: Rec | null; after?: Rec | null; patch?: Rec | null; [k: string]: unknown }
export interface Proposal { id: string; summary: string; changes: Change[] }
export interface Reply { threadId?: string; reply?: string; proposal?: Proposal | null; error?: string }

// ---- "still as Claude saw it" ----
export const acNorm = (v: unknown) => (v === undefined || v === '' ? null : v);
export function acEmpty(v: unknown): boolean {
  return v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as object).length);
}
export function acSame(a: unknown, b: unknown): boolean { return (acEmpty(a) && acEmpty(b)) || JSON.stringify(a) === JSON.stringify(b); }
export function acUnchanged(cur: Rec, before: Rec | null | undefined): boolean {
  return Object.keys(before || {}).every((k) => acSame(cur[k], (before as Rec)[k]));
}
// the fields an Action change looks at: a removal by what it is, a change by what it changes
export function actionWatch(c: Change): string[] {
  return c.kind === 'action_delete' ? ['title', 'date', 'status', 'time'] : Object.keys(c.patch || {});
}
export function actionStill(cur: Rec, c: Change): boolean {
  const b = c.before || {};
  return actionWatch(c).every((k) => acSame(acNorm(cur[k]), acNorm(b[k])));
}
export function sessionWatch(c: Change): string[] {
  return c.kind === 'session_delete' ? ['date', 'type', 'weightKg', 'steps', 'durationMin'] : Object.keys(c.patch || {});
}
export function sessionStill(cur: Rec, c: Change): boolean {
  const b = c.before || {};
  return sessionWatch(c).every((k) => JSON.stringify(acNorm(cur[k])) === JSON.stringify(acNorm(b[k])));
}
// the fields a change replaces, as they were (null for none), for Undo
export function wasOf(cur: Rec, patch: Rec): Rec {
  const was: Rec = {};
  Object.keys(patch).forEach((k) => { was[k] = cur[k] === undefined ? null : cur[k]; });
  return was;
}
// Undo puts a record back only while the fields still hold what the change wrote
export function stillAfter(cur: Rec | null, expect: Rec): boolean {
  return !!cur && Object.keys(expect).every((k) => acSame(acNorm(cur[k]), acNorm(expect[k])));
}

// a day's Food Plan from Claude is its meals' words: each meal that stays keeps its ticks
export interface PlanMeal { id: string; text: string; completed: boolean; completedAt: string | null; nutritionEntryId: string | null }
export function acPlanMeals(have: PlanMeal[], words: string[], makeId: () => string): PlanMeal[] {
  const left = have.slice();
  return words.map((w) => {
    const i = left.findIndex((m) => (m.text || '') === w);
    if (i > -1) return left.splice(i, 1)[0];
    return { id: makeId(), text: w, completed: false, completedAt: null, nutritionEntryId: null };
  });
}
// two lines of a diary, the new under the old
export const appendLines = (prev: string, lines: string[]) => (prev.trim() ? prev.replace(/\s+$/, '') + '\n' : '') + lines.join('\n');

// ---- an answer: what is made now, and what waits (acSend) ----
export function splitProposal(p: Proposal): { autos: Change[]; rest: Change[]; autoSummary: string; restSummary: string } {
  const autos = p.changes.filter((c) => c.auto);
  const rest = p.changes.filter((c) => !c.auto);
  return {
    autos, rest,
    autoSummary: rest.length ? (autos.length === 1 ? '1 change made' : autos.length + ' changes made') : p.summary,
    restSummary: autos.length ? (rest.length === 1 ? 'This one waits for you' : 'These ' + rest.length + ' wait for you') : p.summary,
  };
}
export type CardState = 'open' | 'applied' | 'held' | 'undone' | 'replaced' | 'cancelled';
export function headLabel(state: CardState, auto: boolean): string {
  if (auto && state === 'applied') return 'Done';
  return ({ applied: 'Applied', held: 'Not applied', undone: 'Undone', replaced: 'Replaced', cancelled: 'Cancelled' } as Record<string, string>)[state] || 'Needs your OK';
}
export function warnLine(changes: Change[], look: Look): string {
  const removes = changes.filter((c) => changeView(c, look).danger).length;
  return [removes ? (removes === 1 ? 'Removes or ends 1 thing.' : 'Removes or ends ' + removes + ' things.') : '',
    changes.length > 10 ? 'Changes ' + changes.length + ' records.' : ''].filter(Boolean).join(' ');
}
export const applyLabel = (n: number, total: number) => (n === total ? 'Apply' : 'Apply ' + n + ' of ' + total);
export function applyToast(n: number, held: number, auto: boolean): string {
  const h = held ? (held === 1 ? '1 held back' : held + ' held back') : '';
  if (!n) return 'Nothing applied · ' + h;
  return (n === 1 ? (auto ? '1 change made' : '1 change applied') : n + (auto ? ' changes made' : ' changes applied')) + (h ? ' · ' + h : '');
}
export const undoToast = (kept: number) => (kept ? 'Undone · ' + kept + ' left as they are (changed since, or can’t be undone)' : 'Undone');
// the proposal's record: all of it applied, or part (one answer may be applied in two goes)
export const appliedStatus = (applied: number, total: number) => (applied === total ? 'applied' : 'partial');

// what the server answered, or what went wrong (acSend)
export function replyError(ok: boolean, body: Reply | null): string | null {
  if (ok) return null;
  return (body && typeof body.error === 'string' && body.error) || 'Claude couldn’t be reached. Try again.';
}
export const OFFLINE = 'Claude couldn’t be reached. Check your connection and try again.';

// the Friday/Sunday review drafted by Claude (reviewWithClaude)
export const REVIEWS: Record<string, { title: string; label: string }> = {
  business: { title: 'Friday review', label: 'Business' },
  personal: { title: 'Sunday review', label: 'Personal' },
};
export function reviewDraftMessage(area: string, ws: string): string {
  const R = REVIEWS[area] || REVIEWS.business, t = R.title.toLowerCase(), l = R.label.toLowerCase();
  return 'Draft my ' + t + ' (' + l + ') for the week starting ' + ws + '. Read the week and my ' + l + ' goals, then propose the review draft, a result for any outcome still open, next week’s ' + l + ' outcomes, and what to do with stale Actions.';
}
export const backLabel = (area: string) => 'Back to the ' + (REVIEWS[area] || REVIEWS.business).title.toLowerCase();

// ---- a change, in words (acChangeView) ----
// look: today, the week's first day, and names Ledger knows (an S&J record, a goal, a matter …)
export interface Look { today: string; startsOn?: StartsOn; me?: string; name?: (kind: 'sj' | 'goal' | 'matter' | 'conversation', id: string) => string | null }
export interface View { verb: string; title: string; lines: string[]; danger: boolean }

const s = (v: unknown) => (v == null ? '' : String(v));
const n = (v: unknown) => Number(v) || 0;
const arr = <T = unknown>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const obj = (v: unknown): Rec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {});
const ARROW = ' → ';
const catLabel = (k: unknown) => (categoryOf(s(k) || null) || { label: 'Other' }).label;
const RATING: Record<string, string> = { good: 'On track', neutral: 'Neutral', 'off-track': 'Off track' };
const RESULT: Record<string, string> = { done: 'Done', partly: 'Partly', not: 'Not this week' };
const ROUTINE_SECTION_LABEL: Record<string, string> = { plan: 'Plan', move: 'Move', windDown: 'Evening Wind-down' };
const MEAL_COOK_OTHER: Record<string, string> = { out: 'Eating out', takeaway: 'Takeaway' };
const exLine = (e: Partial<Exercise>) => s(e.name) + (exSummary(e) ? ' ' + exSummary(e) : '');

export function changeView(c: Change, look: Look): View {
  const day = (d: unknown) => (d ? relativeDayLabel(s(d), look.today) : 'no day');
  const name = (k: 'sj' | 'goal' | 'matter' | 'conversation', id: unknown, fall: string) => (look.name && id ? look.name(k, s(id)) : null) || fall;
  const lines: string[] = [];
  let verb = 'Change', title = '', danger = false;
  if (c.kind === 'action_create') {
    const a = obj(c.after);
    verb = 'Add'; title = s(a.title);
    lines.push([day(a.date), s(a.time), a.durationMin ? fmtDuration(n(a.durationMin)) : '', catLabel(a.category), a.isKeyTask ? 'Key task' : ''].filter(Boolean).join(' · '));
  } else if (c.kind === 'action_update') {
    const b = obj(c.before), pt = obj(c.patch), keys = Object.keys(pt);
    title = s(b.title);
    if (keys.length === 1 && keys[0] === 'date') verb = 'Move';
    else if (keys.length === 1 && keys[0] === 'status') verb = pt.status === 'completed' ? 'Tick off' : 'Reopen';
    if ('title' in pt) lines.push('Title: ' + s(b.title) + ARROW + s(pt.title));
    if ('date' in pt) lines.push(day(b.date) + ARROW + day(pt.date));
    if ('time' in pt) lines.push('Time: ' + (s(acNorm(b.time)) || 'none') + ARROW + (s(pt.time) || 'none'));
    if ('durationMin' in pt) lines.push('Length: ' + (b.durationMin ? fmtDuration(n(b.durationMin)) : 'none') + ARROW + (pt.durationMin ? fmtDuration(n(pt.durationMin)) : 'none'));
    if ('category' in pt) lines.push(catLabel(b.category) + ARROW + catLabel(pt.category));
    if ('isKeyTask' in pt) lines.push(pt.isKeyTask ? 'Make it a key task' : 'No longer a key task');
    if ('status' in pt && keys.length > 1) lines.push(pt.status === 'completed' ? 'Tick it off' : 'Reopen it');
    if ('why' in pt) lines.push('Why it matters: ' + (s(pt.why) || 'cleared'));
    if ('checklist' in pt) lines.push('Checklist: ' + (arr<Rec>(pt.checklist).map((x) => (x.done ? '✓ ' : '') + s(x.text)).join(', ') || 'cleared'));
    if ('remindAt' in pt) lines.push('Reminder: ' + (s(pt.remindAt) || 'none'));
    if ('execState' in pt) lines.push('State: ' + (EXEC_LABEL[s(pt.execState)] || s(pt.execState)) + (pt.statusContext ? ' · ' + s(pt.statusContext) : ''));
    if ('sj' in pt && !('clientId' in pt) && !('teamId' in pt)) lines.push(pt.sj ? 'Mark as S&J' : 'Not S&J');
    if ('clientId' in pt) lines.push('Client: ' + (pt.clientId ? name('sj', pt.clientId, 'S&J') : 'none'));
    if ('teamId' in pt) lines.push('With: ' + (pt.teamId ? name('sj', pt.teamId, 'S&J') : 'nobody'));
    if ('priorityId' in pt) lines.push('Goal: ' + (pt.priorityId ? name('goal', pt.priorityId, 'a goal') : 'none'));
    if ('matterId' in pt) lines.push('Matter: ' + (pt.matterId ? name('matter', pt.matterId, 'a matter') : 'none'));
    if ('conversationId' in pt) lines.push('Conversation: ' + (pt.conversationId ? name('conversation', pt.conversationId, 'a conversation') : 'none'));
  } else if (c.kind === 'action_delete') {
    const d0 = obj(c.before);
    verb = 'Remove'; title = s(d0.title); danger = true;
    lines.push(day(d0.date) + (d0.status === 'completed' ? ' · done' : ''));
  } else if (c.kind === 'plan_meals_add') {
    verb = 'Add meals'; title = day(c.id);
    arr(c.add).forEach((m) => lines.push(s(m)));
  } else if (c.kind === 'daily_add') {
    verb = 'Add to'; title = s(c.name) + '’s ' + day(c.date);
    arr(c.tasks).forEach((t) => lines.push(s(t)));
  } else if (c.kind === 'daily_repeat_add') {
    verb = 'Repeat'; title = s(c.text);
    lines.push([s(c.name), scheduleLabel(c.schedule as Schedule | undefined), c.starred ? 'Priority' : ''].filter(Boolean).join(' · '));
  } else if (c.kind === 'daily_repeat_remove') {
    verb = 'Stop repeating'; title = s(obj(c.before).text); danger = true;
    lines.push([s(c.name), scheduleLabel(obj(c.before).schedule as Schedule | undefined)].filter(Boolean).join(' · '));
  } else if (c.kind === 'home_request') {
    verb = 'Ask'; title = s(c.text);
    lines.push('For ' + (look.me && c.assigneeUid === look.me ? 'you' : s(c.name)) + (c.date ? ' · ' + day(c.date) : ''));
    arr(c.items).forEach((t) => lines.push('• ' + s(t)));
  } else if (c.kind === 'checklist_add') {
    verb = 'Add to'; title = s(obj(c.before).text);
    arr(c.items).forEach((t) => lines.push('• ' + s(t)));
  } else if (/^record_/.test(c.kind)) {
    return recordView(c, day, name);
  } else if (/^(home_hours|home_meals|home_meal_people|home_meal_cooks|checklist_edit|home_request_done|home_request_remove|recurring_status|recurring_end)$/.test(c.kind)) {
    return homeMoreView(c, day);
  } else if (/^(session_create|session_update|session_delete|steps_set|food_add|goal_value|day_note|intention|comms_log|person_spoke|life_context|goal_create|goal_update|outcome_add|outcome_result|review_draft|conv_state)$/.test(c.kind)) {
    return ledgerView(c, day, look);
  }
  return { verb, title, lines: lines.filter((l) => l !== ''), danger };
}

const AREA_LABEL: Record<string, string> = { sj: 'S&J', conversations: 'Conversation', matters: 'Matter', people: 'Person', challenges: 'Challenge', plan: 'Plan', settings: 'Settings', reminders: 'Reminders' };
const FIELD_LABEL: Record<string, string> = {
  name: 'Name', title: 'Title', kind: 'Kind', detail: 'Detail', notes: 'Notes', status: 'Status', category: 'Category', attentionState: 'State',
  waitingOn: 'Waiting on', nextFollowUpAt: 'Follow up', summary: 'Summary', matterId: 'Matter', sjId: 'S&J', channel: 'Channel', participants: 'People',
  area: 'Area', priorityId: 'Goal', everyDays: 'Every', note: 'Note', paused: 'Paused', startDate: 'Starts', endDate: 'Ends', restDay: 'Rest day',
  trainingTypes: 'Training', trainingDetails: 'Training details', carbLevel: 'Nutrition Plan', fasting: 'Fasting', carbByAccountable: 'TBD by aCcountable',
  meals: 'Food Plan', focusBlock: 'Focus block', actionOrder: 'Flow order', dayNotes: 'Day Notes', routines: 'Routines', targetWeightKg: 'Target weight',
  weekStartsOn: 'Week starts', trainingTarget: 'Training target', sweepChannels: 'Sweep channels', items: 'Reminders', nudges: 'Nudges',
};
type NameFn = (k: 'sj' | 'goal' | 'matter' | 'conversation', id: unknown, fall: string) => string;
export function valText(k: string, v: unknown, day: (d: unknown) => string, name: NameFn): string {
  if (k === 'nudges' && v == null) return 'on';
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return 'none';
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  if (k === 'nextFollowUpAt' || k === 'startDate' || k === 'endDate') return day(v);
  if (k === 'attentionState') return ATTENTION_LABEL[s(v)] || s(v);
  if (k === 'carbLevel') return CARB_LEVEL_LABEL[s(v)] || s(v);
  if (k === 'everyDays') return s(v) + (v === 1 ? ' day' : ' days');
  if (k === 'trainingTypes') return arr(v).map((t) => TYPE_LABEL[s(t)] || s(t)).join(', ');
  if (k === 'meals') return arr(v).map((m) => (typeof m === 'string' ? m : s(obj(m).text))).join(', ');
  if (k === 'focusBlock') return timeRangeLabel(s(obj(v).time), n(obj(v).durationMin));
  if (k === 'actionOrder') return arr(v).length + ' in order';
  if (k === 'items') return arr(v).length + (arr(v).length === 1 ? ' reminder' : ' reminders');
  if (k === 'routines') {
    const r = obj(v);
    return Object.keys(r).map((sec) => (ROUTINE_SECTION_LABEL[sec] || sec) + ': ' + arr<Rec>(r[sec]).filter((x) => x.enabled !== false).map((x) => s(x.label)).join(', ')).join('; ');
  }
  if (k === 'participants') return arr<Rec>(v).map((x) => s(x.name)).join(', ');
  if (k === 'matterId') return name('matter', v, 'a matter');
  if (k === 'sjId') return name('sj', v, 'S&J');
  if (k === 'priorityId') return name('goal', v, 'a goal');
  if (typeof v === 'object') return Array.isArray(v) ? v.length + ' items' : 'changed';
  return s(v).replace(/\n/g, '; ').slice(0, 160);
}
function recordView(c: Change, day: (d: unknown) => string, name: NameFn): View {
  const lines: string[] = [], area = AREA_LABEL[s(c.area)] || s(c.area), a = obj(c.after);
  if (c.kind === 'record_create') {
    Object.keys(a).forEach((k) => {
      if (FIELD_LABEL[k] && k !== 'title' && k !== 'name' && k !== 'log' && k !== 'participants' && !acEmpty(a[k])) lines.push(FIELD_LABEL[k] + ': ' + valText(k, a[k], day, name));
    });
    return { verb: 'Add', title: area + ' · ' + s(a.title || a.name), lines, danger: false };
  }
  if (c.kind === 'record_delete') return { verb: 'Remove', title: area + ' · ' + s(c.label), lines: [], danger: true };
  const pt = obj(c.patch), b = obj(c.before);
  Object.keys(pt).forEach((k) => lines.push((FIELD_LABEL[k] || k) + ': ' + valText(k, b[k], day, name) + ARROW + valText(k, pt[k], day, name)));
  const tail = c.area === 'plan' ? ' · ' + day(c.id) : (c.area === 'settings' || c.area === 'reminders' ? '' : ' · ' + s(c.label));
  return { verb: 'Change', title: area + tail, lines, danger: false };
}
function homeMoreView(c: Change, day: (d: unknown) => string): View {
  const lines: string[] = [];
  const SL: Record<string, string> = { b: 'Breakfast', l: 'Lunch', d: 'Dinner', note: 'Note' };
  const DN: Record<string, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
  if (c.kind === 'home_meals') {
    arr<Rec>(c.sets).forEach((x) => lines.push(DN[s(x.day)] + ' ' + (SL[s(x.slot)] || '').toLowerCase() + (x.name ? ' · ' + s(x.name) : '') + ': ' + (s(x.text) || 'cleared')));
    return { verb: 'Meals', title: 'Week of ' + day(c.week), lines, danger: false };
  }
  if (c.kind === 'home_meal_cooks') {
    const names = obj(c.names);
    arr<Rec>(c.sets).forEach((x) => {
      const who = !x.cook ? 'nobody' : (MEAL_COOK_OTHER[s(x.cook)] || s(names[s(x.cook)]) || 'someone');
      lines.push(DN[s(x.day)] + ' ' + (SL[s(x.slot)] || '').toLowerCase() + ': ' + who);
    });
    if (c.notifies) lines.push('They’ll be told that morning');
    return { verb: 'Cooking', title: 'Week of ' + day(c.week), lines, danger: false };
  }
  if (c.kind === 'home_hours') {
    const hm = (x: unknown) => { const o = obj(x); return o.start ? s(o.start) + '–' + s(o.end) : 'off'; };
    const wk = obj(c.weekly), was = obj(obj(c.before).weekly);
    if (c.weekly) Object.keys(DN).forEach((d) => { if (hm(wk[d]) !== hm(was[d])) lines.push('Usually ' + DN[d] + ': ' + hm(wk[d])); });
    const ds = obj(c.days);
    Object.keys(ds).sort().forEach((d) => {
      const x = ds[d] == null ? null : obj(ds[d]);
      lines.push(day(d) + ': ' + (!x ? 'back to usual' : x.off ? 'off' : s(x.start) + '–' + s(x.end)) + (x && x.note ? ' (' + s(x.note) + ')' : ''));
    });
    return { verb: 'Hours', title: s(c.name), lines, danger: false };
  }
  if (c.kind === 'home_meal_people') {
    return { verb: 'Meals for', title: arr<Rec>(c.people).map((p) => s(p.name)).join(', '), lines: ['Was: ' + arr<Rec>(c.before).map((p) => s(p.name)).join(', ')], danger: false };
  }
  if (c.kind === 'checklist_edit') {
    const ACT: Record<string, string> = { tick: 'Tick', untick: 'Untick', rename: 'Rename', remove: 'Remove' };
    const edits = arr<Rec>(c.edits);
    edits.forEach((e) => lines.push(ACT[s(e.action)] + ': ' + s(obj(e.before).text) + (e.action === 'rename' ? ARROW + s(e.text) : '')));
    return { verb: 'Change', title: s(c.title), lines, danger: edits.some((e) => e.action === 'remove') };
  }
  if (c.kind === 'home_request_done') return { verb: 'Mark done', title: s(obj(c.before).text), lines: c.notifies ? ['They’ll be told'] : [], danger: false };
  if (c.kind === 'home_request_remove') return { verb: 'Remove', title: s(obj(c.before).text), lines: [], danger: true };
  return {
    verb: c.kind === 'recurring_end' ? 'End' : (c.status === 'paused' ? 'Pause' : 'Resume'), title: s(obj(c.before).text),
    lines: c.kind === 'recurring_end' ? ['It stops for good'] : [], danger: c.kind === 'recurring_end',
  };
}
function ledgerView(c: Change, day: (d: unknown) => string, look: Look): View {
  const lines: string[] = [], a = obj(c.after), b = obj(c.before);
  let verb = 'Log', title = '';
  const week = (ws: string) => relativeWeekLabel(ws, look.today, look.startsOn || 'monday');
  if (c.kind === 'session_create') {
    title = TYPE_LABEL[s(a.type)] || s(a.type);
    if (a.type === 'weight') lines.push(s(a.weightKg) + ' kg · ' + day(a.date));
    else {
      const PADEL: Record<string, string> = { match: 'Match', tournament: 'Tournament', social: 'Social', training: 'Training' };
      lines.push([day(a.date), s(a.activityTime), a.durationMin ? fmtDuration(n(a.durationMin)) : '', s(a.venue),
        a.type === 'cardio' ? [s(a.cardioType), a.distance ? s(a.distance) + ' ' + (s(a.distanceUnit) || 'km') : ''].filter(Boolean).join(' ') : '',
        a.type === 'padel' ? PADEL[s(a.padelType)] || '' : '', s(a.focus)].filter(Boolean).join(' · '));
      if (a.className) lines.push('Class: ' + s(a.className));
      else if (a.workoutType) lines.push('Workout: ' + s(a.workoutType));
      arr<Partial<Exercise>>(a.exercises).forEach((e) => lines.push(exLine(e)));
      if (a.outline) lines.push(s(a.outline));
      if (a.notes) lines.push(s(a.notes));
    }
  } else if (c.kind === 'session_update' || c.kind === 'session_delete') {
    const pt = obj(c.patch);
    title = (TYPE_LABEL[s(b.type)] || 'Record') + ' · ' + day(b.date);
    if (c.kind === 'session_delete') {
      verb = 'Remove';
      lines.push(b.type === 'weight' ? s(b.weightKg) + ' kg' : b.type === 'steps' ? fmtSteps(n(b.steps)) + ' steps'
        : [s(b.activityTime), b.durationMin ? fmtDuration(n(b.durationMin)) : '', s(b.venue)].filter(Boolean).join(' · '));
    } else {
      verb = 'Correct';
      const LBL: Record<string, string> = { date: 'Day', activityTime: 'Time', durationMin: 'Length', venue: 'Where', distance: 'Distance', weightKg: 'Weight', steps: 'Steps', foodDiary: 'Food diary', dayRating: 'The day', notes: 'Notes' };
      Object.keys(pt).forEach((k) => {
        if (k === 'exercises') { lines.push('Exercises' + ARROW + arr<Partial<Exercise>>(pt.exercises).map(exLine).join(', ')); return; }
        const f = (v: unknown) => (v == null || v === '' ? 'none' : k === 'date' ? day(v) : k === 'durationMin' ? fmtDuration(n(v)) : k === 'steps' ? fmtSteps(n(v)) : k === 'weightKg' ? s(v) + ' kg' : s(v).replace(/\n/g, '; '));
        lines.push((LBL[k] || k) + ': ' + f(b[k]) + ARROW + f(pt[k]));
      });
    }
  } else if (c.kind === 'steps_set') {
    title = 'Steps'; if (c.before) verb = 'Change';
    lines.push((c.before ? fmtSteps(n(b.steps)) + ARROW : '') + fmtSteps(n(c.steps)) + ' · ' + day(c.date));
  } else if (c.kind === 'food_add') {
    title = 'Food · ' + day(c.date);
    arr(c.lines).forEach((l) => lines.push(s(l)));
    if (c.rating) lines.push('The day: ' + (b.dayRating && b.dayRating !== c.rating ? RATING[s(b.dayRating)] + ARROW : '') + RATING[s(c.rating)]);
  } else if (c.kind === 'goal_value') {
    title = s(c.title);
    const unit = c.unit == null ? null : s(c.unit);
    lines.push((b.value != null ? fmtMeasure(n(b.value), unit) + ARROW : '') + fmtMeasure(n(c.value), unit) + ' · ' + day(c.date));
    if (b.value != null) verb = 'Change';
  } else if (c.kind === 'day_note') {
    verb = 'Add a note'; title = day(c.id); lines.push(s(c.text));
  } else if (c.kind === 'intention') {
    verb = 'Intention'; title = day(c.id);
    lines.push(b.intention ? s(b.intention) + ARROW + s(c.text) : s(c.text));
  } else if (c.kind === 'comms_log') {
    title = s(c.name); lines.push((LOG_KIND_LABEL[s(c.logKind)] || 'Note') + ': ' + s(c.text));
  } else if (c.kind === 'person_spoke') {
    title = s(c.name); lines.push('Spoke · ' + day(c.date));
  } else if (c.kind === 'life_context') {
    const cat = LC_CATEGORIES.find((x) => x.key === a.category);
    title = cat ? cat.label : 'Life context';
    lines.push(day(a.startDate) + (a.endDate && a.endDate !== a.startDate ? ' – ' + day(a.endDate) : (a.endDate ? '' : ' · ongoing')));
    if (a.note) lines.push(s(a.note));
  } else if (c.kind === 'goal_create') {
    verb = 'New goal'; title = s(a.title);
    const par = a.parentId && look.name ? look.name('goal', s(a.parentId)) : null;
    lines.push([GOAL_AREA_LABEL[s(a.area)], a.horizon === 'quarter' && a.period ? quarterLabel(s(a.period), look.today) : 'This year', par ? 'Part of ' + par : ''].filter(Boolean).join(' · '));
    const m = obj(a.measure);
    if (a.measure) lines.push((m.start != null ? fmtMeasure(n(m.start), m.unit == null ? null : s(m.unit)) + ARROW : 'Target ') + fmtMeasure(n(m.target), m.unit == null ? null : s(m.unit)));
    if (a.why) lines.push(s(a.why));
  } else if (c.kind === 'goal_update') {
    const pt = obj(c.patch);
    title = s(c.title);
    verb = pt.status === 'achieved' ? 'Mark achieved' : pt.status === 'dropped' ? 'Drop goal' : pt.status === 'active' ? 'Reopen goal' : 'Change goal';
    if ('title' in pt) lines.push(s(b.title) + ARROW + s(pt.title));
  } else if (c.kind === 'outcome_add') {
    const o = obj(c.outcome);
    verb = 'New outcome'; title = s(o.text);
    lines.push([week(s(c.id)), s(c.goal) || GOAL_AREA_LABEL[s(o.area)]].filter(Boolean).join(' · '));
  } else if (c.kind === 'review_draft') {
    verb = 'Draft'; title = (REVIEWS[s(c.area)] ? REVIEWS[s(c.area)].title : 'Weekly review') + ' · ' + week(s(c.id));
    const dr = obj(c.draft);
    ([['', dr.summary], ['Wins: ', dr.wins], ['Didn’t move: ', dr.misses], ['Patterns: ', dr.patterns], ['Next week: ', dr.next]] as [string, unknown][]).forEach(([k, v]) => {
      if (v) lines.push(k + s(v));
    });
  } else if (c.kind === 'outcome_result') {
    verb = 'Outcome'; title = s(c.text);
    lines.push((RESULT[s(b.result)] || 'Open') + ARROW + (RESULT[s(c.result)] || 'Open'));
  } else if (c.kind === 'conv_state') {
    verb = 'Change'; title = s(c.name);
    lines.push((ATTENTION_LABEL[s(b.attentionState)] || 'Needs me') + ARROW + (ATTENTION_LABEL[s(c.state)] || s(c.state)) +
      (c.waitingOn ? ' · ' + s(c.waitingOn) : '') + (c.followUp ? ' · follow up ' + day(c.followUp) : ''));
  }
  return { verb, title, lines: lines.filter(Boolean), danger: c.kind === 'session_delete' || (c.kind === 'goal_update' && obj(c.patch).status === 'dropped') };
}
