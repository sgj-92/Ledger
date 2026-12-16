// DESIGN PREVIEW ONLY. Metro uses this file instead of challenges.ts when the app is bundled for
// the web: the same exports, written into the preview's in-memory data (firebase.web.ts).
import * as fb from './firebase';
import type { CzActionItem, CzChallenge } from '../core/challenges';
import type { Plan } from '../core/types';

export async function saveChallenge(c: CzChallenge): Promise<void> {
  // the preview's setRecord keeps any list, ledger_challenges included
  await fb.setRecord('ledger_challenges' as fb.CommsName, c.id, c);
}

export async function ensureDayActions(dateStr: string, cid: string, items: CzActionItem[]): Promise<void> {
  const plan = await new Promise<Plan | null>((res) => { const stop = fb.watchPlan(dateStr, (p) => { res(p); setTimeout(() => stop(), 0); }, () => res(null)); });
  const all = { ...(((plan && plan.challengeActions) as Record<string, Record<string, string>>) || {}) };
  const made = { ...(all[cid] || {}) };
  const todo = items.filter((it) => !made[String(it.challengeTaskId)]);
  if (!todo.length) return;
  todo.forEach((it) => { made[String(it.challengeTaskId)] = it.id; });
  all[cid] = made;
  await fb.setPlanFields(dateStr, plan, { challengeActions: all });
  for (const it of todo) { const { id, ...rec } = it; await fb.setAction(id, rec); }
}
