// Challenges' live data and their saves, shared by the challenge sheets and the Progress tile.
// The rules are core/challenges.ts; this reads what they need (the challenge's plans, the Steps
// record, the Actions) and writes what they return: the challenge record, plan fields built on
// each day's plan, and the challenge's Actions (index.html setChallengeTaskValue,
// czSyncActionDone, reconcileChallengeActions, ensureChallengeActions).
import { useEffect, useMemo, useState } from 'react';

import * as fb from './firebase';
import { useStore } from './store';
import { useMe } from './meStore';
import { ensureDayActions, saveChallenge } from './challenges';
import type { Action, Plan } from '../core/types';
import { dailySteps } from '../core/me';
import {
  CzChallenge, CzData, CzTask, CzWrites, activeChallenge, czEnsure, czLogPatch, czReconcile, czSyncStatus, mergePlanPatches, withWrites,
} from '../core/challenges';

type Edit = (a: Action, changes: Partial<Action>) => Promise<void>;

// The challenge's days' plans (owner data: read only once the owner gate is open), the Steps
// record and the Actions, as the rules take them. ready: the plans and the records are in.
export function useCzData(c: CzChallenge | null): { d: CzData; ready: boolean } {
  const { gate, today } = useStore();
  const me = useMe();
  const from = c ? String(c.startDate || '') : '', to = c ? String(c.endDate || '') : '';
  const key = from + '|' + to;
  const [got, setGot] = useState<{ key: string; plans: Record<string, Plan> } | null>(null);
  useEffect(() => {
    if (gate !== 'ready' || !from || !to || to < from) return;
    return fb.watchPlans(from, to, (plans) => setGot({ key, plans }), () => setGot({ key, plans: {} }));
  }, [gate, from, to, key]);
  const plans = got && got.key === key ? got.plans : null;
  const steps = useMemo(() => dailySteps(me.sessions), [me.sessions]);
  const d = useMemo<CzData>(() => ({ plans: plans || {}, steps, actions: me.actions, today }), [plans, steps, me.actions, today]);
  return { d, ready: plans != null && me.loaded };
}

// A day's figure for a task (null clears it). sync: the day's Action follows (a count or a
// yes/no; a weekly target's day has no Action of its own).
export async function logValue(d: CzData, c: CzChallenge, t: CzTask, ds: string, value: number | boolean | null, edit: Edit, met?: boolean): Promise<void> {
  await fb.setPlanFields(ds, d.plans[ds] || null, czLogPatch(d.plans[ds], c.id, t.weeklyId || t.id, value, new Date().toISOString()));
  if (met == null) return;
  const s = czSyncStatus(d, c, t, ds, met);
  if (s) await edit(s.a, { status: s.status });
}

// Save a change: the challenge record, then its plan fields. reconcile: today's and later
// Actions follow the change (taskId: one task's only), and today's are made if they're due.
// Plan fields are written only for the days whose plans were read (the challenge's own).
export async function commit(d: CzData, c: CzChallenge, w: CzWrites, edit: Edit, list: CzChallenge[], reconcile: { taskId?: string } | null): Promise<void> {
  const saved = w.challenge || c;
  let plans = w.plans, gone: Action[] = [], retitles: { a: Action; title: string }[] = [];
  if (reconcile) {
    const r = czReconcile(withWrites(d, w.plans), saved, reconcile.taskId);
    plans = mergePlanPatches(w.plans, r.plans);
    gone = r.deletes; retitles = r.retitles;
  }
  const from = String(c.startDate || ''), to = String(c.endDate || '');
  if (w.challenge) await saveChallenge(w.challenge);
  for (const ds of Object.keys(plans)) {
    if (ds < from || ds > to) continue;
    await fb.setPlanFields(ds, d.plans[ds] || null, plans[ds]);
  }
  for (const a of gone) await fb.deleteAction(a.id);
  for (const r of retitles) await edit(r.a, { title: r.title, czTitle: r.title });
  if (reconcile) {
    const next = list.some((x) => x.id === saved.id) ? list.map((x) => (x.id === saved.id ? saved : x)) : [...list, saved];
    await ensureToday(withWrites(d, plans, gone.map((a) => a.id)), next);
  }
}

// today's challenge Actions, for the challenge running today
export async function ensureToday(d: CzData, list: CzChallenge[]): Promise<void> {
  const act = activeChallenge(list, d.today);
  const e = czEnsure(d, act, d.today, new Date().toISOString());
  if (act && e) await ensureDayActions(d.today, act.id, e.items);
}
