// Ledger Native's one connection to Firebase: the native SDKs (React Native Firebase), the
// same project and the same Firestore rules as the web app. Nothing here holds a secret:
// the project's configuration comes from GoogleService-Info.plist.
//
// Identity: Firebase Auth. Role: ledger_users/<uid>.role, granted on the server only. Owner
// data is read only after the role is confirmed as owner (CLAUDE.md, "Persistence").

import { getApp } from '@react-native-firebase/app';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut as fbSignOut,
} from '@react-native-firebase/auth';
import type { User as AuthUser } from '@react-native-firebase/auth';
import {
  collection, deleteDoc, doc, documentId, getCountFromServer, getDoc, getDocs, getFirestore, onSnapshot, query, serverTimestamp, setDoc,
  updateDoc, where, writeBatch, limit,
} from '@react-native-firebase/firestore';
import * as Application from 'expo-application';
import { Alert } from 'react-native';

import { Action, FocusDoc, MorningPrimeRecord, Plan, Presets } from '../core/types';
import { TimelineEvent } from '../core/actions';

export type User = AuthUser;

const auth = () => getAuth(getApp());
// exported for the data modules beside this one (data/reviews.ts …); the same project and rules
export const db = () => getFirestore(getApp());

export function watchAuth(cb: (u: User | null) => void): () => void {
  return onAuthStateChanged(auth(), cb);
}

export async function signIn(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth(), email.trim(), password);
}

export async function signOut(): Promise<void> {
  await fbSignOut(auth());
}

export async function roleOf(uid: string): Promise<string | null> {
  const snap = await getDoc(doc(db(), 'ledger_users', uid));
  const data = snap.data() as { role?: string } | undefined;
  return (data && data.role) || null;
}

// ---- this phone's id, for the focus record's sourceDeviceId ----
let deviceIdCache: string | null = null;
export async function deviceId(): Promise<string> {
  if (deviceIdCache) return deviceIdCache;
  let raw: string | null = null;
  try { raw = await Application.getIosIdForVendorAsync(); } catch { raw = null; }
  const clean = (raw || '').replace(/[^A-Za-z0-9]/g, '');
  deviceIdCache = clean ? ('n' + clean).slice(0, 40) : 'n' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return deviceIdCache;
}

// ---- live reads (owner only; started after the role check) ----
type Stop = () => void;
type OnErr = (e: Error) => void;

export function watchDayActions(dateStr: string, cb: (list: Action[]) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_commitments'), where('date', '==', dateStr));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Action, 'id'>), id: d.id }) as Action));
  }, onErr);
}

export function watchPlan(dateStr: string, cb: (p: Plan | null) => void, onErr: OnErr): Stop {
  return onSnapshot(doc(db(), 'ledger_plans', dateStr), (snap) => {
    const data = snap.data();
    cb(data ? ({ ...(data as object), date: dateStr } as Plan) : null);
  }, onErr);
}

// the plans of a run of days (the sweep carries names for 14 days), keyed by date
export function watchPlans(from: string, to: string, cb: (plans: Record<string, Plan>) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_plans'), where(documentId(), '>=', from), where(documentId(), '<=', to));
  return onSnapshot(q, (snap) => {
    const out: Record<string, Plan> = {};
    snap.docs.forEach((d) => { out[d.id] = { ...(d.data() as object), date: d.id } as Plan; });
    cb(out);
  }, onErr);
}

