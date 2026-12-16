// Minimum day's look-back (core/minimum.ts showedUpStats): read once, when Today or Progress first
// needs the run, never before the owner gate. The past year's Actions by date (one field, no
// index), the training and nutrition sessions by type (one field; never the body photos), and the
// last five weeks' plans (a minimum day and a sweep done). Today's own records come live from
// the store; the past is a snapshot, read again when the date turns.
import { collection, documentId, getDocs, query, where } from '@react-native-firebase/firestore';

import { db } from './firebase';
import type { Action, Plan } from '../core/types';
import { MINIMUM_TRAINING_TYPES } from '../core/minimum';

export interface MinimumPast { actions: Action[]; sessions: { type: string; date: string }[]; plans: Record<string, Plan> }

export async function readMinimumPast(from: string, to: string, plansFrom: string): Promise<MinimumPast> {
  const [a, s, p] = await Promise.all([
    getDocs(query(collection(db(), 'ledger_commitments'), where('date', '>=', from), where('date', '<=', to))),
    getDocs(query(collection(db(), 'ledger_sessions'), where('type', 'in', [...MINIMUM_TRAINING_TYPES, 'nutrition']))),
    getDocs(query(collection(db(), 'ledger_plans'), where(documentId(), '>=', plansFrom), where(documentId(), '<=', to))),
  ]);
  const actions = a.docs.map((d) => ({ ...(d.data() as Omit<Action, 'id'>), id: d.id }) as Action).filter((c) => c.status === 'completed');
  const sessions = s.docs.map((d) => { const x = d.data() as { type?: unknown; date?: unknown }; return { type: String(x.type || ''), date: String(x.date || '') }; })
    .filter((x) => x.date >= from && x.date <= to);
  const plans: Record<string, Plan> = {};
  p.docs.forEach((d) => {
    const x = d.data() as Record<string, unknown>;
    // only what the run needs
    plans[d.id] = { date: d.id, minimumDay: x.minimumDay, sweep: x.sweep && typeof x.sweep === 'object' ? { sweptAt: (x.sweep as { sweptAt?: unknown }).sweptAt || null } : undefined } as Plan;
  });
  return { actions, sessions, plans };
}
