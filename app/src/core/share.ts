// Sharing the day (index.html snapshotData, shareCandidates, shareProjection, publishShare,
// the partner side of openSnapshotSheet, and buildDailyHandoff for Claude).
//
// Partner Sharing is a projection: display fields rebuilt from the private records and written
// to the shared namespace (ledger_shared_snapshots), published on purpose. What the partner sees
// is exactly what these rules choose, the web's own: the sections chosen, the categories chosen,
// done-only when asked, rows switched off left out, a partner's own request never shown twice.
// Day Notes, Communications and anything not chosen stay private.
import type { Action, Plan, Presets, RoutineItem } from './types';
import { actionTime, CATEGORIES, sortByOrderHint } from './actions';
import { addDays, hhmm, longDayLabel, timeRangeLabel } from './dates';
import { DAY_RATING_LABEL, dailySteps, fmtSteps, lcAreasLabel, lcCategoryLabel, lcSpanLabel, LifeContext, lifeContextFor, Sess, sessionDetailText, TRAINING_TYPES, TYPE_LABEL } from './me';
import { CzChallenge, CzData, challengeStepsTarget, challengeTaskMet, challengeTaskProgress, challengeTasksOn, czWeekOf, czWeeklyOnDate, czWeeklyProgress, czWeeklyStatus, czWeeklyUnit } from './challenges';
import { challengeState } from './progress';
import { primeState } from './prime';
import { editableRoutine } from './primeRoutine';
import { planMeals } from './meals';
import { nutritionPlanLabel, nutritionPlanValue } from './training';
import { diaryLinesOf } from './nutrition';
import { dayNotesOf } from './dayNotes';
import { dayFlowItems } from './flow';
import { convStateLine } from './comms';
import { byTimeDesc, Conv, convFollowUpDue, convIsActive, convIsWaiting, convTitle, MatterRec, openFirst } from './commsCentre';

// ---- the sections a share can hold ----
export const SNAP_SECTIONS: { key: string; label: string }[] = [
  { key: 'challenge', label: 'Challenge' },
  { key: 'routines', label: 'Morning Prime & Wind-down' },
  { key: 'intention', label: 'Intention' },
  { key: 'keyTasks', label: 'Key tasks' },
  { key: 'actions', label: 'Actions' },
  { key: 'training', label: 'Training' },
  { key: 'nutritionPlan', label: 'Nutrition Plan' },
  { key: 'foodPlan', label: 'Food Plan' },
  { key: 'foodDiary', label: 'Food Diary' },
  { key: 'steps', label: 'Steps' },
  { key: 'weight', label: 'Weight' },
];
export const SHARE_WEEK_SECTIONS = ['keyTasks', 'actions', 'training'];
export interface SharePreset { id: string; name: string; sections?: string[]; actionsMode?: string; actionCategories?: string[] | null; offTasks?: string[]; builtIn?: boolean; [k: string]: unknown }
export const SHARE_DEFAULT_PRESET: SharePreset = { id: 'partner-default', name: 'Shared view', sections: ['keyTasks', 'actions', 'training'],
  actionsMode: 'all', actionCategories: ['family', 'personal'], builtIn: true };
const SNAP_HF = ['training', 'nutritionPlan', 'foodPlan', 'foodDiary', 'steps', 'weight'];
export const SNAP_BUILTIN: SharePreset[] = [
  { id: 'hf', name: 'Health & fitness', sections: SNAP_HF, actionsMode: 'done', builtIn: true },
  { id: 'day', name: 'Whole day', sections: SNAP_SECTIONS.map((s) => s.key), actionsMode: 'all', builtIn: true },
];
export function snapUserPresets(presets: Presets | null): SharePreset[] {
  const l = presets && Array.isArray(presets.shareTemplates) ? (presets.shareTemplates as SharePreset[]) : [];
  return l.filter((p) => p && p.id && p.name);
}
export function snapPresetById(presets: Presets | null, id: string | null | undefined): SharePreset | null {
  return SNAP_BUILTIN.concat(snapUserPresets(presets)).find((p) => p.id === id) || (id === SHARE_DEFAULT_PRESET.id ? SHARE_DEFAULT_PRESET : null);
}

// ---- categories (QUICK_CAPTURE_CATEGORIES) ----
const CAT_KEYS = CATEGORIES.map((c) => c.key);
export const actionCategoryKey = (c: Action) => (c.category && CAT_KEYS.includes(c.category) ? c.category : '__other__');
export const categoryLabel = (k: string) => { const c = CATEGORIES.find((x) => x.key === k); return c ? c.label : 'Other'; };
export const categoryOrder = (k: string) => { const i = CAT_KEYS.indexOf(k); return i === -1 ? CAT_KEYS.length : i; };

// ---- the world a share is built from ----
export interface DayRec { draft?: boolean; caughtUpAt?: string | null; closedAt?: string | null; updatedAt?: string | null; status?: string | null; windDown?: { completedAt?: string | null; checks?: Record<string, unknown> }; [k: string]: unknown }
export interface ShareWorld {
  today: string;
  presets: Presets | null;
  plans: Record<string, Plan | null | undefined>;      // the days asked for, and the day after the last
  days: Record<string, DayRec | undefined>;             // ledger_day_status by date
  sessions: Sess[];                                     // the days' sessions (photos included)
  actions: Action[];                                    // every Action loaded (the days', and where moved ones went)
  challenge: CzChallenge | null;                        // the one challenge shown (activeChallenge)
  cz: CzData | null;
}

export interface SnapItem { id: string; text: string; value?: string; state?: 'done' | 'open'; key?: boolean; cat?: string; fromPartner?: boolean }
export interface SnapSection { summary: string; items?: SnapItem[]; text?: string; value?: string; target?: string; met?: boolean; title?: string; day?: string; pct?: number; rating?: string }
export type SnapData = Record<string, SnapSection>;

const plural = (n: number, w: string) => n + ' ' + w + (n === 1 ? '' : 's');
const stampOf = (x: Sess) => String(x.updatedAt || x.loggedAt || x.createdAt || '');
const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const d0 = (ds: string) => new Date(ds + 'T00:00:00');
export const shortWeekdayOf = (ds: string) => DOW_SHORT[d0(ds).getDay()];