// a week's Actions (the Plan tab), and its calendar days, keyed by date
export function watchRangeActions(from: string, to: string, cb: (list: Action[]) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_commitments'), where('date', '>=', from), where('date', '<=', to));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Action, 'id'>), id: d.id }) as Action));
  }, onErr);
}
// the Actions linked to a conversation or a matter (the Comms detail), or to an S&J client or team
// member (its page; one field, so no composite index)
export function watchLinkedActions(field: 'conversationId' | 'matterId' | 'clientId' | 'teamId', id: string, cb: (list: Action[]) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_commitments'), where(field, '==', id));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Action, 'id'>), id: d.id }) as Action));
  }, onErr);
}
export function watchOutcomeActions(outcomeId: string, cb: (list: Action[]) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_commitments'), where('outcomeId', '==', outcomeId));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Action, 'id'>), id: d.id }) as Action));
  }, onErr);
}
export function watchCalendarDays(from: string, to: string, cb: (days: Record<string, unknown[]>) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_calendar_days'), where(documentId(), '>=', from), where(documentId(), '<=', to));
  return onSnapshot(q, (snap) => {
    const out: Record<string, unknown[]> = {};
    snap.docs.forEach((d) => { const x = d.data() as { events?: unknown[] }; out[d.id] = Array.isArray(x.events) ? x.events : []; });
    cb(out);
  }, onErr);
}

export function watchMeta<T>(id: 'presets' | 'currentFocus' | 'reminders' | 'wordKept', cb: (v: T | null) => void, onErr: OnErr): Stop {
  return onSnapshot(doc(db(), 'ledger_meta', id), (snap) => cb((snap.data() as T) || null), onErr);
}

// the day's weigh-in and body photo: Morning Prime's Move evidence
export interface Session { id: string; type: string; date: string; [k: string]: unknown }
export function watchDaySessions(dateStr: string, cb: (list: Session[]) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_sessions'), where('date', '==', dateStr));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as Session));
  }, onErr);
}
// a session record (the weigh-in, the food diary, a training log), whole, under its id
export async function saveSession(id: string | null, rec: Record<string, unknown>): Promise<string> {
  const ref = id ? doc(db(), 'ledger_sessions', id) : doc(collection(db(), 'ledger_sessions'));
  const { id: _drop, ...data } = rec;
  await queued(setDoc(ref, data));
  return ref.id;
}

export async function deleteSession(id: string): Promise<void> {
  await queued(deleteDoc(doc(db(), 'ledger_sessions', id)));
}

// the day's calendar events, written by Ledger's server (ledger_calendar_days, read only)
// Me: every session but the body photos (each carries its picture), live; a photo's day and
// counts come from the month's own sessions and a count (sessions by type: one field, no index)
export const SESSION_TYPES = ['padel', 'resistance', 'cardio', 'hiit', 'yoga', 'weight', 'steps', 'nutrition', 'symptom', 'gluten', 'running', 'gym'];
export function watchSessionsNoPhotos(cb: (list: Session[]) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_sessions'), where('type', 'in', SESSION_TYPES));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Session, 'id'>), id: d.id }) as Session)), onErr);
}
export function watchRangeSessions(from: string, to: string, cb: (list: Session[]) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_sessions'), where('date', '>=', from), where('date', '<=', to));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Session, 'id'>), id: d.id }) as Session)), onErr);
}
export async function countSessions(type: string): Promise<number> {
  const snap = await getCountFromServer(query(collection(db(), 'ledger_sessions'), where('type', '==', type)));
  return snap.data().count;
}
// the days' outcomes (ledger_day_status/<date>), keyed by date
export function watchDayStatus(from: string, to: string, cb: (days: Record<string, Record<string, unknown>>) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_day_status'), where(documentId(), '>=', from), where(documentId(), '<=', to));
  return onSnapshot(q, (snap) => {
    const out: Record<string, Record<string, unknown>> = {};
    snap.docs.forEach((d) => { out[d.id] = d.data() as Record<string, unknown>; });
    cb(out);
  }, onErr);
}
// how many times each Action has moved (Progress → Following through); a one-off read
export async function moveCounts(uid: string): Promise<Record<string, number>> {
  const snap = await getDocs(query(collection(db(), 'ledger_action_updates'), where('ownerUid', '==', uid), where('type', '==', 'moved'), limit(3000)));
  const out: Record<string, number> = {};
  snap.docs.forEach((d) => { const a = String((d.data() as { actionId?: string }).actionId || ''); if (a) out[a] = (out[a] || 0) + 1; });
  return out;
}
export function watchCalendarDay(dateStr: string, cb: (events: unknown[]) => void, onErr: OnErr): Stop {
  return onSnapshot(doc(db(), 'ledger_calendar_days', dateStr), (snap) => {
    const data = snap.data() as { events?: unknown[] } | undefined;
    cb(data && Array.isArray(data.events) ? data.events : []);
  }, onErr);
}

