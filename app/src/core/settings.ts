// Settings, as Ledger's (index.html openSettingsSheet and its helpers: accSyncText,
// routineSummary, trainingTypesSummary, trainingFrequencySummary, modalityTargetSummary,
// openTrainingTypesSheet, renderModalityTargets). Pure; the sheet writes presets field by field.
import { TRAINING_TYPES, TYPE_LABEL, TrainingTarget } from './me';

export interface AccSync { lastInAt?: string; lastOutAt?: string; lastError?: string; lastErrorAt?: string }

const pad = (n: number) => (n < 10 ? '0' : '') + n;
const ymd = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// the aCcountable sync, in a few words: never heard from, failing, or when it last spoke
export function accSyncText(a: AccSync | null, now: Date): string {
  if (!a || !(a.lastInAt || a.lastOutAt)) return 'Not connected yet';
  const last = [a.lastInAt, a.lastOutAt].filter(Boolean).sort().pop() as string;
  if (a.lastError && a.lastErrorAt && a.lastErrorAt > last) return 'Couldn’t send · ' + a.lastError;
  const d = new Date(last), t = pad(d.getHours()) + ':' + pad(d.getMinutes());
  return 'Synced ' + (ymd(d) === ymd(now) ? t : d.getDate() + ' ' + MON[d.getMonth()] + ' ' + t);
}

export function routineSummary(items: { enabled?: boolean }[]): string {
  return items.filter((it) => it.enabled !== false).length + ' of ' + items.length + ' on';
}

export const SHORT_TYPE_LABEL: Record<string, string> = { resistance: 'Strength', cardio: 'Cardio', hiit: 'HIIT', yoga: 'Mobility', padel: 'Padel' };
// Ledger's order for the activities (PLAN_TRAINING_TYPES)
export const PLAN_TYPES = TRAINING_TYPES;

export function trainingTypesSummary(t: TrainingTarget): string {
  if (PLAN_TYPES.every((x) => t.types.includes(x))) return 'All training';
  return PLAN_TYPES.filter((x) => t.types.includes(x)).map((x) => SHORT_TYPE_LABEL[x] || TYPE_LABEL[x]).join(', ');
}
export function trainingFrequencySummary(t: TrainingTarget): string {
  const n = t.daysPerWeek;
  return n ? n + (n === 1 ? ' day' : ' days') + ' per week' : 'Not set';
}
// a checklist: tap to include or leave out; at least one stays in. null when nothing changes.
export function toggledTypes(cur: string[], type: string): string[] | null {
  const has = cur.includes(type);
  if (has && cur.length === 1) return null;
  const next = has ? cur.filter((x) => x !== type) : [...cur, type];
  return PLAN_TYPES.filter((x) => next.includes(x));
}

export const MODALITY_TARGET_MAX = { weeklyTarget: 14, monthlyTarget: 60 };
export type ModKey = keyof typeof MODALITY_TARGET_MAX;
export function modalityTargetSummary(m: { weeklyTarget: number | null; monthlyTarget: number | null }): string {
  const bits: string[] = [];
  if (m.weeklyTarget != null) bits.push(m.weeklyTarget + ' a week');
  if (m.monthlyTarget != null) bits.push(m.monthlyTarget + ' a month');
  return bits.length ? bits.join(' · ') : 'No targets';
}
// a stepper runs — (none), 1, 2 …; minus from 1 returns to none
export function steppedTarget(v: number | null, d: 1 | -1, key: ModKey): number | null {
  const next = v == null ? (d > 0 ? 1 : null) : v + d;
  return next == null || next < 1 ? null : Math.min(next, MODALITY_TARGET_MAX[key]);
}
// presets.trainingTarget with one activity's target changed, everything else kept
export function withModalityTarget(stored: Record<string, unknown> | null | undefined, type: string, key: ModKey, value: number | null): Record<string, unknown> {
  const old = (stored || {}) as Record<string, unknown>;
  const all = { ...((old.modalities as Record<string, Record<string, unknown>>) || {}) };
  all[type] = { ...(all[type] || {}), [key]: value };
  return { ...old, modalities: all };
}
