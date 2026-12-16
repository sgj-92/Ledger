// Home (index.html renderHome): one shared place for requests between Shaun, Abi and the people
// who help at home — never his Ledger. The pinned things first (the week's meals, pinned lists,
// someone's day), then the counts that filter, Today, Upcoming, Ongoing, Recurring, Lists and
// Recent updates. What isn't here yet (setting Home up, the people, recurring and ongoing
// forms) opens in Ledger.
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useStore } from '../../data/store';
import { useHome } from '../../data/homeStore';
import { Button, Toast } from '../../ui/parts';
import { choose } from '../../ui/choose';
import { Empty, HomeRow, Section, Tile, openReq } from '../../ui/Home';
import { C, R, S, T } from '../../ui/theme';
import type { HomeFilter, HomeReq } from '../../core/home';
import {
  FILTER_EMPTY, FILTER_LABEL, activeMembers, byDue, byNewest, chaseDue, chaseWord, counts, dailyId, dailyPeople, dailyRowMeta, dailyWhose, due, filtered, forToday,
  isOpen, listMeta, listPeek, mealsPeople, mealsPin, mealsWeeks, ongoingMeta, steps, templateMeta, templatePill, templateRows, visible,
} from '../../core/home';
import { addDays } from '../../core/dates';
import * as hp from '../../data/homePeople';
import { homeSetup, shareMemberOf } from '../../core/homePeople';

export default function HomeTab() {
  const { notice, clearNotice } = useStore();
  const h = useHome();
  return (
    <SafeAreaView style={s.fill} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Text style={[T.title, { marginTop: S[2] }]} accessibilityRole="header">Home</Text>
        {h.state === 'loading' ? <ActivityIndicator color={C.gold} style={{ marginTop: S[8] }} accessibilityLabel="Loading Home" /> : null}
        {h.state === 'none' ? (
          <View style={s.setup}>
            <Text style={T.h2}>Set up Home</Text>
            <Text style={[T.sub, { marginTop: S[2] }]}>One shared place for requests between you, Abi and the people who help at home. Never your Ledger.</Text>
            <SetUpHome />
          </View>
        ) : null}
        {h.state === 'ready' ? <Overview /> : null}
      </ScrollView>
      <Toast msg={notice} onDone={clearNotice} aboveTabs />
    </SafeAreaView>
  );
}

