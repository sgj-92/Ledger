// The Comms sweep and its Replies Action (index.html "Comms sweep", 2026-11-04, and "the
// Replies Action", 2026-11-06). Each day's names sit on that day's plan (plan.sweep); anything
// not replied to carries forward for 14 days. The Replies Action follows the list: made when
// a name is noted, moved on with what's left, done once everyone is replied to, open again
// when a name is added. Pure: these build the records to write.
import { Action, Plan } from './types';
import { addDays, fmtDate } from './dates';

export const SWEEP_DEFAULT_CHANNELS = ['WhatsApp Personal', 'WhatsApp Business', 'Email', 'Text', 'LinkedIn', 'Instagram', 'Voicemail'];
export const SWEEP_CARRY_DAYS = 14;

export interface SweepItem { id: string; name: string; channel: string | null; done: boolean; doneAt: string | null; at?: string; src?: string; starred?: boolean }
export interface SweepRec { items?: SweepItem[]; checked?: string[]; sweptAt?: string; updatedAt?: string; [k: string]: unknown }
export interface SweepRow { date: string; item: SweepItem; carried: boolean }
export type Plans = Record<string, Plan | null | undefined>;

export function sweepChannels(presets: { [k: string]: unknown } | null): string[] {
  const c = presets && Array.isArray(presets.sweepChannels)
    ? (presets.sweepChannels as unknown[]).filter((x): x is string => typeof x === 'string' && !!x.trim()) : null;
  return c && c.length ? c : SWEEP_DEFAULT_CHANNELS.slice();
}

export function sweepOf(plans: Plans, dateStr: string): SweepRec {
  const p = plans[dateStr];
  return (p && (p.sweep as SweepRec)) || {};
}

// a day's list: what's still open from the days before (oldest first), then that day's own
export function sweepList(plans: Plans, dateStr: string): SweepRow[] {
  const out: SweepRow[] = [];
  for (let i = SWEEP_CARRY_DAYS; i >= 1; i--) {
    const d = addDays(dateStr, -i);
    (sweepOf(plans, d).items || []).forEach((it) => {
      // still open, or replied to on this day (so a tick doesn't make it vanish)
      if (!it.done || (it.doneAt && fmtDate(new Date(it.doneAt)) === dateStr)) out.push({ date: d, item: it, carried: true });
    });
  }
  (sweepOf(plans, dateStr).items || []).forEach((it) => out.push({ date: dateStr, item: it, carried: false }));
  return out;
}

export function sweepCounts(plans: Plans, dateStr: string) {
  const list = sweepList(plans, dateStr);
  const open = list.filter((x) => !x.item.done);
  return { list, open, done: list.length - open.length };
}

// every change builds on the day's sweep as it is
export function sweepPatch(sw: SweepRec | undefined, fn: (sw: { items: SweepItem[]; checked: string[] } & SweepRec) => void, nowIso: string): SweepRec {
  const next = { ...(sw || {}), items: ((sw && sw.items) || []).map((x) => ({ ...x })), checked: ((sw && sw.checked) || []).slice() };
  fn(next);
  next.updatedAt = nowIso;
  return next;
}

export function newSweepId(): string {
  return 'l' + Math.random().toString(36).slice(2, 10);
}
export function addEntries(entries: { name: string; channel: string | null }[], nowIso: string, makeId: () => string = newSweepId) {
  return (sw: { items: SweepItem[] }) => {
    entries.slice(0, 60).forEach((e) => {
      sw.items.push({ id: makeId(), name: String(e.name).slice(0, 80), channel: e.channel ? String(e.channel).slice(0, 40) : null, done: false, doneAt: null, at: nowIso });
    });
  };
}
export const tickItem = (id: string, nowIso: string) => (sw: { items: SweepItem[] }) => {
  sw.items.forEach((x) => { if (x.id === id) { x.done = !x.done; x.doneAt = x.done ? nowIso : null; } });
};
export const removeItem = (id: string) => (sw: { items: SweepItem[] }) => { sw.items = sw.items.filter((x) => x.id !== id); };
export const starItem = (id: string) => (sw: { items: SweepItem[] }) => { sw.items.forEach((x) => { if (x.id === id) x.starred = !x.starred; }); };
export const checkChannel = (ch: string, on: boolean) => (sw: { checked: string[] }) => {
  sw.checked = sw.checked.filter((c) => c !== ch);
  if (on) sw.checked.push(ch);
};
export const markReplied = (ids: string[], nowIso: string) => (sw: { items: SweepItem[] }) => {
  sw.items.forEach((i) => { if (ids.includes(i.id) && !i.done) { i.done = true; i.doneAt = nowIso; } });
};
// the open names of a list, by the day they sit on (the Replies Action ticked off)
export function openByDate(list: SweepRow[]): Record<string, string[]> {
  const by: Record<string, string[]> = {};
  list.forEach((x) => { if (!x.item.done) (by[x.date] = by[x.date] || []).push(x.item.id); });
  return by;
}

