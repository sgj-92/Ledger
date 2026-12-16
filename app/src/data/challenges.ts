// Challenges' own writes (index.html saveChallenge, czCreateAction): the challenge record, whole,
// under ledger_challenges/<id> (the caller builds it on the stored one), and a day's challenge
// Actions. The rest (the day's log and edits) are plan fields, written with setPlanFields.
import { doc, runTransaction, setDoc } from '@react-native-firebase/firestore';

import { db, queued } from './firebase';
import type { CzActionItem, CzChallenge } from '../core/challenges';

export async function saveChallenge(c: CzChallenge): Promise<void> {
  const { id, ...data } = c;
  await queued(setDoc(doc(db(), 'ledger_challenges', id), data));
}

// A day's challenge Actions, made once: read from the server, so a day whose plan already
// remembers an Action (made on another device, or deleted by hand since) is left alone, and an
// Action that already exists is never written over. Quiet when it can't run (offline): the day
// is tried again the next time it is opened.
export async function ensureDayActions(dateStr: string, cid: string, items: CzActionItem[]): Promise<void> {
  if (!items.length) return;
  const planRef = doc(db(), 'ledger_plans', dateStr);
  try {
    await runTransaction(db(), async (tx) => {
      const snap = await tx.get(planRef);
      const data = (snap.exists() ? snap.data() : null) as Record<string, unknown> | null;
      const all = { ...((data && (data.challengeActions as Record<string, Record<string, string>>)) || {}) };
      const made = { ...(all[cid] || {}) };
      const todo = items.filter((it) => !made[String(it.challengeTaskId)]);
      if (!todo.length) return;
      const refs = todo.map((it) => doc(db(), 'ledger_commitments', it.id));
      const have = await Promise.all(refs.map((r) => tx.get(r)));
      todo.forEach((it) => { made[String(it.challengeTaskId)] = it.id; });
      all[cid] = made;
      if (data) tx.update(planRef, { challengeActions: all });
      else tx.set(planRef, { restDay: false, trainingTypes: [], meals: [], challengeActions: all });
      todo.forEach((it, i) => {
        if (have[i].exists()) return;
        const { id: _id, ...rec } = it;
        tx.set(refs[i], rec);
      });
    });
  } catch { /* tried again the next time the day is opened */ }
}