// Unfinished Actions, for the Backlog (the screen keeps the ones from earlier days)
export function watchUnfinished(cb: (list: Action[]) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_commitments'), where('status', 'in', ['planned', 'partial', 'not_done', 'disrupted']));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Action, 'id'>), id: d.id }) as Action));
  }, onErr);
}

// A whole small collection, live, with each record's id (the sheet's pick lists:
// ledger_sj, ledger_weeks, ledger_priorities, ledger_matters, ledger_conversations)
export type ListName = 'ledger_sj' | 'ledger_weeks' | 'ledger_priorities' | 'ledger_matters' | 'ledger_conversations' | 'ledger_people' | 'ledger_meals'
  | 'ledger_life_context' | 'ledger_focus' | 'ledger_challenges' | 'ledger_quarters';
export function watchList<T>(name: ListName, cb: (list: (T & { id: string })[]) => void, onErr: OnErr): Stop {
  return onSnapshot(collection(db(), name), (snap) => {
    cb(snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })));
  }, onErr);
}

// An Action's private updates: its notes and the facts Ledger records (ledger_action_updates)
export interface RawUpdate { id: string; type: string; actorRole?: string; text?: string | null; metadata?: Record<string, unknown>; at: number }
export function watchActionUpdates(uid: string, actionId: string, cb: (list: RawUpdate[]) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_action_updates'), where('ownerUid', '==', uid), where('actionId', '==', actionId));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => {
      const x = d.data({ serverTimestamps: 'estimate' }) as { type?: string; actorRole?: string; text?: string | null; metadata?: Record<string, unknown>;
        createdAt?: { toMillis?: () => number } | string };
      const c = x.createdAt;
      const at = c && typeof c === 'object' && typeof c.toMillis === 'function' ? c.toMillis() : typeof c === 'string' ? Date.parse(c) || Date.now() : Date.now();
      return { id: d.id, type: String(x.type || ''), actorRole: x.actorRole, text: x.text ?? null, metadata: x.metadata || {}, at };
    }));
  }, onErr);
}

// An Action's photos and PDFs (core/media.ts has the shapes), live, as raw records
type Raw = Record<string, unknown> & { id: string };
export function watchActionMedia(actionId: string, kind: 'photos' | 'files', cb: (list: Raw[]) => void, onErr: OnErr): Stop {
  return onSnapshot(collection(db(), 'ledger_commitments', actionId, kind), (snap) => {
    cb(snap.docs.map((d) => ({ ...(d.data() as object), id: d.id })));
  }, onErr);
}
// a PDF's bytes, joined from its parts
export async function actionFileData(actionId: string, fileId: string, parts: number): Promise<string> {
  const snaps = await Promise.all(Array.from({ length: parts }, (_, k) => getDoc(doc(db(), 'ledger_commitments', actionId, 'files', fileId, 'parts', String(k)))));
  return snaps.map((s) => {
    const d = s.data() as { data?: unknown } | undefined;
    if (!d || typeof d.data !== 'string') throw new Error('a part is missing');
    return d.data;
  }).join('');
}

