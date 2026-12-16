// DESIGN PREVIEW ONLY. Metro uses this file instead of assistant.ts when the app is bundled
// for the web (`npm run preview`): Ask Claude's applies go to a small in-memory store, so the
// proposal card's Apply and Undo can be tried in a browser. Never part of the iPhone app.
import type { Docs, ListOp } from '../core/assistantApply';
import type { Rec } from '../core/assistant';
import { todayStr } from '../core/dates';

const T0 = todayStr();
const store: Record<string, Record<string, Rec>> = {
  ledger_commitments: {
    b1: { title: 'Renew the car insurance', date: T0, status: 'not_done', time: null, category: 'personal' },
    a3: { title: 'Review Sam’s reading log', date: T0, status: 'planned', category: 'family' },
  },
};
const coll = (c: string) => (store[c] = store[c] || {});

export const docs: Docs = {
  async get(c, id) { const r = coll(c)[id]; return r ? { ...r } : null; },
  async set(c, id, data) { coll(c)[id] = { ...data }; },
  async update(c, id, patch) { coll(c)[id] = { ...(coll(c)[id] || {}), ...patch }; },
  async del(c, id) { delete coll(c)[id]; },
  async where(c, field, value) { return Object.entries(coll(c)).filter(([, r]) => r[field] === value).map(([id, r]) => ({ ...r, id })); },
};
export const newItemId = (rid: string) => rid + '-i' + Math.random().toString(36).slice(2, 8);
export async function addHomeItems(): Promise<void> { /* the preview's Home lists stay as they are */ }

// the preview's Home writes: noted, so a proposal's Apply and Undo can be tried (nothing at Home changes)
export const homeWrites: string[] = [];
const note = (w: string) => { homeWrites.push(w); console.log('[preview home] ' + w); return Promise.resolve(); };
export const dailyItems = (rid: string, listRec: Rec | null, items: { id: string }[]) => note('daily ' + rid + (listRec ? ' (new list)' : '') + ' +' + items.length);
export const newRepeatId = (uid: string) => uid + '-rp' + Math.random().toString(36).slice(2, 8);
export const setRepeat = (uid: string, id: string) => note('repeat set ' + uid + '/' + id);
export const delRepeat = (uid: string, id: string) => note('repeat del ' + uid + '/' + id);
export const listBatch = (rid: string, ops: ListOp[]) => note('list ' + rid + ' ×' + ops.length);
export const templateStatus = (id: string, _me: string, status: string) => note('recurring ' + id + ' → ' + status);
