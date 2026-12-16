// The preview's look-back for Minimum day: the stand-in's sample records, read once.
import * as fb from './firebase.web';
import type { Action, Plan } from '../core/types';
import { MINIMUM_TRAINING_TYPES } from '../core/minimum';

export interface MinimumPast { actions: Action[]; sessions: { type: string; date: string }[]; plans: Record<string, Plan> }

const once = <T,>(sub: (cb: (v: T) => void) => () => void): Promise<T> => new Promise((res) => {
  let stop: (() => void) | null = null, done = false;
  stop = sub((v) => { if (done) return; done = true; res(v); setTimeout(() => stop && stop(), 0); });
});

export async function readMinimumPast(from: string, to: string, plansFrom: string): Promise<MinimumPast> {
  const types = [...MINIMUM_TRAINING_TYPES, 'nutrition'];
  const [actions, sessions, plans] = await Promise.all([
    once<Action[]>((cb) => fb.watchRangeActions(from, to, cb)),
    once<fb.Session[]>((cb) => fb.watchRangeSessions(from, to, cb)),
    once<Record<string, Plan>>((cb) => fb.watchPlans(plansFrom, to, cb)),
  ]);
  const inRange: Record<string, Plan> = {};
  Object.keys(plans).forEach((d) => { if (d >= plansFrom && d <= to) inRange[d] = plans[d]; });
  return {
    actions: actions.filter((c) => c.status === 'completed'),
    sessions: sessions.filter((x) => types.includes(x.type)).map((x) => ({ type: x.type, date: x.date })),
    plans: inRange,
  };
}