// one Comms record, live (the next-step sheet's conversation)
export function watchRecord<T>(name: 'ledger_conversations' | 'ledger_matters', id: string, cb: (v: (T & { id: string }) | null) => void, onErr: OnErr): Stop {
  return onSnapshot(doc(db(), name, id), (d) => cb(d.exists() ? { ...(d.data() as T), id: d.id } : null), onErr);
}
export async function getRecord<T>(name: 'ledger_conversations' | 'ledger_matters', id: string): Promise<(T & { id: string }) | null> {
  try {
    const d = await getDoc(doc(db(), name, id));
    return d.exists() ? { ...(d.data() as T), id: d.id } : null;
  } catch { return null; }
}

export type { Presets, FocusDoc };

// ---- writes ----
//
// Firestore applies a write on the phone at once (the listeners see it straight away) and
// keeps it, across restarts, until the server has it. Its promise only settles when the
// server answers, which can take a long time on a weak connection, so nothing here waits for
// that: a write is queued and the call returns, the way Ledger's web app saves. A write the
// server refuses is said once, in an alert.
let lastAlert = 0;
export function queued(p: Promise<unknown>): Promise<void> {
  p.catch(() => {
    if (Date.now() - lastAlert < 10000) return;
    lastAlert = Date.now();
    Alert.alert('Couldn’t save', 'Ledger didn’t accept the last change. Check it in Ledger, and try again.');
  });
  return Promise.resolve();
}

// An Action change: the changed fields only (updateDoc keeps every other field), and its
// timeline facts in the same batch, as ledger_action_updates' rules expect them.
export async function saveActionChange(uid: string, actionId: string, patch: Record<string, unknown>, events: TimelineEvent[]): Promise<void> {
  if (!Object.keys(patch).length) return;
  const b = writeBatch(db());
  b.update(doc(db(), 'ledger_commitments', actionId), patch);
  const stamp = Date.now().toString(36);
  events.forEach((e, i) => {
    b.set(doc(db(), 'ledger_action_updates', `${actionId}_${stamp}_${e.type}`), {
      actionId, ownerUid: uid, type: e.type, actorUid: uid, actorRole: 'system', text: null,
      metadata: { order: i, ...e.metadata }, createdAt: serverTimestamp(),
    });
  });
  await queued(b.commit());
}

export async function createAction(item: Omit<Action, 'id'>): Promise<string> {
  const ref = doc(collection(db(), 'ledger_commitments'));
  await queued(setDoc(ref, item));
  return ref.id;
}

// A done Action's pinned reminders have done their job (cleanupPinsForCompletedAction)
export async function cleanupPins(actionId: string): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db(), 'ledger_pins'), where('linkedActionId', '==', actionId)));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch { /* best effort, as on the web */ }
}

// a private note on an Action (Ledger's auSend): the owner's words, never a state change
export async function addActionNote(uid: string, actionId: string, text: string): Promise<void> {
  const ref = doc(collection(db(), 'ledger_action_updates'));
  await queued(setDoc(ref, {
    actionId, ownerUid: uid, type: 'comment', actorUid: uid, actorRole: 'owner', text: text.trim().slice(0, 500),
    metadata: {}, createdAt: serverTimestamp(),
  }));
}

// the Action's own checklist, saved at each tick (saveActionChecklist)
export async function saveChecklist(actionId: string, items: unknown[]): Promise<void> {
  await queued(updateDoc(doc(db(), 'ledger_commitments', actionId), { checklist: items }));
}

// Pin now: Ledger's server sends it to his devices (onPinCreated)
export async function createPin(uid: string, text: string, actionId: string | null, date: string | null): Promise<void> {
  await queued(setDoc(doc(collection(db(), 'ledger_pins')), {
    ownerUid: uid, text: text.slice(0, 500), note: '', linkedActionId: actionId, linkedDate: date,
    createdAt: new Date().toISOString(), status: 'pending', sentAt: null,
  }));
}

export async function deleteAction(actionId: string): Promise<void> {
  await queued(deleteDoc(doc(db(), 'ledger_commitments', actionId)));
}
// Undo: the record put back as it was, under the same id
export async function restoreAction(a: Action): Promise<void> {
  const { id, ...rest } = a;
  await queued(setDoc(doc(db(), 'ledger_commitments', id), rest));
}

