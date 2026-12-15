// Me's records (Calendar, Progress, Goals), behind the owner gate, read only once Me (or a sheet
// of its) is first opened, then kept live for the session: every session but the body photos,
// the Actions from the start of the year (or eight weeks back) on, goals, weeks, quarters,
// focus areas, challenges and life context. Today's and the open Actions come from the store.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import * as fb from './firebase';
import { useStore } from './store';
import type { Action } from '../core/types';
import { addDays } from '../core/dates';
import { LifeContext, Sess, StartsOn, normalizeSession, startsOnOf } from '../core/me';
import { GoalCtx, GoalRec, WeekRec } from '../core/goals';
import { uniqueActions } from '../core/sj';

export interface FocusItem { id: string; category?: string; text?: string; done?: boolean; createdAt?: string; priorityId?: string | null }
export interface Challenge { id: string; title?: string; kicker?: string; status?: string; startDate?: string; endDate?: string; tasks?: unknown[]; [k: string]: unknown }
export interface Quarter { id: string; at?: string; goals?: { id: string; result?: string; title?: string }[] }
export interface Me {
  need: () => void; loaded: boolean;
  sessions: Sess[]; actions: Action[]; goals: GoalRec[]; weeks: Record<string, WeekRec>; quarters: Quarter[]; focus: FocusItem[];
  challenges: Challenge[]; lifeContext: LifeContext[]; so: StartsOn; targetWeightKg: number | null; ctx: GoalCtx; actionsFrom: string;
}

const Ctx = createContext<Me | null>(null);
export function useMe(): Me {
  const c = useContext(Ctx);
  if (!c) throw new Error('useMe outside MeProvider');
  const { need } = c;
  useEffect(() => { need(); }, [need]);
  return c;
}

export function MeProvider({ children }: { children: React.ReactNode }) {
  const { gate, today, actions: todays, unfinished, presets } = useStore();
  const [on, setOn] = useState(false);
  const need = useCallback(() => setOn(true), []);
  const live = on && gate === 'ready';
  const [sessions, setSessions] = useState<Sess[] | null>(null);
  const [range, setRange] = useState<Action[]>([]);
  const [goals, setGoals] = useState<GoalRec[]>([]);
  const [weekList, setWeekList] = useState<WeekRec[]>([]);
  const [quarters, setQuarters] = useState<Quarter[]>([]);
  const [focus, setFocus] = useState<FocusItem[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [lifeContext, setLifeContext] = useState<LifeContext[]>([]);
  // the earlier of 1 January and eight weeks back (Following through, a goal's year)
  const actionsFrom = useMemo(() => { const e = addDays(today, -63), y = today.slice(0, 4) + '-01-01'; return e < y ? e : y; }, [today]);

  useEffect(() => {
    if (!live) return;
    const stops = [
      fb.watchSessionsNoPhotos((l) => setSessions(l.map((x) => normalizeSession(x) as Sess)), () => setSessions([])),
      fb.watchList<GoalRec>('ledger_priorities', setGoals, () => setGoals([])),
      fb.watchList<WeekRec>('ledger_weeks', setWeekList, () => setWeekList([])),
      fb.watchList<Quarter>('ledger_quarters', setQuarters, () => setQuarters([])),
      fb.watchList<FocusItem>('ledger_focus', setFocus, () => setFocus([])),
      fb.watchList<Challenge>('ledger_challenges', setChallenges, () => setChallenges([])),
      fb.watchList<LifeContext>('ledger_life_context', setLifeContext, () => setLifeContext([])),
    ];
    return () => stops.forEach((f) => f());
  }, [live]);
  useEffect(() => {
    if (!live) return;
    return fb.watchRangeActions(actionsFrom, '9999-12-31', setRange, () => setRange([]));
  }, [live, actionsFrom]);

  const actions = useMemo(() => uniqueActions(todays, unfinished, range), [todays, unfinished, range]);
  const weeks = useMemo(() => { const m: Record<string, WeekRec> = {}; weekList.forEach((w) => { if (w.id) m[w.id] = w; }); return m; }, [weekList]);
  const so = startsOnOf(presets as never);
  const tw = presets ? (presets as Record<string, unknown>).targetWeightKg : null;
  const targetWeightKg = tw != null && tw !== '' && isFinite(Number(tw)) ? Number(tw) : null;
  const ss = useMemo(() => sessions || [], [sessions]);
  const ctx = useMemo<GoalCtx>(() => ({ goals, actions, sessions: ss, weeks, targetWeightKg, today, so }), [goals, actions, ss, weeks, targetWeightKg, today, so]);

  const value = useMemo<Me>(() => ({
    need, loaded: sessions != null, sessions: ss, actions, goals, weeks, quarters, focus, challenges, lifeContext, so, targetWeightKg, ctx, actionsFrom,
  }), [need, sessions, ss, actions, goals, weeks, quarters, focus, challenges, lifeContext, so, targetWeightKg, ctx, actionsFrom]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
