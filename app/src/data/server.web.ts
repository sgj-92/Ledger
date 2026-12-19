// DESIGN PREVIEW ONLY. Metro uses this file instead of server.ts when the app is bundled for
// the web (`npm run preview`). It never calls Ledger's server: Ask Claude gets made-up
// answers, so the sheet can be looked at in a browser. ?acerror shows the busy error.
import { addDays, todayStr } from '../core/dates';
import { mealsDayOf, mealsMonday } from '../core/home';
import { setWordKeptPreview } from './firebase.web';

export type ServerFn = 'assistant' | 'connections' | 'wordKept';
export interface ServerReply<T> { ok: boolean; status: number; body: T | null }

let turn = 0;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function callServer<T = Record<string, unknown>>(name: ServerFn, body: Record<string, unknown>): Promise<ServerReply<T>> {
  await wait(600);
  // Outlook & Teams has its own stand-in (commsMs.web.ts); nothing calls this for it
  if (name === 'connections') return { ok: false, status: 400, body: { error: 'Unknown action' } as unknown as T };
  // Word kept: a made-up take, written as the server would (?wkerror: not deployed)
  if (name === 'wordKept') {
    if (typeof window !== 'undefined' && /wkerror/.test(window.location.search)) return { ok: false, status: 404, body: null };
    const at = new Date().toISOString();
    const text = 'You signed for it and then moved it. That is the pattern: the hard Actions slide to tomorrow, and tomorrow slides again. Mondays you keep your word; by Thursday you are signing for things you have already decided not to do. Stop signing for the deck until it is the first thing you do.';
    setWordKeptPreview({ text, basis: String(body.basis || ''), at, model: 'preview' });
    return { ok: true, status: 200, body: { text, at } as unknown as T };
  }
  if (typeof window !== 'undefined' && /acerror/.test(window.location.search)) {
    return { ok: false, status: 502, body: { error: 'Claude is busy. Try again in a minute.' } as unknown as T };
  }
  const t = todayStr(), tomorrow = addDays(t, 1), msg = String(body.message || '');
  turn++;
  if (/what/i.test(msg) && !/run|kg/i.test(msg)) {
    return { ok: true, status: 200, body: { threadId: 'preview-thread', reply: 'You have 3 Actions left today, and nothing logged for food yet.', proposal: null } as unknown as T };
  }
  if (/meal|dinner|bins|plants/i.test(msg)) {
    const ws = mealsMonday(t), day = mealsDayOf(t);
    return {
      ok: true, status: 200, body: {
        threadId: 'preview-thread',
        reply: 'Put fish pie down for tonight, with you cooking, and paused watering the plants.',
        proposal: {
          id: 'preview-home-' + turn, summary: 'Tonight’s dinner and cook; pause a repeating task',
          changes: [
            { n: 1, kind: 'home_meals', id: 'pv-m' + turn, auto: true, week: ws, sets: [{ day, pid: 'p1', slot: 'd', name: 'Abi', text: 'Fish pie', before: '' }] },
            { n: 2, kind: 'home_meal_cooks', id: 'pv-c' + turn, auto: true, week: ws, names: { 'me-uid': 'Shaun' }, sets: [{ day, slot: 'd', cook: 'out', before: '' }] },
            { n: 3, kind: 'recurring_status', id: 't1', auto: false, status: 'paused', before: { text: 'Water the plants', status: 'active' } },
          ],
        },
      } as unknown as T,
    };
  }
  return {
    ok: true, status: 200, body: {
      threadId: 'preview-thread',
      reply: 'Logged the run and the weigh-in. The old Henderson Action looks done with — remove it?',
      proposal: {
        id: 'preview-proposal-' + turn, summary: 'Log a run and a weigh-in; remove a stale Action',
        changes: [
          { n: 1, kind: 'session_create', collection: 'ledger_sessions', id: 'pv-s' + turn, before: null, auto: true,
            after: { type: 'cardio', date: t, cardioType: 'Running', distance: 5, distanceUnit: 'km', durationMin: 28, createdVia: 'claude' } },
          { n: 2, kind: 'session_create', collection: 'ledger_sessions', id: 'pv-w' + turn, before: null, auto: true,
            after: { type: 'weight', date: t, weightKg: 88.4, createdVia: 'claude' } },
          { n: 3, kind: 'action_delete', collection: 'ledger_commitments', id: 'b1', auto: false,
            before: { title: 'Renew the car insurance', date: t, status: 'not_done', time: null } },
          { n: 4, kind: 'action_update', collection: 'ledger_commitments', id: 'a3', auto: false,
            before: { title: 'Review Sam’s reading log', date: t }, patch: { date: tomorrow } },
        ],
      },
    } as unknown as T,
  };
}
