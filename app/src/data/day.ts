// A day's plan, Actions and sessions: today's come from the store, any other day's are
// watched while the screen showing them is open.
import { useEffect, useState } from 'react';

import * as fb from './firebase';
import { useStore } from './store';
import type { Action, Plan } from '../core/types';

export function useDayPlan(date: string): { plan: Plan | null; have: boolean } {
  const { today, plan } = useStore();
  const [rec, setRec] = useState<{ date: string; plan: Plan | null } | null>(null);
  useEffect(() => {
    if (date === today) return;
    return fb.watchPlan(date, (p) => setRec({ date, plan: p }), () => setRec({ date, plan: null }));
  }, [date, today]);
  if (date === today) return { plan, have: true };
  return { plan: rec && rec.date === date ? rec.plan : null, have: !!rec && rec.date === date };
}

export function useDayActions(date: string): Action[] {
  const { today, actions } = useStore();
  const [list, setList] = useState<{ date: string; list: Action[] } | null>(null);
  useEffect(() => {
    if (date === today) return;
    return fb.watchDayActions(date, (l) => setList({ date, list: l }), () => setList({ date, list: [] }));
  }, [date, today]);
  if (date === today) return actions;
  return list && list.date === date ? list.list : [];
}

export function useDaySessions(date: string): fb.Session[] {
  const { today, sessions } = useStore();
  const [list, setList] = useState<{ date: string; list: fb.Session[] } | null>(null);
  useEffect(() => {
    if (date === today) return;
    return fb.watchDaySessions(date, (l) => setList({ date, list: l }), () => setList({ date, list: [] }));
  }, [date, today]);
  if (date === today) return sessions;
  return list && list.date === date ? list.list : [];
}
