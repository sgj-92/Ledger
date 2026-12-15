// Home's live state for the native app (index.html startHomeData, homeSyncItems, reconcileHome).
// Behind the owner gate: membership is confirmed from the server first, and only then are
// Home's records read. Everything here was written by the people at Home, so the screens show
// it as text. Done from a row shows at once and is written once Undo has passed.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';

import { useStore } from './store';
import * as hd from './home';
import type { Action } from '../core/types';
import type { DailyCfg, HomeCtx, HomeItem, HomeMember, HomeReq, MealsDoc, Ongoing, Template } from '../core/home';
import { byNewest, dailyPeople, followsAction, isOpen, mealsWeeks, missingSettled, nameOf, visible, wanted } from '../core/home';

export type HomeState = 'loading' | 'none' | 'ready';
interface Home {
  state: HomeState;
  me: string;
  homeId: string;
  ctx: HomeCtx;
  member: HomeMember | null;
  reqs: HomeReq[];
  lists: HomeReq[];
  dailyLists: HomeReq[];
  ongoing: Ongoing[];
  recurring: Template[];
  daily: DailyCfg[];
  meals: Record<string, MealsDoc | null>;
  items: Record<string, HomeItem[]>;
  pending: Record<string, true>;
  find: (id: string) => HomeReq | null;
  watchExtra: (id: string | null) => void;
  linkedAction: (r: HomeReq) => Action | null;
  finish: (r: HomeReq, quiet?: boolean) => Promise<void>;
  tickDone: (r: HomeReq) => void;
}
const Ctx = createContext<Home | null>(null);
export function useHome(): Home {
  const h = useContext(Ctx);
  if (!h) throw new Error('useHome outside HomeProvider');
  return h;
}

const ITEMS_MAX = 25;