// reminders go off in the timezone he's in (saveRemindCfg brings the device's along)
// the daily reminders (Morning Prime's among them), whole: the caller builds on the stored record
export async function saveReminders(cfg: Record<string, unknown>): Promise<void> {
  await queued(setDoc(doc(db(), 'ledger_meta', 'reminders'), cfg));
}
export async function ensureReminderTz(tz: string): Promise<void> {
  try {
    const snap = await getDoc(doc(db(), 'ledger_meta', 'reminders'));
    const cur = snap.data() as { tz?: string } | undefined;
    if (cur && cur.tz === tz) return;
    await queued(setDoc(doc(db(), 'ledger_meta', 'reminders'), { tz, updatedAt: new Date().toISOString() }, { merge: true }));
  } catch { /* the server falls back to its own zone */ }
}

// the changed fields of a conversation, a matter, a person or an S&J record; the rest of the record stays
export type CommsName = 'ledger_conversations' | 'ledger_matters' | 'ledger_people' | 'ledger_sj' | 'ledger_priorities' | 'ledger_focus' | 'ledger_life_context';
export async function patchRecord(name: CommsName, id: string, patch: Record<string, unknown>): Promise<void> {
  await queued(updateDoc(doc(db(), name, id), patch));
}

// a new record under a new id (a conversation or person from the sweep, an Action with a
// known id such as the Replies Action, sweep-<date>)
export async function createRecord(name: 'ledger_conversations' | 'ledger_people', rec: Record<string, unknown>): Promise<void> {
  await queued(setDoc(doc(collection(db(), name)), rec));
}
// a new id for a record, so a sheet can open what it has just made
export function newRecordId(name: CommsName): string { return doc(collection(db(), name)).id; }
// a whole record under its id (a new conversation or matter, Quick capture's lines, a person)
export async function setRecord(name: CommsName, id: string, rec: Record<string, unknown>): Promise<void> {
  const { id: _drop, ...data } = rec;
  await queued(setDoc(doc(db(), name, id), data));
}
export async function deleteRecord(name: 'ledger_people' | 'ledger_priorities' | 'ledger_focus' | 'ledger_life_context', id: string): Promise<void> {
  await queued(deleteDoc(doc(db(), name, id)));
}
export async function setAction(id: string, rec: Omit<Action, 'id'>): Promise<void> {
  await queued(setDoc(doc(db(), 'ledger_commitments', id), rec));
}
// one field of Ledger's settings (ledger_meta/presets), the rest kept
export async function setPresetField(field: string, value: unknown): Promise<void> {
  await queued(setDoc(doc(db(), 'ledger_meta', 'presets'), { [field]: value }, { merge: true }));
}

// leaving a category gives up its place in that section's order on its day (dropFromGroupOrder)
export async function dropGroupOrder(dateStr: string, key: string, actionId: string): Promise<void> {
  try {
    const ref = doc(db(), 'ledger_plans', dateStr);
    const snap = await getDoc(ref);
    const go = (snap.data() as { groupOrder?: Record<string, string[]> } | undefined)?.groupOrder;
    if (!go || !Array.isArray(go[key]) || !go[key].includes(actionId)) return;
    await queued(updateDoc(ref, { ['groupOrder.' + key]: go[key].filter((x) => x !== actionId) }));
  } catch { /* the order is a hint; a stale one is harmless */ }
}

export async function writeFocus(d: FocusDoc): Promise<void> {
  await queued(setDoc(doc(db(), 'ledger_meta', 'currentFocus'), d));
}

