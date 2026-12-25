// The Day Plan's form (app/plan-day.tsx, and inside Morning Prime): what it edits on a day's plan,
// read from the stored plan and written back onto it. Pure.

import type { Plan } from './types';
import { TRAINING_TYPES } from './flow';
import { carbsByAcc, nutritionChoice, nutritionPlanValue } from './training';

export interface DayForm {
  intention: string;
  restDay: boolean;
  types: string[];
  /** a nutrition plan value, or 'acc' when aCcountable decides */
  nutrition: string;
  roadblocks: string;
  notes: string;
}

export function storedForm(plan: Plan | null): DayForm {
  const pl = plan || null;
  const mp = ((pl && pl.morningPrime) || {}) as { intention?: string };
  return {
    intention: String(mp.intention || ''),
    restDay: !!(pl && pl.restDay),
    types: ((pl && pl.trainingTypes) || []).filter((t) => TRAINING_TYPES.includes(t)),
    nutrition: carbsByAcc(pl as never) ? 'acc' : nutritionPlanValue(pl as never),
    roadblocks: String((pl && pl.roadblocks) || ''),
    notes: String((pl && pl.dayNotes) || ''),
  };
}

// The form's fields onto the stored plan: details kept only for the types still planned. The
// intention is Morning Prime's own field, written by the caller.
export function formPatch(plan: Plan | null, v: DayForm): Record<string, unknown> {
  const types = v.restDay ? [] : v.types;
  const details = ((plan && plan.trainingDetails) || {}) as Record<string, unknown>;
  const pruned: Record<string, unknown> = {};
  types.forEach((t) => { if (details[t]) pruned[t] = details[t]; });
  return {
    restDay: v.restDay, trainingTypes: types, trainingDetails: pruned, ...nutritionChoice(plan as never, v.nutrition),
    roadblocks: v.roadblocks, dayNotes: v.notes,
  };
}