// a time of day as the device writes it ("09:30")
export function niceActivityTime(t: string | null | undefined): string {
  if (!t) return '';
  try {
    const [h, m] = t.split(':').map(Number);
    const d = new Date(); d.setHours(h, m, 0, 0);
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch { return ''; }
}
function timeOfIso(iso: string): string {
  try { return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}
// Morning Prime's "Done · 07:12" (mpTimeLabel)
const mpTimeLabel = (iso: string) => timeOfIso(iso);

// ---- Evening Wind-down's state (windDownState): the two checks, then the routine's own ticks ----
export function dayReviewedAt(rec: DayRec | undefined): string | null {
  if (!rec || rec.draft) return (rec && rec.windDown && rec.windDown.completedAt) || null;
  return rec.caughtUpAt || (rec.windDown && rec.windDown.completedAt) || (rec.status ? (rec.closedAt || rec.updatedAt || 'yes') : null);
}
export function windDownSnap(w: ShareWorld, ds: string): { total: number; resolved: number; completedAt: string | null } {
  const items: RoutineItem[] = editableRoutine('windDown', w.presets).filter((it) => it.enabled !== false);
  const rec = w.days[ds];
  const checks = (rec && rec.windDown && rec.windDown.checks) || {};
  const done = items.filter((it) => !!checks[it.id]).length;
  const reviewedAt = dayReviewedAt(rec);
  const tmr = w.plans[addDays(ds, 1)];
  const nChecks = (reviewedAt ? 1 : 0) + (tmr && tmr.planReviewedAt ? 1 : 0);
  const total = items.length + 2, resolved = done + nChecks;
  const complete = resolved === total;
  const wdAt = rec && rec.windDown && rec.windDown.completedAt;
  return { total, resolved, completedAt: wdAt || (complete ? (reviewedAt === 'yes' ? null : reviewedAt) : null) };
}

function snapActionItem(x: Action): SnapItem {
  return { id: 'a:' + x.id, text: x.title, state: x.status === 'completed' ? 'done' : 'open', key: !!x.isKeyTask,
    cat: actionCategoryKey(x), fromPartner: x.sourceType === 'partner_request' };
}

// Everything the day holds that a share can show, section by section (snapshotData)
export function snapshotData(w: ShareWorld, ds: string): SnapData {
  const out: SnapData = {};
  const plan = w.plans[ds] || null;
  const daySess = w.sessions.filter((s) => s.date === ds);
  const c = w.challenge, d = w.cz;
  if (c && d && ds >= String(c.startDate) && ds <= String(c.endDate)) {
    const st = challengeState(c, ds);
    const tasks = ds <= w.today ? challengeTasksOn(d, c, ds) : [];
    const met = tasks.filter((t) => challengeTaskMet(d, c, t, ds)).length;
    const wk = czWeekOf(c, ds);
    out.challenge = {
      title: String(c.title || ''), day: st.label, pct: st.pct,
      summary: tasks.length ? met + ' of ' + tasks.length + ' done' : st.label,
      items: tasks.map((t): SnapItem => ({ id: 'ct:' + t.id, text: String(t.title || ''), value: challengeTaskProgress(d, c, t, ds), state: challengeTaskMet(d, c, t, ds) ? 'done' : 'open' }))
        .concat((ds <= w.today ? czWeeklyOnDate(c, ds) : []).map((t): SnapItem => ({
          id: 'cw:' + t.id, text: String(t.title || '') + ' · week ' + wk, value: czWeeklyProgress(d, c, t, wk, true) + ' ' + czWeeklyUnit(t),
          state: czWeeklyStatus(d, c, t, wk).met ? 'done' : 'open',
        }))),
    };
  }
  const prime = primeState(w.presets, {
    plan, actions: w.actions, dateStr: ds,
    weighedIn: daySess.some((s) => s.type === 'weight'), bodyPhoto: daySess.some((s) => s.type === 'photo'),
  });
  const primeItems = prime.plan.items.concat(prime.move.items);
  const primeResolved = primeItems.filter((x) => x.done || x.skipped).length;
  const wds = windDownSnap(w, ds);
  const r: SnapItem[] = [];
  if (prime.total) r.push({ id: 'rt:mp', text: 'Morning Prime', state: prime.completedAt ? 'done' : 'open',
    value: prime.completedAt ? 'Done · ' + mpTimeLabel(prime.completedAt) : primeResolved + ' of ' + prime.total });
  if (wds.total) r.push({ id: 'rt:wd', text: 'Evening Wind-down', state: wds.completedAt ? 'done' : 'open',
    value: wds.completedAt ? 'Done · ' + mpTimeLabel(wds.completedAt) : wds.resolved + ' of ' + wds.total });
  if (r.length) out.routines = { items: r, summary: r.filter((x) => x.state === 'done').length + ' of ' + r.length + ' done' };
  const intention = String((plan && plan.morningPrime && plan.morningPrime.intention) || '').trim();
  if (intention) out.intention = { text: intention, summary: '' };
  const acts = sortByOrderHint(w.actions.filter((x) => x.date === ds && x.category !== 'roadblock'), plan ? plan.actionOrder : undefined);
  const keys = acts.filter((x) => x.isKeyTask);
  if (keys.length) out.keyTasks = { summary: keys.filter((x) => x.status === 'completed').length + ' of ' + keys.length + ' done', items: keys.map(snapActionItem) };
  if (acts.length) out.actions = { summary: acts.filter((x) => x.status === 'completed').length + ' of ' + acts.length + ' complete', items: acts.map(snapActionItem) };
  // training: what was recorded, then anything planned that was not
  const recorded = daySess.filter((s) => TRAINING_TYPES.includes(s.type));
  const tr: SnapItem[] = recorded.map((s) => {
    const det = sessionDetailText(s, w.sessions);
    return { id: 's:' + s.id, text: TYPE_LABEL[s.type] || s.type, value: det === 'Session logged' ? '' : det, state: 'done' };
  });
  const types = recorded.map((s) => s.type);
  if (plan && !plan.restDay) (plan.trainingTypes || []).forEach((t) => {
    if (!types.includes(t)) tr.push({ id: 'pt:' + t, text: TYPE_LABEL[t] || t, value: 'Planned', state: 'open' });
  });
  if (plan && plan.restDay && !tr.length) tr.push({ id: 'rest', text: 'Rest day', value: '', state: 'done' });
  if (tr.length) out.training = { items: tr, summary: recorded.length ? plural(recorded.length, 'session') : 'Planned' };
  const nut = plan as unknown as { fasting?: boolean; carbLevel?: string | null } | null;
  if (nutritionPlanValue(nut || {})) out.nutritionPlan = { value: nutritionPlanLabel(nut || {}), summary: nutritionPlanLabel(nut || {}) };
  const meals = planMeals(plan, ds).filter((m) => (m.text || '').trim());
  if (meals.length) out.foodPlan = { summary: meals.filter((m) => m.completed).length + ' of ' + meals.length + ' eaten',
    items: meals.map((m) => ({ id: 'm:' + m.id, text: m.text, state: m.completed ? 'done' : 'open' } as SnapItem)) };
  const nrec = daySess.find((s) => s.type === 'nutrition') || null;
  const lines = diaryLinesOf(nrec);
  if (lines.length) {
    const rating = nrec && nrec.dayRating ? DAY_RATING_LABEL[String(nrec.dayRating)] || '' : '';
    out.foodDiary = { summary: plural(lines.length, 'item') + (rating ? ' · ' + rating : ''), rating, items: lines.map((l, i) => ({ id: 'fd:' + i, text: l })) };
  }
  const stp = dailySteps(daySess)[ds];
  if (stp) {
    const tgt = d ? challengeStepsTarget(d, c, ds) : null, n = parseInt(String(stp.steps), 10);
    out.steps = { value: fmtSteps(n), target: tgt ? fmtSteps(tgt) : '', met: !!(tgt && n >= tgt), summary: fmtSteps(n) + (tgt ? ' / ' + fmtSteps(tgt) : '') };
  }
  // the day's weight: a weigh-in first, else a strength session's bodyweight; the latest logged
  let best: { kg: number; rank: number; s: Sess } | null = null;
  daySess.forEach((x) => {
    const kg = x.type === 'weight' ? parseFloat(String(x.weightKg)) : x.type === 'resistance' ? parseFloat(String(x.bodyweight)) : NaN;
    if (!(kg > 0)) return;
    const rank = x.type === 'weight' ? 2 : 1;
    if (!best || rank > best.rank || (rank === best.rank && stampOf(x) > stampOf(best.s))) best = { kg, rank, s: x };
  });
  if (best) { const v = (Math.round((best as { kg: number }).kg * 10) / 10).toFixed(1) + ' kg'; out.weight = { value: v, summary: v }; }
  return out;
}

// ---- what is chosen: sections, done-only, categories, rows switched off ----
export interface Sel { sections: Record<string, boolean>; actionsMode: string; off: Record<string, boolean>; cats: Record<string, boolean> | null }
export interface StoredSel { sections?: string[]; actionsMode?: string; off?: string[]; cats?: string[] | null }
export function selFromPreset(p: SharePreset): Sel {
  const sel: Sel = { sections: {}, actionsMode: p.actionsMode || 'done', off: {}, cats: null };
  (p.sections || []).forEach((k) => { sel.sections[k] = true; });
  (p.offTasks || []).forEach((id) => { sel.off['ct:' + id] = true; });
  if (p.actionCategories) { sel.cats = {}; p.actionCategories.forEach((k) => { sel.cats![k] = true; }); }
  return sel;
}
export function catList(sel: Sel): string[] | null { return sel.cats ? Object.keys(sel.cats).filter((k) => sel.cats![k]).sort() : null; }
export function selToStored(sel: Sel): StoredSel {
  return {
    sections: Object.keys(sel.sections).filter((k) => sel.sections[k]),
    actionsMode: sel.actionsMode || 'all',
    off: Object.keys(sel.off).filter((k) => sel.off[k]),
    cats: catList(sel),
  };
}
export function selFromStored(st: StoredSel): Sel {
  const sel: Sel = { sections: {}, actionsMode: st.actionsMode || 'all', off: {}, cats: null };
  (st.sections || []).forEach((k) => { sel.sections[k] = true; });
  (st.off || []).forEach((k) => { sel.off[k] = true; });
  if (st.cats) { sel.cats = {}; st.cats.forEach((k) => { sel.cats![k] = true; }); }
  return sel;
}
// turning one category off from "every category" leaves the rest chosen
export function toggleCat(sel: Sel, k: string, all: string[]): Sel {
  const cats = sel.cats ? { ...sel.cats } : Object.fromEntries(all.map((x) => [x, true]));
  cats[k] = !cats[k];
  return { ...sel, cats };
}

// ---- the projection ----
export interface ShareItem { publicId: string; section: string; type: string; title: string; meta: string; category: string; date: string | null; status: string; isKeyTask: boolean; sourceLabel: string; sourceId: string | null }
export interface SharedSnap { id: string; ownerUid?: string; partnerUid?: string; periodType?: string; periodKey?: string; periodEnd?: string; sections?: { key: string; label: string }[]; items?: ShareItem[]; publishedAt?: string; updatedAt?: string; [k: string]: unknown }
export interface Cand { id: string; type: string; title: string; meta: string; status: string; date: string | null; isKeyTask: boolean; category: string; sourceId: string | null; off: boolean }
export interface CandSection { key: string; label: string; items: Cand[] }

const shareActionStatus = (c: Action) => (c.status === 'completed' ? 'done' : c.status === 'partial' ? 'in_progress' : 'planned');
export function shareSectionLabel(k: string): string {
  if (k === 'keyTasks') return 'Key outcomes';
  const s = SNAP_SECTIONS.find((x) => x.key === k);
  return s ? s.label : k;
}
export function weekDates(start: string): string[] { return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(start, i)); }

// Every row the partner would see for a day or a week (shareCandidates). Rows switched off stay
// (off: true) so the review can switch them back on. prev: what is already published, so an
// Action moved off the day or week says where it went.
export function shareCandidates(w: ShareWorld, periodType: string, periodKey: string, sel: Sel, prev: SharedSnap | null): CandSection[] {
  const week = periodType === 'week';
  const dates = week ? weekDates(periodKey) : [periodKey];
  const order = week ? SHARE_WEEK_SECTIONS : SNAP_SECTIONS.map((s) => s.key);
  const byKey: Record<string, CandSection> = {};
  const seen: Record<string, boolean> = {};
  const keyOn = !!sel.sections.keyTasks;
  const sec = (key: string, label: string) => byKey[key] || (byKey[key] = { key, label, items: [] });
  const push = (s: CandSection, it: Partial<Cand> & { id: string }) => {
    seen[it.id] = true;
    s.items.push({ type: 'item', meta: '', status: 'note', date: null, isKeyTask: false, category: '', sourceId: null, title: '', ...it, off: !!sel.off[it.id] });
  };
  const dayTag = (dd: string) => (week ? shortWeekdayOf(dd) : '');
  const stateOf = (st?: string) => (st === 'done' ? 'done' : st === 'open' ? 'planned' : 'note');
  const joinMeta = (...a: (string | undefined)[]) => a.filter((x) => !!x).join(' · ');
  dates.forEach((dd) => {
    const data = snapshotData(w, dd);
    const rid = (id: string) => (week ? dd + '|' + id : id);
    order.forEach((k) => {
      if (!sel.sections[k] || !data[k]) return;
      const D = data[k];
      if (k === 'keyTasks' || k === 'actions') {
        (D.items || []).forEach((it) => {
          const c = w.actions.find((x) => 'a:' + x.id === it.id);
          if (!c || seen[it.id]) return;
          if (k === 'actions') {
            if (keyOn && it.key) return;
            if (it.fromPartner) return;      // a request is shown to the partner as theirs, not twice
            if (sel.cats && !sel.cats[it.cat || '']) return;
            if (sel.actionsMode !== 'all' && it.state !== 'done') return;
          }
          const t = actionTime(c);
          push(k === 'keyTasks' ? sec('keyTasks', 'Key outcomes') : sec('cat:' + it.cat, categoryLabel(it.cat || '')), {
            id: it.id, type: 'action', title: c.title, meta: joinMeta(dayTag(dd), t ? niceActivityTime(t) : ''),
            status: shareActionStatus(c), date: dd, isKeyTask: !!c.isKeyTask, category: categoryLabel(it.cat || ''), sourceId: it.id,
          });
        });
        return;
      }
      const s = sec(k, shareSectionLabel(k));
      if (k === 'intention') push(s, { id: rid('intention'), type: 'note', title: D.text || '', meta: dayTag(dd), date: dd });
      else if (k === 'nutritionPlan') push(s, { id: rid('nutritionPlan'), type: 'note', title: D.value || '', meta: dayTag(dd), date: dd });
      else if (k === 'steps') push(s, { id: rid('steps'), type: 'stat', title: D.value + ' steps', meta: joinMeta(dayTag(dd), D.target ? 'Target ' + D.target : ''), status: D.met ? 'done' : 'note', date: dd });
      else if (k === 'weight') push(s, { id: rid('weight'), type: 'stat', title: D.value || '', meta: dayTag(dd), date: dd });
      else if (k === 'challenge') {
        push(s, { id: rid('challenge'), type: 'challenge', title: D.title || '', meta: joinMeta(dayTag(dd), D.day), date: dd });
        (D.items || []).forEach((it) => push(s, { id: rid(it.id), type: 'task', title: it.text, meta: it.value || '', status: stateOf(it.state), date: dd }));
      } else (D.items || []).forEach((it) => {
        push(s, { id: rid(it.id), type: k === 'training' ? 'training' : k === 'routines' ? 'routine' : 'item',
          title: it.text, meta: joinMeta(dayTag(dd), it.value), status: k === 'foodDiary' ? 'note' : stateOf(it.state), date: dd });
      });
    });
  });
  // an Action that was shared here and has since moved to another day
  const prevLabels: Record<string, string> = {};
  ((prev && prev.sections) || []).forEach((s) => { prevLabels[s.key] = s.label; });
  ((prev && prev.items) || []).forEach((p) => {
    if (!p.sourceId || p.sourceId.indexOf('a:') !== 0 || seen[p.sourceId]) return;
    const c = w.actions.find((x) => 'a:' + x.id === p.sourceId);
    if (!c || dates.includes(c.date)) return;
    push(sec(p.section, prevLabels[p.section] || p.category || 'Actions'), {
      id: p.sourceId, type: 'action', title: c.title, meta: 'Moved to ' + shortDay(c.date),
      status: c.status === 'completed' ? 'done' : 'moved', date: c.date, category: p.category || '', sourceId: p.sourceId,
    });
  });
  const out: CandSection[] = [];
  order.forEach((k) => {
    if (k === 'actions') {
      Object.keys(byKey).filter((x) => x.indexOf('cat:') === 0)
        .sort((a, b) => categoryOrder(a.slice(4)) - categoryOrder(b.slice(4)))
        .forEach((x) => out.push(byKey[x]));
    } else if (byKey[k]) out.push(byKey[k]);
  });
  return out.filter((s) => s.items.length);
}
const MON_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function shortDay(ds: string): string { const d = d0(ds); return DOW_SHORT[d.getDay()] + ' ' + d.getDate() + ' ' + MON_SHORT[d.getMonth()]; }

function allOn(periodType: string): Sel {
  const sel: Sel = { sections: {}, actionsMode: 'all', off: {}, cats: null };
  (periodType === 'week' ? SHARE_WEEK_SECTIONS : SNAP_SECTIONS.map((s) => s.key)).forEach((k) => { sel.sections[k] = true; });
  return sel;
}
// the sections there is anything to share in, for the Include chips
export function shareAvailable(w: ShareWorld, periodType: string, periodKey: string): string[] {
  const out: string[] = [];
  shareCandidates(w, periodType, periodKey, allOn(periodType), null).forEach((s) => {
    const k = s.key.indexOf('cat:') === 0 ? 'actions' : s.key;
    if (!out.includes(k)) out.push(k);
  });
  // an Action that is only a key task still makes Actions worth offering
  if (out.includes('keyTasks') && !out.includes('actions')) out.push('actions');
  // in the web's order of sections
  const order = periodType === 'week' ? SHARE_WEEK_SECTIONS : SNAP_SECTIONS.map((s) => s.key);
  return order.filter((k) => out.includes(k));
}
export function shareCatsAvailable(w: ShareWorld, periodType: string, periodKey: string): string[] {
  const sel = allOn(periodType); sel.sections.keyTasks = false;
  return shareCandidates(w, periodType, periodKey, sel, null).filter((s) => s.key.indexOf('cat:') === 0).map((s) => s.key.slice(4));
}
// the category chips: what the day (or week) has, plus whatever is chosen, in Quick capture's order
export function catChips(sel: Sel, present: string[]): string[] {
  const keys = present.slice();
  (catList(sel) || []).forEach((k) => { if (!keys.includes(k)) keys.push(k); });
  return keys.sort((a, b) => categoryOrder(a) - categoryOrder(b));
}

export function sharePublicId(id: string): string {
  let h = 5381;
  for (let i = 0; i < id.length; i++) h = ((h << 5) + h + id.charCodeAt(i)) | 0;
  return 'p' + (h >>> 0).toString(36);
}
// the share-safe document body: display fields only
export function shareProjection(w: ShareWorld, periodType: string, periodKey: string, sel: Sel, prev: SharedSnap | null): { sections: { key: string; label: string }[]; items: ShareItem[] } {
  const sections: { key: string; label: string }[] = [], items: ShareItem[] = [];
  shareCandidates(w, periodType, periodKey, sel, prev).forEach((s) => {
    const kept = s.items.filter((it) => !it.off);
    if (!kept.length) return;
    sections.push({ key: s.key, label: s.label });
    kept.forEach((it) => {
      items.push({ publicId: sharePublicId(it.id), section: s.key, type: it.type, title: String(it.title || ''),
        meta: it.meta || '', category: it.category || '', date: it.date || null, status: it.status,
        isKeyTask: !!it.isKeyTask, sourceLabel: '', sourceId: it.sourceId || null });
    });
  });
  return { sections, items };
}
export function shareTitle(periodType: string, key: string): string {
  const d = d0(key);
  return periodType === 'week' ? 'Week of ' + d.getDate() + ' ' + MONTHS[d.getMonth()] : longDayLabel(key);
}

// ---- membership and the publication ----
export interface ShareMember { id: string; ownerUid: string; partnerUid: string; displayName?: string; ownerName?: string; active?: boolean; presetId?: string | null; checkpointWeekday?: string | null; reviewWeekday?: string | null }
export interface Publication { partnerUid: string; periodType: string; periodKey: string; periodEnd: string; presetId: string | null; sel: StoredSel; checkpointDate: string | null; reviewDate: string | null; publishedAt: string }
export interface SharingMeta { publications?: Record<string, Publication>; [k: string]: unknown }

export const shareMemberOf = (list: ShareMember[]) => list.find((m) => m.active) || list[0] || null;
export const partnerName = (m: ShareMember | null) => (m && m.displayName) || 'your partner';
export const shareSnapId = (m: ShareMember, periodType: string, periodKey: string) => m.ownerUid + '_' + m.partnerUid + '_' + periodType + '_' + periodKey;
export const sharePresetFor = (presets: Presets | null, m: ShareMember | null) => (m && m.presetId && snapPresetById(presets, m.presetId)) || SHARE_DEFAULT_PRESET;

const WEEKDAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
function weekDayIn(start: string, weekday: string): string {
  const dates = weekDates(start), dow = WEEKDAY_KEYS.indexOf(weekday);
  return dates.find((dd) => d0(dd).getDay() === dow) || dates[0];
}
export function weekRhythmDefaults(m: ShareMember | null, start: string): { checkpointDate: string; reviewDate: string } {
  return {
    checkpointDate: weekDayIn(start, (m && m.checkpointWeekday) || 'wednesday'),
    reviewDate: m && m.reviewWeekday ? weekDayIn(start, m.reviewWeekday) : weekDates(start)[6],
  };
}

export interface PublishInput { member: ShareMember; periodType: string; periodKey: string; sel: Sel; presetId: string | null; checkpointDate: string | null; reviewDate: string | null }
// The shared document and the private record of what it was chosen to include (publishShare)
export function publication(w: ShareWorld, o: PublishInput, prev: SharedSnap | null, meta: SharingMeta | null, nowIso: string): { id: string; doc: Record<string, unknown>; meta: SharingMeta } {
  const m = o.member, id = shareSnapId(m, o.periodType, o.periodKey);
  const proj = shareProjection(w, o.periodType, o.periodKey, o.sel, prev);
  const end = o.periodType === 'week' ? addDays(o.periodKey, 6) : o.periodKey;
  const doc = {
    ownerUid: m.ownerUid, partnerUid: m.partnerUid, ownerName: m.ownerName || '',
    periodType: o.periodType, periodKey: o.periodKey, periodStart: o.periodKey, periodEnd: end,
    title: shareTitle(o.periodType, o.periodKey), sections: proj.sections, items: proj.items,
    checkpointDate: o.checkpointDate || null, reviewDate: o.reviewDate || null,
    publishedAt: (prev && prev.publishedAt) || nowIso, updatedAt: nowIso,
  };
  const pubs = { ...((meta && meta.publications) || {}) };
  pubs[id] = { partnerUid: m.partnerUid, periodType: o.periodType, periodKey: o.periodKey, periodEnd: end,
    presetId: o.presetId || null, sel: selToStored(o.sel),
    checkpointDate: doc.checkpointDate, reviewDate: doc.reviewDate, publishedAt: doc.publishedAt };
  return { id, doc, meta: { ...(meta || {}), publications: pubs, updatedAt: nowIso } };
}
export function withoutPublication(meta: SharingMeta | null, id: string, nowIso: string): SharingMeta {
  const pubs = { ...((meta && meta.publications) || {}) };
  delete pubs[id];
  return { ...(meta || {}), publications: pubs, updatedAt: nowIso };
}

export function shareTimeLabel(iso: string | null | undefined, today: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return (day === today ? '' : shortDay(day) + ' ') + timeOfIso(iso);
}
// what the sheet says about it (fillPartner)
export function shareStateLine(m: ShareMember, pub: SharedSnap | null, today: string): string {
  const name = partnerName(m);
  return pub
    ? (m.active ? 'Live for ' + name + ' · updated ' + shareTimeLabel(pub.updatedAt, today) : 'Published · sharing with ' + name + ' is paused')
    : (m.active ? 'Not shared yet. ' + name + ' sees it once you publish.' : 'Sharing with ' + name + ' is paused — they’ll see this when you resume.');
}
export function candMeta(it: Cand): string {
  return it.off ? 'Not shared' : [it.meta, it.status === 'done' ? 'Done' : it.status === 'in_progress' ? 'In progress' : ''].filter(Boolean).join(' · ');
}
// Today's line (renderShareLiveLine): the day's publication, else the week's
export function shareLiveLine(m: ShareMember | null, snaps: SharedSnap[], ds: string, weekStartKey: string, today: string): { text: string; period: 'day' | 'week'; paused: boolean } | null {
  if (!m) return null;
  const day = snaps.find((x) => x.id === shareSnapId(m, 'day', ds));
  const wk = snaps.find((x) => x.id === shareSnapId(m, 'week', weekStartKey));
  const s = day || wk;
  if (!s) return null;
  return { text: (day ? 'Shared with ' : 'This week shared with ') + partnerName(m) + (m.active ? ' · updated ' + shareTimeLabel(s.updatedAt, today) : ' · paused'),
    period: day ? 'day' : 'week', paused: !m.active };
}
export function relativeWeekLabel(start: string, thisWeekStart: string): string {
  const diff = Math.round((d0(start).getTime() - d0(thisWeekStart).getTime()) / (7 * 86400000));
  if (diff === 0) return 'This week';
  if (diff === 1) return 'Next week';
  if (diff === -1) return 'Last week';
  return diff > 0 ? 'In ' + diff + ' weeks' : (-diff) + ' weeks ago';
}

// ---- Share with Claude: the day as text (buildDailyHandoff) ----
export interface HandoffWorld extends ShareWorld { backlogCount: number; lifeContext: string[]; commsLines: string[]; sentNotes: string | null; sentFlow: string | null }
const QC_LABEL: Record<string, string> = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));
const handoffCategory = (c: Action) => (QC_LABEL[String(c.category || '')] ? ' [' + QC_LABEL[String(c.category)] + ']' : '');
const STATUS_LABEL: Record<string, string> = { partial: 'Partially done', disrupted: 'Disrupted', not_done: 'Not done' };
const DAY_STATUS_LABEL: Record<string, string> = { completed: 'Completed', partial: 'Partially completed', disrupted: 'Disrupted', minimum: 'Minimum day', unknown: 'Unknown' };
function handoffActionLine(c: Action, goals: Record<string, string>): string {
  let line = c.title + handoffCategory(c);
  const extras: string[] = [];
  if (c.minVersion) extras.push('minimum: ' + String(c.minVersion));
  if (c.priorityId && goals[String(c.priorityId)]) extras.push('goal: ' + goals[String(c.priorityId)]);
  const at = actionTime(c);
  if (at) extras.push('time: ' + timeRangeLabel(at, Number(c.durationMin) || 0));
  else if (c.durationMin) extras.push('duration: ' + c.durationMin + ' min');
  if (c.status && c.status !== 'planned' && c.status !== 'completed') extras.push(String(STATUS_LABEL[String(c.status)] || c.status).toLowerCase());
  if (c.status === 'completed') extras.push('done');
  if (extras.length) line += ' (' + extras.join('; ') + ')';
  return line;
}
function handoffLongDate(ds: string): string { const d = d0(ds); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
// the day's flow as numbered lines (handoffFlowLines): position only, a time where one was set
export function handoffFlowLines(w: ShareWorld, ds: string): string[] {
  const plan = w.plans[ds] || null;
  return dayFlowItems(w.actions, plan, ds).map((it, i) => {
    if (it.kind === 'action') {
      const at = actionTime(it.c);
      return (i + 1) + '. ' + (at ? timeRangeLabel(at, Number(it.c.durationMin) || 0) + ' ' : '') + it.c.title + handoffCategory(it.c) +
        (!at && it.c.durationMin ? ' — ' + it.c.durationMin + ' min' : '') + (it.c.status === 'completed' ? ' (done)' : '');
    }
    const det = ((plan && (plan.trainingDetails as Record<string, Record<string, unknown>> | undefined)) || {})[it.type] || {};
    const tt = hhmm(det.activityTime);
    return (i + 1) + '. ' + (tt ? timeRangeLabel(tt, Number(det.durationMin) || 0) + ' ' : '') + (TYPE_LABEL[it.type] || it.type) + ' [Training]' +
      (!tt && det.durationMin ? ' — ' + det.durationMin + ' min' : '') + (det.completed ? ' (logged)' : '');
  });
}
// Communications: only what needs attention today, never every conversation (handoffCommsLines)
export function handoffCommsLines(convs: Conv[], matters: MatterRec[], byConv: Record<string, Action[]>, today: string): string[] {
  const active = convs.filter((v) => convIsActive(v, matters));
  const needs = active.filter((v) => v.attentionState === 'needs_me');
  const waiting = active.filter(convIsWaiting).sort((a, b) => -byTimeDesc(a, b));
  const due = active.filter((v) => convFollowUpDue(v, matters, today));
  if (!needs.length && !waiting.length && !due.length) return [];
  const matterTitle = (id: unknown) => { const m = id ? matters.find((x) => x.id === id) : null; return m ? String(m.title || '') : ''; };
  const parts = (list: string[]) => list.filter((x) => !!x).join(' — ');
  const L = ['COMMUNICATIONS ATTENTION'];
  if (needs.length) {
    L.push('Needs me:');
    needs.forEach((v) => {
      const next = openFirst(byConv[v.id] || []);
      L.push('- ' + parts([convTitle(v), matterTitle(v.matterId), next ? next.title : String(v.summary || '').split('\n')[0]]));
    });
  }
  if (waiting.length) {
    L.push('Waiting:');
    waiting.forEach((v) => {
      const who = convStateLine(v, today).replace(/^Waiting on /, '');
      const since = v.lastActivityAt ? localDate(new Date(String(v.lastActivityAt))) : '';
      L.push('- ' + parts([matterTitle(v.matterId) || convTitle(v), who]) + (since ? ' (since ' + handoffLongDate(since) + ')' : ''));
    });
  }
  if (due.length) {
    L.push('Follow-up due:');
    due.forEach((v) => L.push('- ' + parts([convTitle(v), matterTitle(v.matterId), handoffLongDate(String(v.nextFollowUpAt))])));
  }
  L.push('');
  return L;
}
// recorded circumstances: evidence beside the results, never a cause or an excuse (lifeContextEvidence)
export function handoffLifeLines(all: LifeContext[], ds: string, today: string): string[] {
  return lifeContextFor(all, ds, today).map((r) => {
    const note = String(r.note || '').trim();
    return '- Life context (recorded, not a diagnosis or a cause): ' + lcCategoryLabel(r) + ' · ' + lcSpanLabel(r, today) +
      ' · affected: ' + lcAreasLabel(r) + (r.status === 'resolved' ? ' · resolved' : '') + (note ? ' · "' + note + '"' : '');
  });
}
const localDate = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const HANDOFF_INSTRUCTIONS = [
  'EXECUTE THIS HANDOFF',
  '1. Reconcile Previous Day Cleanup against existing Todoist and FlowSavvy items.',
  '2. Complete/clear tasks Ledger says were completed.',
  '3. Reuse/reschedule moved-forward tasks rather than duplicating them.',
  '4. Then process today\'s actions and schedule.',
  '5. Avoid duplicates. Preserve categories and times where specified.',
  '6. TODAY\'S FLOW is the order Shaun means to work in. A line that starts with a',
  '   time is fixed at that time; untimed lines are a sequence — keep it where',
  '   practical, fit it around real calendar commitments, and never read the',
  '   numbers as times.',
  '7. COMMUNICATIONS ATTENTION is context. Waiting items are not tasks — never create',
  '   a task to "wait". Only Needs-me items, and follow-ups now due, may need a slot.',
].join('\n');
export const HANDOFF_INSTRUCTIONS_INTRO = '--- FOR CLAUDE ---';
export function buildHandoff(w: HandoffWorld, ds: string, goals: Record<string, string>, instructions: string | null): string {
  const plan = w.plans[ds] || null;
  const mp = (plan && plan.morningPrime) || {};
  const daySess = w.sessions.filter((s) => s.date === ds);
  const prime = primeState(w.presets, { plan, actions: w.actions, dateStr: ds, weighedIn: daySess.some((s) => s.type === 'weight'), bodyPhoto: daySess.some((s) => s.type === 'photo') });
  const meals = planMeals(plan, ds);
  const dayActions = w.actions.filter((c) => c.date === ds);
  const roadblockActions = dayActions.filter((c) => c.category === 'roadblock');
  const actionable = dayActions.filter((c) => c.category !== 'roadblock');
  const keyTasks = actionable.filter((c) => c.isKeyTask);
  const others = actionable.filter((c) => !c.isKeyTask);
  const nutrition = daySess.find((s) => s.type === 'nutrition') || null;
  const rec = w.days[ds];
  const L: string[] = [];
  L.push('LEDGER DAILY HANDOFF');
  L.push('Date: ' + handoffLongDate(ds));
  const c = w.challenge, d = w.cz;
  if (c && ds >= String(c.startDate) && ds <= String(c.endDate)) {
    L.push('Challenge: ' + String(c.title || '') + ' · ' + challengeState(c, ds).label);
    if (d && ds <= w.today) {
      const tasks = challengeTasksOn(d, c, ds);
      if (tasks.length) L.push('Challenge tasks: ' + tasks.map((t) => String(t.title || '') + ' ' + challengeTaskProgress(d, c, t, ds) + (challengeTaskMet(d, c, t, ds) ? ' (met)' : '')).join('; '));
    }
  }
  const intention = String(mp.intention || '').trim();
  if (intention) L.push('Intention: ' + intention);
  L.push('');
  // previous day cleanup: what became of yesterday's tasks
  const prev = addDays(ds, -1), prevPlan = w.plans[prev] || null;
  const ordered = (l: Action[]) => sortByOrderHint(l, prevPlan ? prevPlan.actionOrder : undefined);
  const prevActions = w.actions.filter((x) => x.date === prev && x.category !== 'roadblock');
  const completed = ordered(prevActions.filter((x) => x.status === 'completed'));
  const partial = ordered(prevActions.filter((x) => x.status === 'partial'));
  const origOf = (x: Action) => String(x.originalDate || (x.createdAt ? String(x.createdAt).slice(0, 10) : '') || x.date);
  const moved = ordered(w.actions.filter((x) => x.category !== 'roadblock' && origOf(x) === prev && x.date > prev));
  const prec = w.days[prev];
  const closed = !!(prec && (!!(prec.windDown && prec.windDown.completedAt) || !!prec.caughtUpAt || (!!prec.status && !prec.draft)));
  const known = !!prevPlan || prevActions.length > 0 || moved.length > 0;
  L.push('PREVIOUS DAY CLEANUP');
  if (!completed.length && !partial.length && !moved.length) {
    L.push('No cleanup required.');
    if (known && !closed) L.push('Previous day not fully closed.');
  } else {
    L.push('Date: ' + handoffLongDate(prev));
    if (completed.length) { L.push(''); L.push('Completed yesterday:'); completed.forEach((x) => L.push('- ' + x.title + handoffCategory(x))); }
    if (partial.length) {
      L.push(''); L.push('Partially completed yesterday:');
      partial.forEach((x) => { const rest = String(x.minVersion || x.disruptionReason || ''); L.push('- ' + x.title + handoffCategory(x) + (rest ? ' — remaining: ' + rest : '')); });
    }
    if (moved.length) { L.push(''); L.push('Moved forward:'); moved.forEach((x) => L.push('- ' + x.title + handoffCategory(x) + ' → ' + handoffLongDate(x.date))); }
    if (!closed) { L.push(''); L.push('Previous day not fully closed.'); }
  }
  L.push('');
  L.push('KEY TASKS');
  if (keyTasks.length) keyTasks.forEach((x, i) => L.push((i + 1) + '. ' + handoffActionLine(x, goals)));
  else L.push('- none set');
  L.push('');
  L.push('OTHER ACTIONS');
  if (others.length) others.forEach((x) => L.push('- ' + handoffActionLine(x, goals)));
  else L.push('- none');
  L.push('');
  const flowLines = handoffFlowLines(w, ds);
  if (flowLines.length > 1) {
    L.push(w.sentFlow != null && w.sentFlow !== flowLines.join('\n') ? 'FLOW UPDATED' : ds === w.today ? 'TODAY\'S FLOW' : 'DAY FLOW');
    L.push('Preferred order of work. Times are fixed where given; the rest is a sequence.');
    flowLines.forEach((l) => L.push(l));
    L.push('');
  }
  L.push('HEALTH & FITNESS PLAN');
  const types = (plan && plan.trainingTypes) || [];
  if (plan && plan.restDay) L.push('Rest day');
  else if (types.length) {
    L.push('Training:');
    types.forEach((t) => {
      const det = (((plan && plan.trainingDetails) as Record<string, Record<string, unknown>> | undefined) || {})[t] || {};
      L.push('- ' + (TYPE_LABEL[t] || t) + (det.completed ? ' (logged)' : ''));
      if (det.activityTime) L.push('  - Time: ' + det.activityTime);
      if (det.venue) L.push('  - Location: ' + det.venue);
      if (det.focus) L.push('  - Focus: ' + det.focus);
      if (det.cardioType) L.push('  - Type: ' + det.cardioType);
      if (det.distance) L.push('  - Distance: ' + det.distance + ' ' + (det.distanceUnit || 'km'));
      if (det.className) L.push('  - Class: ' + det.className);
      else if (det.workoutType) L.push('  - Workout: ' + det.workoutType);
      const ex = Array.isArray(det.exercises) ? (det.exercises as { name?: string }[]) : [];
      if (ex.length) L.push('  - Exercises: ' + ex.map((e) => e.name).join(', '));
      if (det.durationMin) L.push('  - Planned duration: ' + det.durationMin + ' min');
      if (det.outline) { L.push('  - Outline:'); String(det.outline).split('\n').forEach((ln) => { if (ln.trim()) L.push('    ' + ln.trim()); }); }
      if (det.notes) L.push('  - Notes: ' + det.notes);
    });
  } else { L.push('Training:'); L.push('- none planned'); }
  if (meals.length) { L.push('Meals:'); meals.forEach((m) => L.push('- ' + m.text + (m.completed ? ' (eaten)' : ''))); }
  const nut = (plan || {}) as { fasting?: boolean; carbLevel?: string | null };
  if (nutritionPlanValue(nut)) L.push('Nutrition Plan: ' + nutritionPlanLabel(nut));
  const stp = dailySteps(daySess)[ds];
  if (stp) L.push('Steps: ' + fmtSteps(Number(stp.steps)));
  L.push('');
  const notes = dayNotesOf(plan);
  if (notes && notes.trim()) {
    L.push(w.sentNotes != null && w.sentNotes !== notes ? 'DAY NOTES UPDATED' : 'DAY NOTES');
    notes.split('\n').forEach((l) => L.push(l));
    L.push('');
  }
  if (ds === w.today) w.commsLines.forEach((l) => L.push(l));
  L.push('ROADBLOCKS');
  let anyRb = false;
  if (plan && plan.roadblocks) { L.push('- ' + String(plan.roadblocks)); anyRb = true; }
  roadblockActions.forEach((x) => { L.push('- ' + x.title); anyRb = true; });
  if (!anyRb) L.push('- none');
  L.push('');
  L.push('STATUS / NOTES');
  const items = prime.plan.items.concat(prime.move.items);
  const doneN = items.filter((x) => x.done).length, skippedN = items.filter((x) => x.skipped).length, laterN = items.filter((x) => x.later).length;
  const skipNote = [skippedN ? skippedN + ' skipped' : '', laterN ? laterN + ' for later' : ''].filter(Boolean).join(', ');
  L.push('- Morning Prime ' + (prime.skippedDay ? 'skipped today' : prime.completedAt
    ? 'completed at ' + mpTimeLabel(prime.completedAt) + (skipNote ? ' (' + skipNote + ')' : '')
    : doneN + ' of ' + prime.total + ' steps complete' + (skipNote ? ', ' + skipNote : '')));
  L.push('- Day plan ' + (plan && plan.planReviewedAt ? 'reviewed' : 'not yet reviewed'));
  if (actionable.length) L.push('- Actions ' + actionable.filter((x) => x.status === 'completed').length + ' of ' + actionable.length + ' complete');
  const hasEvidence = !!(nutrition && (diaryLinesOf(nutrition).length || nutrition.dayRating || nutrition.glutenFree != null || nutrition.glutenExposure));
  L.push('- Nutrition ' + (nutrition && nutrition.closed ? 'closed for the day' : hasEvidence ? 'in progress' : 'not started'));
  if (nutrition && nutrition.glutenExposure) L.push('- Suspected gluten exposure: ' + (String(nutrition.exposureSource || '') || 'recorded'));
  if (rec && rec.status) L.push('- Day marked ' + String(DAY_STATUS_LABEL[String(rec.status)] || rec.status).toLowerCase());
  if (rec && rec.notes) L.push('- Note: ' + String(rec.notes));
  w.lifeContext.forEach((l) => L.push(l));
  if (ds === w.today && w.backlogCount) {
    const b = w.backlogCount;
    L.push('- ' + b + (b === 1
      ? ' unfinished action sits in backlog from earlier days; it is not scheduled for today — do not create a task for it.'
      : ' unfinished actions sit in backlog from earlier days; they are not scheduled for today — do not create tasks for them.'));
  }
  if (instructions) { L.push(''); L.push(HANDOFF_INSTRUCTIONS_INTRO); L.push(instructions); }
  return L.join('\n');
}
