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
  collection, deleteDoc, doc, getDoc, getDocs, getFirestore, onSnapshot, query, serverTimestamp, setDoc,
  updateDoc, where, writeBatch,
} from '@react-native-firebase/firestore';
import * as Application from 'expo-application';
import { Alert } from 'react-native';

import { Action, FocusDoc, MorningPrimeRecord, Plan, Presets } from '../core/types';
import { TimelineEvent } from '../core/actions';

export type User = AuthUser;

const auth = () => getAuth(getApp());
const db = () => getFirestore(getApp());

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

export function watchMeta<T>(id: 'presets' | 'currentFocus', cb: (v: T | null) => void, onErr: OnErr): Stop {
  return onSnapshot(doc(db(), 'ledger_meta', id), (snap) => cb((snap.data() as T) || null), onErr);
}

// the day's weigh-in and body photo: Morning Prime's Move evidence
export function watchDaySessions(dateStr: string, cb: (types: string[]) => void, onErr: OnErr): Stop {
  const q = query(collection(db(), 'ledger_sessions'), where('date', '==', dateStr));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => String((d.data() as { type?: string }).type || '')));
  }, onErr);
}

// the day's calendar events, written by Ledger's server (ledger_calendar_days, read only)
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

export type { Presets, FocusDoc };

// ---- writes ----
//
// Firestore applies a write on the phone at once (the listeners see it straight away) and
// keeps it, across restarts, until the server has it. Its promise only settles when the
// server answers, which can take a long time on a weak connection, so nothing here waits for
// that: a write is queued and the call returns, the way Ledger's web app saves. A write the
// server refuses is said once, in an alert.
let lastAlert = 0;
function queued(p: Promise<unknown>): Promise<void> {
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

export async function writeFocus(d: FocusDoc): Promise<void> {
  await queued(setDoc(doc(db(), 'ledger_meta', 'currentFocus'), d));
}

// One field of the day's plan record, replaced as a whole; every other field stays. A day
// with no plan yet starts from the web's base record.
async function setPlanField(dateStr: string, plan: Plan | null, field: string, value: unknown): Promise<void> {
  const ref = doc(db(), 'ledger_plans', dateStr);
  if (plan) await queued(updateDoc(ref, { [field]: value }));
  else await queued(setDoc(ref, { restDay: false, trainingTypes: [], meals: [], [field]: value }));
}

export function savePrime(dateStr: string, plan: Plan | null, rec: MorningPrimeRecord): Promise<void> {
  return setPlanField(dateStr, plan, 'morningPrime', rec);
}

export function saveFocusBlock(dateStr: string, plan: Plan | null, fb: object | null): Promise<void> {
  return setPlanField(dateStr, plan, 'focusBlock', fb);
}
