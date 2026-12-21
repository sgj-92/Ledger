// Training: logging a planned session and planning its details (index.html collectFormData,
// saveTrainingPlanDetails, markPlanTrainingCompleted, removeTrainingFromPlan), and the day
// plan's Health & fitness rules (nutritionPlanValue/Fields, carbsByAcc, getPlanReadiness,
// dpHealthSummary). Pure, so the sheet and the tests share them.
import type { Plan } from './types';
import { TYPE_LABEL, cleanWorkoutType, strengthLabel } from './flow';
export { cleanWorkoutType, strengthLabel };
import { lines } from './sweep';

export const PADEL_TYPES = [
  { value: 'match', label: 'Match' }, { value: 'tournament', label: 'Tournament' },
  { value: 'social', label: 'Social' }, { value: 'training', label: 'Training' },
];
export const DEFAULT_CARDIO_TYPES = ['Running', 'Cycling', 'Swimming', 'Rowing', 'Walking'];
// Strength logged by its type alone (Shaun, 2026-12-21: "just say what type of workout I did"),
// with his own added to presets.strengthTypes
export const DEFAULT_STRENGTH_TYPES = ['Upper body', 'Lower body', 'Full body', 'Push', 'Pull', 'Legs', 'Core'];
// the types offered: his saved list, else the defaults
export function strengthTypesOf(presets: { strengthTypes?: unknown } | null | undefined): string[] {
  const own = presets && Array.isArray(presets.strengthTypes) ? (presets.strengthTypes as unknown[]).map(cleanWorkoutType).filter(Boolean) : [];
  return own.length ? own : DEFAULT_STRENGTH_TYPES.slice();
}
// the list with one more, once (case-insensitive)
export function withStrengthType(list: string[], t: string): string[] {
  const c = cleanWorkoutType(t);
  if (!c || list.some((x) => x.toLowerCase() === c.toLowerCase())) return list;
  return [...list, c];
}
export const DISTANCE_UNITS = ['km', 'mi', 'm', 'reps', 'lengths'];
export const DEFAULT_EXERCISES = [
  { name: 'Bench press', unit: 'kg' }, { name: 'Squat', unit: 'kg' }, { name: 'Deadlift', unit: 'kg' },
  { name: 'Overhead press', unit: 'kg' }, { name: 'Pull-up', unit: 'reps' }, { name: 'Plank', unit: 'sec' },
];
export const DURATION_HINT: Record<string, string> = { padel: '90', resistance: '60', cardio: '28', yoga: '30', hiit: '20' };

export interface SetRow { reps: number | null; value: number | null }
export interface Exercise { name: string; unit: string; sets?: number | null; reps?: number | null; value?: number | null; setList?: SetRow[] | null }
export interface PadelSet { yourGames: number | null; oppGames: number | null }

// what the form holds, as text where the person types it
export interface TrainingForm {
  activityTime: string; durationMin: string; venue: string; notes: string;
  padelType?: string; result?: string | null; sets?: { yourGames: string; oppGames: string }[]; players?: string[];
  cardioType?: string; distance?: string; distanceUnit?: string;
  focus?: string; outline?: string;
  asClass?: boolean; className?: string; byType?: boolean; workoutType?: string;
  exercises?: { name: string; unit: string; list: { reps: string; value: string }[] }[];
}

export const numOrNull = (v: string | undefined | null): number | null => {
  const t = String(v == null ? '' : v).trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return isFinite(n) ? n : null;
};
const str = (v: unknown) => (v == null ? '' : String(v));

export function exSetsOf(e: Partial<Exercise> | null | undefined): SetRow[] {
  if (!e) return [];
  if (Array.isArray(e.setList)) return e.setList.map((x) => ({ reps: x && x.reps != null ? x.reps : null, value: x && x.value != null ? x.value : null }));
  if (!e.sets && !e.reps && (e.value == null || (e.value as unknown) === '')) return [];
  const n = Math.max(1, Math.min(20, Number(e.sets) || 1)), out: SetRow[] = [];
  for (let k = 0; k < n; k++) out.push({ reps: e.reps ? Number(e.reps) : null, value: e.value != null && (e.value as unknown) !== '' ? Number(e.value) : null });
  return out;
}
export function exSetFields(list: SetRow[]): Pick<Exercise, 'sets' | 'reps' | 'value' | 'setList'> {
  if (!list.length) return { sets: null, reps: null, value: null, setList: null };
  const reps = list.every((x) => x.reps === list[0].reps) ? list[0].reps : null;
  const vals = list.map((x) => x.value).filter((v): v is number => v != null);
  return { sets: list.length, reps, value: vals.length ? Math.max(...vals) : null, setList: list };
}
export function exSummary(e: Partial<Exercise>): string {
  const L = exSetsOf(e), u = (e && e.unit) || '';
  if (!L.length) return '';
  const same = L.every((x) => x.reps === L[0].reps && x.value === L[0].value);
  if (same) {
    const head = L[0].reps != null ? L.length + '×' + L[0].reps : L.length + (L.length === 1 ? ' set' : ' sets');
    return head + (L[0].value != null ? ' · ' + L[0].value + ' ' + u : '');
  }
  return L.map((x) => (x.reps != null ? x.reps : '–') + (x.value != null ? ' @ ' + x.value : '')).join(' · ') + (u ? ' ' + u : '');
}

