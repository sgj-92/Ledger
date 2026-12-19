// Word kept (core/wordKept.ts): the last 30 days' plans, set against the Actions, and Claude's take,
// kept by the server at ledger_meta/wordKept (functions/wordkept.js). Claude is asked when the card
// shows and the numbers have changed since its last take (once per session for each change), or
// on "Ask again"; the server rate-limits. If it isn't there or fails, the numbers stand alone.
import { useCallback, useEffect, useMemo, useState } from 'react';

import * as fb from './firebase';
import { callServer } from './server';
import { useStore } from './store';
import { addDays } from '../core/dates';
import type { Action, Plan } from '../core/types';
import { WK_DAYS, WK_MIN_SETTLED, WordKeptSummary, wkSettled, wordKeptBasis, wordKeptSummary } from '../core/wordKept';

export interface WordKeptTake { text: string; at: string; basis: string }
export type WkAsk = 'idle' | 'busy' | 'unavailable';

const asked = new Set<string>();       // bases asked about this session
let lastTake: WordKeptTake | null = null;

const atIso = (v: unknown): string => {
  if (typeof v === 'string') return v;
  const t = v as { toDate?: () => Date; seconds?: number } | null;
  if (t && typeof t.toDate === 'function') return t.toDate().toISOString();
  if (t && typeof t.seconds === 'number') return new Date(t.seconds * 1000).toISOString();
  return '';
};

export function useWordKept(opts: { ask: boolean }): {
  summary: WordKeptSummary | null; take: WordKeptTake | null; ask: WkAsk; askAgain: () => void;
} {
  const { today, gate, plan, actions: todays } = useStore();
  const [plans, setPlans] = useState<Record<string, Plan> | null>(null);
  // every Action dated from the window's start on (one moved later is still found); null until read,
  // so nothing reads as deleted before the list is in
  const [range, setRange] = useState<Action[] | null>(null);
  const [stored, setStored] = useState<WordKeptTake | null>(lastTake);
  const [ask, setAsk] = useState<WkAsk>('idle');
  const ready = gate === 'ready';

  useEffect(() => {
    if (!ready) return;
    // the day after the window's first day is inside it; the training grace needs no more
    return fb.watchPlans(addDays(today, -WK_DAYS), today, setPlans, () => setPlans({}));
  }, [ready, today]);
  useEffect(() => {
    if (!ready) return;
    return fb.watchRangeActions(addDays(today, -WK_DAYS), '9999-12-31', setRange, () => setRange(null));
  }, [ready, today]);
  useEffect(() => {
    if (!ready) return;
    return fb.watchMeta<Record<string, unknown>>('wordKept', (d) => {
      if (!d || typeof d.text !== 'string' || !d.text) return;
      const t = { text: d.text, at: atIso(d.at), basis: typeof d.basis === 'string' ? d.basis : '' };
      lastTake = t;
      setStored(t);
    }, () => {});
  }, [ready]);

  const summary = useMemo(() => {
    if (!plans || !range) return null;
    const byId: Record<string, Action> = {};
    range.forEach((a) => { byId[a.id] = a; });
    todays.forEach((a) => { byId[a.id] = a; });     // today's, as the app has them now
    return wordKeptSummary({ ...plans, ...(plan ? { [today]: plan } : {}) }, Object.keys(byId).map((k) => byId[k]), today);
  }, [plans, plan, range, todays, today]);
  const basis = summary ? wordKeptBasis(summary) : '';

  const request = useCallback(async (s: WordKeptSummary, b: string) => {
    asked.add(b);
    setAsk('busy');
    const r = await callServer<{ text?: string; at?: string }>('wordKept', { summary: s as unknown as Record<string, unknown>, basis: b });
    if (r.ok && r.body && typeof r.body.text === 'string' && r.body.text) {
      const t = { text: r.body.text, at: atIso(r.body.at) || new Date().toISOString(), basis: b };
      lastTake = t;
      setStored(t);
      setAsk('idle');
    } else if (r.status === 429) {
      setAsk('idle');                     // asked too recently: the last take stands
    } else {
      setAsk('unavailable');
    }
  }, []);

  useEffect(() => {
    if (!opts.ask || !summary || !basis) return;
    if (wkSettled(summary) < WK_MIN_SETTLED) return;
    if (stored && stored.basis === basis) return;
    if (asked.has(basis)) return;
    request(summary, basis);
  }, [opts.ask, summary, basis, stored, request]);

  const askAgain = useCallback(() => {
    if (summary && ask !== 'busy') request(summary, basis);
  }, [summary, basis, ask, request]);

  return { summary, take: stored, ask, askAgain };
}