// One field of the day's plan record, replaced as a whole; every other field stays. A day
// with no plan yet starts from the web's base record.
export async function setPlanField(dateStr: string, plan: Plan | null, field: string, value: unknown): Promise<void> {
  const ref = doc(db(), 'ledger_plans', dateStr);
  if (plan) await queued(updateDoc(ref, { [field]: value }));
  else await queued(setDoc(ref, { restDay: false, trainingTypes: [], meals: [], [field]: value }));
}

// the week's outcomes, replaced whole on the week's record (saveWeekOutcomes); the reviews
// and anything else on it are kept
export async function saveWeekOutcomes(ws: string, outcomes: unknown[], isNew: boolean): Promise<void> {
  const t = new Date().toISOString();
  await queued(setDoc(doc(db(), 'ledger_weeks', ws), { outcomes, updatedAt: t, ...(isNew ? { createdAt: t } : {}) }, { merge: true }));
}
// one Action's own fields (no timeline facts): an outcome removed stops being named
export async function patchAction(id: string, patch: Record<string, unknown>): Promise<void> {
  await queued(updateDoc(doc(db(), 'ledger_commitments', id), patch));
}
// meal ideas (ledger_meals): { text, createdAt }
export async function saveMealIdea(id: string | null, rec: { text: string; createdAt: string }): Promise<void> {
  const ref = id ? doc(db(), 'ledger_meals', id) : doc(collection(db(), 'ledger_meals'));
  await queued(setDoc(ref, rec));
}
export async function deleteMealIdea(id: string): Promise<void> {
  await queued(deleteDoc(doc(db(), 'ledger_meals', id)));
}

// several fields of a day's plan at once, each replaced whole, the rest of the record kept
// a photo on an Action: one document, its JPEG inside
export async function addActionPhoto(uid: string, actionId: string, data: string): Promise<void> {
  await queued(setDoc(doc(collection(db(), 'ledger_commitments', actionId, 'photos')), {
    data, mediaType: 'image/jpeg', byUid: uid, createdAt: new Date().toISOString(),
  }));
}
export async function deleteActionPhoto(actionId: string, photoId: string): Promise<void> {
  await queued(deleteDoc(doc(db(), 'ledger_commitments', actionId, 'photos', photoId)));
}
// a PDF on an Action: its parts and its listing in one batch, so it is listed only when whole
export async function addActionFile(uid: string, actionId: string, f: { name: string; size: number; parts: string[] }): Promise<void> {
  const ref = doc(collection(db(), 'ledger_commitments', actionId, 'files'));
  const b = writeBatch(db());
  f.parts.forEach((data, i) => b.set(doc(db(), 'ledger_commitments', actionId, 'files', ref.id, 'parts', String(i)), { i, data }));
  b.set(ref, { name: f.name, size: f.size, mediaType: 'application/pdf', parts: f.parts.length, byUid: uid, createdAt: new Date().toISOString() });
  await queued(b.commit());
}
export async function deleteActionFile(actionId: string, fileId: string, parts: number): Promise<void> {
  const b = writeBatch(db());
  b.delete(doc(db(), 'ledger_commitments', actionId, 'files', fileId));
  for (let k = 0; k < parts; k++) b.delete(doc(db(), 'ledger_commitments', actionId, 'files', fileId, 'parts', String(k)));
  await queued(b.commit());
}

export async function setPlanFields(dateStr: string, plan: Plan | null, patch: Record<string, unknown>): Promise<void> {
  const ref = doc(db(), 'ledger_plans', dateStr);
  if (plan) await queued(updateDoc(ref, patch));
  else await queued(setDoc(ref, { restDay: false, trainingTypes: [], meals: [], ...patch }));
}

export function savePrime(dateStr: string, plan: Plan | null, rec: MorningPrimeRecord): Promise<void> {
  return setPlanField(dateStr, plan, 'morningPrime', rec);
}

export function saveFocusBlock(dateStr: string, plan: Plan | null, fb: object | null): Promise<void> {
  return setPlanField(dateStr, plan, 'focusBlock', fb);
}