// a stored session or plan entry, as the form shows it
export function formOf(type: string, d: Record<string, unknown>): TrainingForm {
  const f: TrainingForm = {
    activityTime: str(d.activityTime), durationMin: d.durationMin != null ? String(d.durationMin) : '',
    venue: str(d.venue), notes: str(d.notes),
  };
  if (type === 'padel') {
    f.padelType = str(d.padelType) || 'match';
    f.result = (d.result as string) || null;
    f.sets = (Array.isArray(d.sets) ? d.sets as PadelSet[] : []).map((x) => ({ yourGames: x.yourGames != null ? String(x.yourGames) : '', oppGames: x.oppGames != null ? String(x.oppGames) : '' }));
    const p = Array.isArray(d.players) ? (d.players as unknown[]).map(str) : [];
    f.players = [0, 1, 2, 3].map((i) => p[i] || '');
  }
  if (type === 'cardio') { f.cardioType = str(d.cardioType); f.distance = d.distance != null ? String(d.distance) : ''; f.distanceUnit = str(d.distanceUnit) || 'km'; }
  if (type === 'yoga') f.focus = str(d.focus);
  if (type === 'hiit') f.outline = str(d.outline);
  if (type === 'resistance') {
    f.asClass = !!(d.className && String(d.className).trim());
    f.className = str(d.className);
    f.workoutType = cleanWorkoutType(d.workoutType);
    f.byType = !f.asClass && !!f.workoutType;
    // a bodyweight on an older session isn't shown any more; the record keeps it
    f.exercises = (Array.isArray(d.exercises) ? d.exercises as Exercise[] : []).map((e) => ({
      name: str(e.name), unit: e.unit || 'kg',
      list: exSetsOf(e).map((x) => ({ reps: x.reps != null ? String(x.reps) : '', value: x.value != null ? String(x.value) : '' })),
    }));
  }
  return f;
}