export function HomeProvider({ children }: { children: React.ReactNode }) {
  const { gate, user, today, actions, unfinished, findAction, toggle, say } = useStore();
  const me = gate === 'ready' && user ? user.uid : '';
  const [member, setMember] = useState<HomeMember | null | undefined>(undefined);
  const [members, setMembers] = useState<HomeMember[]>([]);
  const [all, setAll] = useState<HomeReq[] | null>(null);
  const [ongoing, setOngoing] = useState<Ongoing[]>([]);
  const [recurring, setRecurring] = useState<Template[]>([]);
  const [daily, setDaily] = useState<DailyCfg[]>([]);
  const [meals, setMeals] = useState<Record<string, MealsDoc | null>>({});
  const [items, setItems] = useState<Record<string, HomeItem[]>>({});
  const [pending, setPending] = useState<Record<string, true>>({});
  const [extra, setExtra] = useState<string | null>(null);

  // who I am at Home, from the server
  useEffect(() => {
    if (!me) { setMember(undefined); return; }
    return hd.watchMember(me, setMember);
  }, [me]);
  const on = !!member && member.status === 'active';
  const homeId = on ? member!.homeId : '';
  const admin = on && member!.role === 'admin';

  useEffect(() => {
    if (!homeId) { setMembers([]); setAll(null); setOngoing([]); setRecurring([]); setDaily([]); return; }
    const stops = [
      hd.watchMembers(homeId, setMembers),
      hd.watchRequests(homeId, me, admin, setAll),
      hd.watchOngoing(homeId, me, admin, setOngoing),
      hd.watchRecurring(homeId, me, admin, setRecurring),
      hd.watchDaily(homeId, me, admin, setDaily),
    ];
    return () => stops.forEach((f) => f());
  }, [homeId, me, admin]);
  const weeks = mealsWeeks(today).join();
  useEffect(() => {
    if (!homeId) { setMeals({}); return; }
    return hd.watchMeals(homeId, weeks.split(','), setMeals);
  }, [homeId, weeks]);

  const ctx = useMemo<HomeCtx>(() => ({ me, members, today, admin }), [me, members, today, admin]);
  const live = useMemo(() => all || [], [all]);
  const reqs = useMemo(() => live.filter((r) => r.kind !== 'daily' && r.kind !== 'list'), [live]);
  const lists = useMemo(() => live.filter((r) => r.kind === 'list').sort((a, b) => ((a.createdAt || '') < (b.createdAt || '') ? -1 : 1)), [live]);
  const dailyLists = useMemo(() => live.filter((r) => r.kind === 'daily'), [live]);
  const find = useCallback((id: string) => live.find((r) => r.id === id) || null, [live]);

  // checklists watched: the open ones (newest first), today's daily lists, every standing list,
  // and the one a sheet has open
  const want = useMemo(() => {
    const w = new Set<string>();
    visible(ctx, reqs).filter((r) => r.hasChecklist && isOpen(r)).sort(byNewest).slice(0, ITEMS_MAX).forEach((r) => w.add(r.id));
    const people = dailyPeople(ctx, daily);
    dailyLists.forEach((r) => { if (r.dailyDate === today && people.includes(String(r.dailyUid))) w.add(r.id); });
    lists.slice(0, 12).forEach((r) => w.add(r.id));
    if (extra && find(extra)) w.add(extra);
    return [...w].sort().join(',');
  }, [ctx, reqs, daily, dailyLists, lists, today, extra, find]);
  const itemStops = useRef<Record<string, () => void>>({});
  useEffect(() => {
    const ids = want ? want.split(',') : [];
    Object.keys(itemStops.current).forEach((rid) => {
      if (ids.includes(rid)) return;
      itemStops.current[rid]();
      delete itemStops.current[rid];
      setItems((m) => { const n = { ...m }; delete n[rid]; return n; });
    });
    ids.forEach((rid) => {
      if (itemStops.current[rid]) return;
      itemStops.current[rid] = hd.watchItems(rid, (l) => setItems((m) => ({ ...m, [rid]: l })));
    });
  }, [want]);
  useEffect(() => () => { Object.values(itemStops.current).forEach((f) => f()); itemStops.current = {}; }, []);
  useEffect(() => { if (!homeId) { Object.values(itemStops.current).forEach((f) => f()); itemStops.current = {}; setItems({}); } }, [homeId]);

  // ---- his requests, kept in step with his Actions (reconcileHome) ----
  const linkedAction = useCallback((r: HomeReq) => (r.linkedActionId && r.linkedByUid === me ? findAction(r.linkedActionId) : null), [me, findAction]);
  const seen = useRef<Record<string, true>>({});
  const syncing = useRef<Record<string, true>>({});
  // an Action off today's list and the unfinished ones is asked of the server, fresh, at most
  // every five minutes; a remembered copy could be out of date and undo the web's own sync
  const checked = useRef<Record<string, number>>({});
  useEffect(() => { [...actions, ...unfinished].forEach((c) => { seen.current[c.id] = true; }); }, [actions, unfinished]);
  useEffect(() => {
    if (!all || !me) return;
    const liveA = (aid: string) => actions.find((x) => x.id === aid) || unfinished.find((x) => x.id === aid) || null;
    const run = (r: HomeReq, aid: string, got: Action | null) => {
      if (!got && !missingSettled(r, !!seen.current[aid], Date.now())) return;
      if (!wanted(r, got)) return;
      syncing.current[r.id] = true;
      hd.reconcile(r.id, me, (cur) => (followsAction(me, cur) && cur.linkedActionId === aid ? wanted(cur, got) : null))
        .catch(() => {}).then(() => { delete syncing.current[r.id]; });
    };
    reqs.forEach((r) => {
      if (!followsAction(me, r) || syncing.current[r.id]) return;
      const aid = String(r.linkedActionId);
      const got = liveA(aid);
      if (got) { run(r, aid, got); return; }
      if (Date.now() - (checked.current[aid] || 0) < 300000) return;
      checked.current[aid] = Date.now();
      syncing.current[r.id] = true;
      hd.actionFromServer(aid).then((a) => {
        delete syncing.current[r.id];
        if (a !== undefined) run(r, aid, a as Action | null);
      });
    });
  }, [all, reqs, me, actions, unfinished]);

  // ---- done ----
  const finish = useCallback(async (r: HomeReq, quiet?: boolean) => {
    const a = linkedAction(r);
    if (a) {
      if (a.status !== 'completed') await toggle(a);
      if (!quiet) say('Done — ' + nameOf(ctx, r.requesterUid) + ' will see it');
      return;
    }
    const meta: Record<string, unknown> = { status: 'done' };
    if (r.assigneeUid && r.assigneeUid !== me) meta.forUid = r.assigneeUid;
    await hd.write(r.id, me, { status: 'done' }, 'status', null, meta);
    if (!quiet) say('Done — ' + (r.requesterUid === me ? 'ticked off' : nameOf(ctx, r.requesterUid) + ' will see it'));
  }, [linkedAction, toggle, say, ctx, me]);

  const timers = useRef<Record<string, { t: ReturnType<typeof setTimeout>; run: () => void }>>({});
  const latest = useRef({ find, finish });
  latest.current = { find, finish };
  const commit = useCallback((id: string) => {
    const p = timers.current[id];
    if (!p) return;
    clearTimeout(p.t);
    delete timers.current[id];
    setPending((m) => { const n = { ...m }; delete n[id]; return n; });
    const cur = latest.current.find(id);
    if (cur && isOpen(cur)) latest.current.finish(cur, true);
  }, []);
  // leaving the app writes what's waiting, rather than losing it
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') Object.keys(timers.current).forEach(commit); });
    return () => { sub.remove(); Object.keys(timers.current).forEach(commit); };
  }, [commit]);
  const tickDone = useCallback((r: HomeReq) => {
    if (timers.current[r.id]) return;
    const go = () => {
      timers.current[r.id] = { t: setTimeout(() => commit(r.id), 4400), run: () => commit(r.id) };
      setPending((m) => ({ ...m, [r.id]: true }));
      const forOther = r.assigneeUid && r.assigneeUid !== me;
      say(forOther ? 'Done for ' + nameOf(ctx, r.assigneeUid) + ' — they’ll see it' : 'Done — ' + (r.requesterUid === me ? 'ticked off' : nameOf(ctx, r.requesterUid) + ' will see it'), () => {
        const p = timers.current[r.id];
        if (p) clearTimeout(p.t);
        delete timers.current[r.id];
        setPending((m) => { const n = { ...m }; delete n[r.id]; return n; });
      });
    };
    // a checklist with things not ticked asks first (hrConfirmDone)
    const its = items[r.id];
    const open = r.hasChecklist && its ? its.filter((x) => !x.done).length : 0;
    if (!open) { go(); return; }
    Alert.alert(open === 1 ? '1 item isn’t ticked' : open + ' items aren’t ticked', 'Mark it done anyway? They’ll stay as they are.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Mark done', onPress: go },
    ]);
  }, [commit, say, ctx, me, items]);

  const state: HomeState = !me || member === undefined ? 'loading' : !on ? 'none' : all === null ? 'loading' : 'ready';
  const value = useMemo<Home>(() => ({
    state, me, homeId, ctx, member: on ? member! : null, reqs, lists, dailyLists, ongoing, recurring, daily, meals, items, pending, find,
    watchExtra: setExtra, linkedAction, finish, tickDone,
  }), [state, me, homeId, ctx, on, member, reqs, lists, dailyLists, ongoing, recurring, daily, meals, items, pending, find, linkedAction, finish, tickDone]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