// one item per line, list marks stripped (hbParse)
export function lines(text: string): string[] {
  return String(text || '').split(/\r?\n/).map((line) => line
    .replace(/^\s*(?:[-*•·‣▪◦–—+>]+\s*)?(?:\[[ xX✓]?\]\s*)?(?:\(?\d{1,3}[.)\]:]\s+)?/, '')
    .replace(/\s+/g, ' ').trim()).filter(Boolean);
}
// "James — WhatsApp", "Sarah, email", "Tom (LinkedIn)", "Ana: text" or "Mo WhatsApp" (one of
// his channels as the last words); otherwise the channel chosen above the field
export function sweepParse(text: string, fallback: string | null, chans: string[]): { name: string; channel: string | null }[] {
  const known = (c: string) => chans.find((x) => x.toLowerCase() === c.toLowerCase()) || c;
  const isKnown = (c: string) => chans.some((x) => x.toLowerCase() === c.toLowerCase());
  return lines(text).map((line) => {
    let name = line, ch: string | null = null;
    const m = line.match(/^(.+?)(?:\s+[-–—]\s+|\s*[–—]\s*|\s*,\s*|\s*:\s*|\s*\()(.+?)\)?$/);
    if (m && m[1].trim() && m[2].trim() && (!fallback || isKnown(m[2].trim()))) { name = m[1].trim(); ch = known(m[2].trim()); } else {
      for (const c of chans) {
        const tail = ' ' + c.toLowerCase();
        if (line.length > tail.length && line.toLowerCase().slice(-tail.length) === tail) { ch = c; name = line.slice(0, -tail.length).trim(); break; }
      }
    }
    return { name: name.slice(0, 80), channel: ch || fallback || null };
  }).filter((e) => e.name);
}

export function sweepFromLabel(dateStr: string, today: string): string {
  if (dateStr === addDays(today, -1)) return 'from yesterday';
  return 'from ' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(dateStr + 'T12:00:00').getDay()];
}

// by channel, in his channel order (others after, then no channel); starred, then open, then done
export function sweepGroups(list: SweepRow[], order: string[]) {
  const by: Record<string, SweepRow[]> = {};
  const keys: string[] = [];
  list.forEach((x) => { const k = x.item.channel || ''; if (!by[k]) { by[k] = []; keys.push(k); } by[k].push(x); });
  const rank = (k: string) => (!k ? 9999 : order.indexOf(k) < 0 ? 5000 : order.indexOf(k));
  keys.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
  return keys.map((k) => {
    const open = by[k].filter((x) => !x.item.done);
    const rows = [...open.filter((x) => x.item.starred), ...open.filter((x) => !x.item.starred), ...by[k].filter((x) => x.item.done)];
    return { channel: k, rows, open: open.length };
  });
}

// a channel says Personal or Business when its name does
export function sweepCategoryOf(ch: string | null): 'business' | 'personal' | null {
  return /business|work|linkedin/i.test(ch || '') ? 'business' : /personal/i.test(ch || '') ? 'personal' : null;
}
export function replyActionTitle(it: SweepItem): string {
  return ('Reply to ' + it.name + (it.channel ? ' (' + it.channel + ')' : '')).slice(0, 200);
}
// something that will run on: a conversation, Needs me, on its channel (sweepToComms)
export function sweepConversation(it: SweepItem, nowIso: string): Record<string, unknown> {
  const ch = it.channel || '';
  const src = /whatsapp/i.test(ch) ? 'whatsapp' : /mail/i.test(ch) ? 'email' : /call|voicemail|phone/i.test(ch) ? 'phone' : 'other';
  return {
    title: it.name.slice(0, 120), matterId: null, participants: [{ name: it.name.slice(0, 120), role: '' }],
    category: sweepCategoryOf(ch) || 'personal', tags: [], channel: src, externalRef: null, attentionState: 'needs_me', waitingOn: '',
    capturedAt: nowIso, lastActivityAt: nowIso, nextFollowUpAt: null, summary: '', notes: '',
    log: [{ at: nowIso, kind: 'state', text: 'Started · Needs me' }, { at: nowIso, kind: 'received', text: 'From the sweep' + (ch ? ' · ' + ch : '') }],
    createdAt: nowIso, updatedAt: nowIso,
  };
}

// ---- the Replies Action (reconcileSweepAction) ----
export type ReplyJob =
  | { kind: 'save'; id: string; record: Omit<Action, 'id'>; isNew: boolean }
  | { kind: 'markAll'; actionId: string; setDoneAt: boolean }
  | { kind: 'delete'; id: string }
  | { kind: 'none' };

export function reconcileReplies(today: string, plans: Plans, sweepActions: Action[], nowIso: string): ReplyJob {
  const c = sweepCounts(plans, today);
  const act = sweepActions.find((x) => x.date === today) || null;
  if (!act) {
    if (!c.open.length) return { kind: 'none' };                    // nobody waiting: no Action
    const prev = sweepActions.filter((x) => x.date < today && x.status !== 'completed').sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (prev) {
      const { id, ...rest } = prev;
      return { kind: 'save', id, record: { ...rest, date: today, status: 'planned' }, isNew: false };
    }
    return {
      kind: 'save', id: 'sweep-' + today, isNew: true,
      record: { date: today, originalDate: today, title: 'Replies', category: 'communicate', status: 'planned', priorityId: null, minVersion: null,
        disruptionReason: null, sourceType: 'sweep', createdAt: nowIso },
    };
  }
  const { id, ...rest } = act;
  if (act.status === 'completed' && c.open.length) {
    const since = String(act.sweepDoneAt || '');
    // a name noted after it was done opens it again; done another way, it marks the rest replied
    if (since && c.open.some((x) => (x.item.at || '') > since)) return { kind: 'save', id, record: { ...rest, status: 'planned', sweepDoneAt: null }, isNew: false };
    return { kind: 'markAll', actionId: id, setDoneAt: !since };
  }
  if (act.status !== 'completed' && c.list.length && !c.open.length) return { kind: 'save', id, record: { ...rest, status: 'completed', sweepDoneAt: nowIso }, isNew: false };
  if (act.status !== 'completed' && !c.list.length) return { kind: 'delete', id };
  return { kind: 'none' };
}