// the form's fields as stored (collectFormData), without date, id or createdAt
export function fieldsOf(type: string, f: TrainingForm, knownNames: string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = { notes: f.notes, activityTime: f.activityTime };
  out.venue = f.venue;
  out.durationMin = numOrNull(f.durationMin);
  if (type === 'padel') {
    out.padelType = f.padelType || 'match';
    if (out.padelType === 'match') {
      out.result = f.result || null;
      out.sets = (f.sets || []).filter((x) => x.yourGames !== '' || x.oppGames !== '')
        .map((x) => ({ yourGames: numOrNull(x.yourGames), oppGames: numOrNull(x.oppGames) }));
    } else { out.result = null; out.sets = []; }
    out.players = [0, 1, 2, 3].map((i) => ((f.players || [])[i] || '').trim());
  }
  if (type === 'resistance') {
    const asClass = !!f.asClass, byType = !asClass && !!f.byType;
    out.className = asClass ? ((f.className || '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Class') : null;
    out.workoutType = byType ? (cleanWorkoutType(f.workoutType) || null) : null;
    const byKey: Record<string, string> = {};
    knownNames.forEach((n) => { byKey[n.trim().toLowerCase()] = n; });
    out.exercises = asClass || byType ? [] : (f.exercises || []).filter((e) => e.name && e.name.trim()).map((e) => {
      const name = e.name.trim();
      let list = e.list.map((x) => ({ reps: numOrNull(x.reps), value: numOrNull(x.value) }));
      if (list.length === 1 && list[0].reps == null && list[0].value == null) list = [];
      return { ...exSetFields(list), name: byKey[name.toLowerCase()] || name, unit: e.unit || 'kg' };
    });
  }
  if (type === 'cardio') {
    out.cardioType = (f.cardioType || '').trim() || DEFAULT_CARDIO_TYPES[0];
    out.distance = numOrNull(f.distance);
    out.distanceUnit = f.distanceUnit || 'km';
  }
  if (type === 'yoga') out.focus = f.focus || '';
  if (type === 'hiit') out.outline = f.outline || '';
  return out;
}

// exercises new to the list join it for next time (presets.exercises)
export function newExercises(fields: Record<string, unknown>, known: { name: string; unit: string }[]): { name: string; unit: string }[] {
  const keys = known.map((e) => e.name.trim().toLowerCase());
  const out: { name: string; unit: string }[] = [];
  ((fields.exercises as Exercise[]) || []).forEach((e) => {
    const k = e.name.trim().toLowerCase();
    if (keys.indexOf(k) === -1) { keys.push(k); out.push({ name: e.name, unit: e.unit }); }
  });
  return out;
}

const details = (plan: Plan | null) => ((plan && plan.trainingDetails) || {}) as Record<string, Record<string, unknown>>;

// a session recorded, linked back to the plan entry it came from (markPlanTrainingCompleted)
export function completedDetails(plan: Plan | null, type: string, sessionId: string, nowIso: string): Record<string, unknown> {
  const all = { ...details(plan) };
  const d = { ...(all[type] || {}) };
  d.completed = true;
  d.completedAt = d.completedAt || nowIso;
  d.sessionId = sessionId;
  d.inProgress = false;
  all[type] = d;
  return all;
}

// the planning fields written onto the plan entry (saveTrainingPlanDetails); later keeps what
// only a log holds, marked in progress, so it carries on next time
export function plannedPatch(plan: Plan | null, type: string, fields: Record<string, unknown>, later: boolean, nowIso: string): { trainingTypes: string[]; trainingDetails: Record<string, unknown> } {
  const types = ((plan && plan.trainingTypes) || []).slice();
  if (types.indexOf(type) === -1) types.push(type);
  const d: Record<string, unknown> = { ...(details(plan)[type] || {}) };
  d.activityTime = fields.activityTime || '';
  d.venue = fields.venue || '';
  d.notes = fields.notes || '';
  d.durationMin = fields.durationMin != null ? fields.durationMin : null;
  if (type === 'padel') { d.padelType = fields.padelType; d.players = fields.players; }
  if (type === 'cardio') { d.cardioType = fields.cardioType; d.distance = fields.distance; d.distanceUnit = fields.distanceUnit; }
  if (type === 'yoga') d.focus = fields.focus;
  if (type === 'hiit') d.outline = fields.outline;
  if (type === 'resistance') { d.exercises = fields.exercises; d.className = fields.className || null; d.workoutType = fields.workoutType || null; }
  if (later) {
    d.inProgress = true;
    d.startedAt = d.startedAt || nowIso;
    if (type === 'padel') { d.result = fields.result || null; d.sets = fields.sets || []; }
  }
  return { trainingTypes: types, trainingDetails: { ...details(plan), [type]: d } };
}

export function removedPatch(plan: Plan | null, type: string): { trainingTypes: string[]; trainingDetails: Record<string, unknown> } {
  const all = { ...details(plan) };
  delete all[type];
  return { trainingTypes: ((plan && plan.trainingTypes) || []).filter((t) => t !== type), trainingDetails: all };
}

// what a planned entry says, for its row (planTrainingSub, without the session's minutes)
export function plannedSub(type: string, d: Record<string, unknown>): string {
  if (d.completed) return 'Recorded';
  const bits: string[] = [];
  if (d.inProgress) bits.push('In progress');
  const when = [str(d.activityTime).slice(0, 5), d.durationMin ? d.durationMin + ' min' : ''].filter(Boolean).join(' · ');
  if (when) bits.push(when);
  if (type === 'yoga' && d.focus) bits.push(str(d.focus));
  if (type === 'hiit' && d.outline) { const ol = lines(str(d.outline))[0]; if (ol) bits.push(ol.replace(/:\s*$/, '')); }
  if (type === 'cardio' && d.cardioType) bits.push(str(d.cardioType));
  if (type === 'resistance' && d.className) bits.push(str(d.className));
  else if (type === 'resistance' && d.workoutType) bits.push(cleanWorkoutType(d.workoutType));
  else if (type === 'resistance' && Array.isArray(d.exercises) && d.exercises.length) bits.push(d.exercises.length + ' exercise' + (d.exercises.length === 1 ? '' : 's'));
  if (d.venue) bits.push(str(d.venue));
  return bits.join(' · ');
}

// ---- the day plan's Health & fitness ----
export const CARB_LEVEL_LABEL: Record<string, string> = { low: 'No / Low Carb', normal: 'Normal', high: 'High Carb' };
export const NUTRITION_PLAN_OPTIONS = [
  { value: '', label: 'Not set' }, { value: 'fasting', label: 'Fasting' },
  { value: 'low', label: CARB_LEVEL_LABEL.low }, { value: 'normal', label: CARB_LEVEL_LABEL.normal }, { value: 'high', label: CARB_LEVEL_LABEL.high },
];
type Nut = { fasting?: unknown; carbLevel?: unknown; carbByAccountable?: unknown; carbSource?: unknown } | null;
export function nutritionPlanValue(p: Nut): string {
  if (!p) return '';
  if (p.fasting) return 'fasting';
  return CARB_LEVEL_LABEL[String(p.carbLevel)] ? String(p.carbLevel) : '';
}
export function nutritionPlanFields(value: string): { fasting: boolean; carbLevel: string | null } {
  return value === 'fasting' ? { fasting: true, carbLevel: null } : { fasting: false, carbLevel: value || null };
}
export function nutritionPlanLabel(p: Nut): string {
  const v = nutritionPlanValue(p);
  return v === 'fasting' ? 'Fasting' : v ? CARB_LEVEL_LABEL[v] : '';
}
function nutritionPlanShort(p: Nut): string {
  const v = nutritionPlanValue(p);
  if (!v) return '';
  return v === 'fasting' ? 'Fasting' : v === 'normal' ? 'Normal nutrition' : CARB_LEVEL_LABEL[v];
}
export function carbsByAcc(p: Nut): boolean { return !!p && (!!p.carbByAccountable || p.carbSource === 'accountable'); }
// aCcountable's answer once it has come, else TBD
export function accOptionLabel(p: Nut): string {
  const decided = carbsByAcc(p) && p!.carbSource === 'accountable' && nutritionPlanLabel(p);
  return decided ? 'aCcountable: ' + decided : 'TBD by aCcountable';
}
export function nutritionShown(p: Nut): string {
  const l = nutritionPlanShort(p);
  if (carbsByAcc(p) && !(p!.carbSource === 'accountable' && l)) return 'Carbs TBD';
  return l;
}

export interface HealthState { restDay: boolean; trainingTypes: string[]; trainingDetails: Record<string, Record<string, unknown>>; meals: { text?: string }[]; fasting: boolean; carbLevel: string | null; carbByAccountable: boolean; carbSource: string | null }
export function healthSummary(p: HealthState): string {
  const bits: string[] = [];
  if (p.restDay) bits.push('Rest day');
  else p.trainingTypes.forEach((t) => { const d = p.trainingDetails[t] || {}; bits.push((TYPE_LABEL[t] || t) + (d.durationMin ? ' ' + d.durationMin + ' min' : '')); });
  const meals = p.meals.filter((m) => String(m.text || '').trim()).length;
  if (meals) bits.push(meals + (meals === 1 ? ' meal' : ' meals'));
  const n = nutritionShown(p);
  if (n) bits.push(n);
  return bits.length ? bits.join(' · ') : 'Nothing planned';
}
// the choice made in the sheet, as the plan's fields (the 'acc' choice keeps aCcountable's answer)
export function nutritionChoice(p: Nut, value: string): { fasting: boolean; carbLevel: string | null; carbByAccountable: boolean; carbSource: string | null } {
  const src = (p && p.carbSource ? String(p.carbSource) : null);
  if (value === 'acc') {
    const keep = src === 'accountable';
    return { fasting: keep ? !!(p && p.fasting) : false, carbLevel: keep ? ((p && p.carbLevel as string) || null) : null, carbByAccountable: true, carbSource: src };
  }
  return { ...nutritionPlanFields(value), carbByAccountable: false, carbSource: null };
}

// Planned / Draft / Unplanned (getPlanReadiness); dayHasActions stands for the day's Actions
export function planReadiness(p: Plan | null, dayHasActions: boolean): 'planned' | 'draft' | 'unplanned' {
  if (p && p.planReviewedAt) return 'planned';
  if (dayHasActions) return 'draft';
  if (!p) return 'unplanned';
  const meals = Array.isArray(p.meals) ? (p.meals as unknown[]).some((m) => String(typeof m === 'string' ? m : (m as { text?: string }).text || '').trim()) : false;
  const mp = p.morningPrime as { intention?: string } | undefined;
  return (p.restDay || (p.trainingTypes || []).length || meals || p.carbLevel || p.fasting || String(p.roadblocks || '').trim() ||
    String(p.dayNotes || '').trim() || (mp && String(mp.intention || '').trim())) ? 'draft' : 'unplanned';
}