function Overview() {
  const h = useHome(), c = h.ctx;
  const [filter, setFilter] = useState<HomeFilter | null>(null);
  const [allShown, setAllShown] = useState(30);
  const [finishedOpen, setFinishedOpen] = useState(false);
  const n = counts(c, h.reqs, h.pending);
  const vis = visible(c, h.reqs);

  async function add() {
    // index.html openHomeAddMenu: the last three are an admin's
    const opts: [string, () => void][] = [
      ['New request', () => router.push({ pathname: '/home-new', params: {} })],
      ['Something I’ll do', () => router.push({ pathname: '/home-new', params: { forMe: '1' } })],
      ['Today’s plan, shopping or checklist', () => router.push({ pathname: '/home-new', params: { checklist: '1' } })],
      ['Recurring responsibility', () => router.push({ pathname: '/home-template', params: {} })],
      ['Add several tasks', () => router.push('/home-bulk')],
    ];
    if (c.admin) {
      opts.push(['A list for everyone', () => router.push('/home-list-new')], ['Daily tasks', () => router.push('/home-daily-setup')],
        ['Ongoing task', () => router.push({ pathname: '/home-ongoing-form', params: {} })]);
    }
    const i = await choose('Add to Home', opts.map((o) => o[0]));
    if (i >= 0) opts[i][1]();
  }

  const stats: [HomeFilter, number, string][] = [['mine', n.mine, 'For me'], ['others', n.others, 'Others'], ['overdue', n.overdue, 'Overdue']];
  const top = (
    <View style={s.top}>
      <View style={s.stats} accessibilityRole="radiogroup" accessibilityLabel="Filter Home">
        {stats.filter(([f, k]) => f !== 'overdue' || k || filter === 'overdue').map(([f, k, l]) => (
          <Pressable
            key={f} onPress={() => { setFilter(filter === f ? null : f); setAllShown(30); }} accessibilityRole="radio" accessibilityState={{ selected: filter === f }}
            accessibilityLabel={FILTER_LABEL[f] + ': ' + k} style={({ pressed }) => [s.stat, filter === f && s.statOn, pressed && { opacity: 0.7 }]}
          >
            <Text style={[s.statN, !k && { color: C.text3 }, f === 'overdue' && k ? { color: C.danger } : null, filter === f && { color: C.ink }]}>{k}</Text>
            <Text style={[s.statL, filter === f && { color: C.ink }]}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={add} accessibilityRole="button" accessibilityLabel="Add to Home" style={({ pressed }) => [s.add, pressed && { opacity: 0.75 }]}>
        <Text style={{ color: C.ink, fontWeight: '700', fontSize: 15 }}>+ Add</Text>
      </Pressable>
    </View>
  );

  if (filter) {
    const list = filtered(c, h.reqs, filter);
    const shown = filter === 'all' ? list.slice(0, allShown) : list;
    return (
      <View>
        {top}
        <View style={s.filterBar}>
          <Text style={T.h2}>{FILTER_LABEL[filter]}</Text>
          <Pressable onPress={() => setFilter(null)} accessibilityRole="button" hitSlop={8}><Text style={s.link}>Overview</Text></Pressable>
        </View>
        <View style={s.card}>
          {shown.map((r) => <HomeRow key={r.id} r={r} activity={filter === 'all'} />)}
          {!list.length ? <Empty text={FILTER_EMPTY[filter]} /> : null}
        </View>
        {list.length > shown.length ? (
          <Pressable onPress={() => setAllShown(allShown + 30)} accessibilityRole="button" style={s.more}><Text style={s.link}>Show {Math.min(list.length - shown.length, 30)} more</Text></Pressable>
        ) : null}
        <People />
      </View>
    );
  }

  const todayList = vis.filter((r) => forToday(c, r)).sort(byDue(c.startsOn));
  // a step with no date waits in its ongoing task, not in Upcoming
  const upcoming = vis.filter((r) => isOpen(r) && !forToday(c, r) && !(r.ongoingId && !due(r, c.startsOn))).sort(byDue(c.startsOn));
  const since = addDays(c.today, -14);
  const recent = vis.filter((r) => !isOpen(r) || r.latestUpdateType === 'comment').sort(byNewest).filter((r) => (r.latestUpdateAt || r.updatedAt || '') >= since);
  const chase = c.admin ? h.ongoing.filter((o) => chaseDue(o, c.today)) : [];
  const activeOg = h.ongoing.filter((o) => o.status === 'active');
  const doneOg = h.ongoing.filter((o) => o.status === 'done');
  const tmpl = templateRows(c, h.recurring);

  return (
    <View>
      <Pinned />
      {top}
      {!vis.length ? (
        <View style={s.setup}>
          <Text style={T.h2}>Nothing at Home yet</Text>
          <Text style={[T.sub, { marginTop: S[2] }]}>Requests between the people at Home appear here — what’s for you, what you’ve asked, and what’s coming up.</Text>
        </View>
      ) : null}
      {vis.some(isOpen) || todayList.length || chase.length ? (
        <Section title="Today" count={todayList.length + chase.length ? String(todayList.length + chase.length) : ''}>
          {chase.map((o) => (
            <Pressable key={'c' + o.id} onPress={() => router.push({ pathname: '/home-ongoing', params: { id: o.id } })} accessibilityRole="button" style={({ pressed }) => [s.chase, pressed && { opacity: 0.6 }]}>
              <View style={s.chaseMark} />
              <View style={{ flex: 1 }}>
                <Text style={T.body} numberOfLines={1}>{'Chase ' + (o.waiting ? o.waiting.on : '')}</Text>
                <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>{o.title + (o.waiting && o.waiting.chaseBy ? ' · ' + chaseWord(o.waiting.chaseBy, c.today) : '')}</Text>
              </View>
              <Text style={s.chev}>›</Text>
            </Pressable>
          ))}
          {todayList.map((r) => <HomeRow key={r.id} r={r} />)}
          {!todayList.length && !chase.length ? <Empty text="Nothing due today." /> : null}
        </Section>
      ) : null}
      {upcoming.length ? (
        <Section title="Upcoming" count={String(upcoming.length)}>
          {upcoming.slice(0, 8).map((r) => <HomeRow key={r.id} r={r} />)}
          {upcoming.length > 8 ? (
            <Pressable onPress={() => setFilter('all')} accessibilityRole="button" style={s.inMore}><Text style={s.link}>{upcoming.length - 8} more</Text></Pressable>
          ) : null}
        </Section>
      ) : null}
      {activeOg.length || doneOg.length ? (
        <Section title="Ongoing" count={activeOg.length ? String(activeOg.length) : ''}>
          {activeOg.map((o) => <OgRow key={o.id} id={o.id} title={o.title} meta={ongoingMeta(c, o, h.reqs)} />)}
          {!activeOg.length ? <Empty text="Nothing ongoing right now." /> : null}
          {doneOg.length ? (
            <Pressable onPress={() => setFinishedOpen(!finishedOpen)} accessibilityRole="button" accessibilityState={{ expanded: finishedOpen }} style={s.inMore}>
              <Text style={[s.link, { color: C.text2 }]}>{(finishedOpen ? '▾ ' : '▸ ') + 'Finished · ' + doneOg.length}</Text>
            </Pressable>
          ) : null}
          {finishedOpen ? doneOg.map((o) => {
            const st = steps(o, h.reqs);
            return <OgRow key={o.id} id={o.id} title={o.title} meta={'Finished · ' + st.filter((r) => r.status === 'done').length + ' of ' + st.length + ' steps'} dim />;
          }) : null}
        </Section>
      ) : null}
      {tmpl.length ? (
        <Section title="Recurring" count={String(tmpl.length)} onMore={() => router.push('/home-recurring')}>
          {tmpl.slice(0, 4).map(({ t, next }) => (
            <Pressable key={t.id} onPress={() => router.push({ pathname: '/home-recurring', params: { id: t.id } })} accessibilityRole="button" style={({ pressed }) => [s.chase, pressed && { opacity: 0.6 }]}>
              <Text style={{ color: C.text3, fontSize: 16, width: 26, textAlign: 'center' }}>↻</Text>
              <View style={{ flex: 1 }}>
                <Text style={T.body} numberOfLines={1}>{t.title}</Text>
                <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={2}>{templateMeta(c, t, next)}</Text>
              </View>
              {templatePill(t) ? <Text style={s.pill}>{templatePill(t)}</Text> : null}
            </Pressable>
          ))}
        </Section>
      ) : null}
      <Lists />
      {recent.length ? <Recent list={recent} onAll={() => setFilter('all')} /> : null}
      <People />
    </View>
  );
}

function OgRow({ id, title, meta, dim }: { id: string; title: string; meta: string; dim?: boolean }) {
  return (
    <Pressable onPress={() => router.push({ pathname: '/home-ongoing', params: { id } })} accessibilityRole="button" accessibilityLabel={title + ', ' + meta}
      style={({ pressed }) => [s.chase, pressed && { opacity: 0.6 }]}>
      <View style={[s.chaseMark, { backgroundColor: dim ? C.line2 : C.gold2 }]} />
      <View style={{ flex: 1 }}>
        <Text style={[T.body, dim && { color: C.text2 }]} numberOfLines={1}>{title}</Text>
        <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={2}>{meta}</Text>
      </View>
      <Text style={s.chev}>›</Text>
    </Pressable>
  );
}

// the pinned grid: the week's meals, pinned lists, and today's daily tasks
function Pinned() {
  const h = useHome(), c = h.ctx;
  const [w0] = mealsWeeks(c.today);
  const people = mealsPeople(c, h.meals, w0, h.homeId);
  const pin = mealsPin(c, h.meals[w0], people, new Date().getHours());
  const pinnedLists = h.lists.filter((r) => r.pinned);
  const dp = dailyPeople(c, h.daily);
  return (
    <View style={s.grid}>
      <Tile title="Meals this week" meta={pin.meta} peek={pin.peek} hot={pin.cooking} onPress={() => router.push('/home-meals')} />
      {pinnedLists.map((r) => <Tile key={r.id} title={r.text} meta={listMeta(h.items[r.id])} peek={listPeek(h.items[r.id])} onPress={() => openReq(r)} />)}
      {dp.map((uid) => {
        const list = h.dailyLists.find((r) => r.id === dailyId(uid, c.today)) || null;
        return (
          <Tile key={uid} title={dailyWhose(c, uid)} meta={dailyRowMeta(list, list ? h.items[list.id] : undefined)}
            onPress={() => router.push({ pathname: '/home-daily', params: { uid, date: c.today } })} />
        );
      })}
    </View>
  );
}

function Lists() {
  const h = useHome();
  const rest = h.lists.filter((r) => !r.pinned);
  if (!rest.length) return null;
  return (
    <Section title="Lists" count={String(rest.length)}>
      {rest.map((r: HomeReq) => (
        <Pressable key={r.id} onPress={() => openReq(r)} accessibilityRole="button" style={({ pressed }) => [s.chase, pressed && { opacity: 0.6 }]}>
          <View style={{ flex: 1 }}>
            <Text style={T.body} numberOfLines={1}>{r.text}</Text>
            <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>{[listMeta(h.items[r.id]), listPeek(h.items[r.id])].filter(Boolean).join(' · ')}</Text>
          </View>
          <Text style={s.chev}>›</Text>
        </Pressable>
      ))}
    </Section>
  );
}

function Recent({ list, onAll }: { list: HomeReq[]; onAll: () => void }) {
  return (
    <Section title="Recent updates" count={String(list.length)}>
      {list.slice(0, 4).map((r) => <HomeRow key={r.id} r={r} activity />)}
      {!list.length ? <Empty text="You’re up to date." /> : null}
      <Pressable onPress={onAll} accessibilityRole="button" style={s.inMore}><Text style={s.link}>All activity</Text></Pressable>
    </Section>
  );
}

// not at Home yet: Shaun sets it up (index.html createHome), with his partner as an admin
function SetUpHome() {
  const { user, say } = useStore();
  const [busy, setBusy] = useState(false);
  async function go() {
    if (!user || busy) return;
    setBusy(true);
    const share = shareMemberOf(await hp.shareMembers(user.uid));
    const x = homeSetup(user.uid, share, (user as { displayName?: string | null }).displayName, new Date().toISOString());
    try { await hp.createHome(user.uid, x.home, x.members); say('Home is set up'); } catch { say('Couldn’t set up Home — the updated rules may not be published yet.'); }
    setBusy(false);
  }
  return <Button title={busy ? 'Setting up…' : 'Set up Home'} onPress={go} disabled={busy} style={{ marginTop: S[4] }} />;
}

// the people, and (for an admin) Notifications
function People() {
  const h = useHome();
  const ppl = activeMembers(h.ctx);
  return (
    <View style={[s.people, { flexDirection: 'column', alignItems: 'stretch', gap: 0, paddingHorizontal: 0, overflow: 'hidden' }]}>
      <Pressable onPress={() => router.push('/home-people')} accessibilityRole="button" accessibilityLabel={'People at Home: ' + ppl.length}
        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 60, paddingHorizontal: S[4] }, pressed && { opacity: 0.7 }]}>
        <View style={{ flex: 1 }}>
          <Text style={T.body}>People</Text>
          <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>{ppl.map((m) => (m.uid === h.me ? 'You' : m.displayName || 'Someone')).join(', ')}</Text>
        </View>
        <Text style={T.meta}>{String(ppl.length)}  ›</Text>
      </Pressable>
      {h.ctx.admin ? (
        <Pressable onPress={() => router.push('/home-notify')} accessibilityRole="button"
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: S[4], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }, pressed && { opacity: 0.7 }]}>
          <Text style={[T.body, { flex: 1 }]}>Notifications</Text>
          <Text style={T.meta}>›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  scroll: { padding: S[4], paddingBottom: 140 },
  setup: { marginTop: S[5], backgroundColor: C.surface, borderRadius: R.lg, padding: S[5], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[4] },
  top: { flexDirection: 'row', alignItems: 'stretch', gap: S[2], marginTop: S[4] },
  stats: { flex: 1, flexDirection: 'row', gap: S[2] },
  stat: { flex: 1, minHeight: 56, borderRadius: R.md, backgroundColor: C.surface, paddingHorizontal: S[3], justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  statOn: { backgroundColor: C.gold, borderColor: C.gold },
  statN: { color: C.text, fontSize: 20, fontWeight: '600' },
  statL: { color: C.text2, fontSize: 12, marginTop: 1 },
  add: { minHeight: 56, paddingHorizontal: S[4], borderRadius: R.md, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  filterBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S[6], marginBottom: S[3] },
  card: { backgroundColor: C.surface, borderRadius: R.md, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  link: { color: C.gold, fontSize: 14, fontWeight: '600' },
  more: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  inMore: { minHeight: 44, justifyContent: 'center', paddingHorizontal: S[3] },
  chase: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 60, paddingVertical: S[2], paddingHorizontal: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  chaseMark: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.gold, marginHorizontal: 9 },
  chev: { color: C.text3, fontSize: 20 },
  pill: { color: C.text2, fontSize: 12, fontWeight: '600' },
  people: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 60, marginTop: S[6], backgroundColor: C.surface, borderRadius: R.md, paddingHorizontal: S[4],
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
});
