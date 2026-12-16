// Comms (index.html renderComms): Replies (today's sweep), then the Communications Centre.
// Search, Personal or Business, and the five questions: who needs me, who am I waiting on,
// what follow-ups are due, who should I check in with, and everything (matters with their
// conversations, then the loose ones, then what's closed). A row opens its sheet.
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';

import { useStore } from '../../data/store';
import { useList } from '../../data/live';
import { getPref, setPref } from '../../data/prefs';
import * as fb from '../../data/firebase';
import { Chip, SectionHead, Toast } from '../../ui/parts';
import { SweepList } from '../../ui/SweepList';
import { choose } from '../../ui/choose';
import { Row, s as cs, stateColor } from '../../ui/Comms';
import { C, R, S, T } from '../../ui/theme';
import type { Action } from '../../core/types';
import { focusForAction, focusIsAction } from '../../core/focus';
import { addEntries, sweepChannels, sweepCounts, sweepOf, sweepParse } from '../../core/sweep';
import {
  Cat, Conv, Filter, MatterRec, Person, commsAll, commsCounts, commsVisible, convFollowUpDue, convRowSub, convStateLine, convTitle, emptyText,
  matterRowSub, openFirst, peopleDue, peopleRows, personStateText, personWhen, rhythmShort, sinceLabel, spokeToday,
} from '../../core/commsCentre';

const CATS: { value: Cat; label: string }[] = [{ value: 'all', label: 'All' }, { value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }];

export default function CommsTab() {
  const { today, unfinished, actions, notice, clearNotice, say } = useStore();
  const convs = useList<Conv>('ledger_conversations') as Conv[];
  const matters = useList<MatterRec>('ledger_matters') as MatterRec[];
  const people = useList<Person>('ledger_people') as Person[];
  const [cat, setCatS] = useState<Cat>(() => (getPref('commsCat') as Cat) || 'all');
  const [filter, setFilterS] = useState<Filter>(() => (getPref('commsFilter') as Filter) || 'needs');
  const [query, setQuery] = useState('');
  const [showClosed, setShowClosed] = useState(false);
  const setCat = (c: Cat) => { setCatS(c); setPref('commsCat', c); };
  // S&J's "Business in Comms" sets the category, then comes here
  useFocusEffect(useCallback(() => { setCatS((getPref('commsCat') as Cat) || 'all'); setFilterS((getPref('commsFilter') as Filter) || 'needs'); }, []));
  const setFilter = (f: Filter) => { setFilterS(f); setPref('commsFilter', f); };

  // each record's Actions, from what's open (and today's, done or not)
  const byConv = useMemo(() => {
    const m: Record<string, Action[]> = {};
    const seen: Record<string, true> = {};
    [...actions, ...unfinished].forEach((c) => {
      if (seen[c.id] || !c.conversationId) return;
      seen[c.id] = true;
      (m[c.conversationId] = m[c.conversationId] || []).push(c);
    });
    return m;
  }, [actions, unfinished]);

  const n = commsCounts(convs, matters, today, cat);
  const dueN = peopleDue(people, convs, today, cat).length;
  const vis = commsVisible(filter === 'people' ? 'all' : filter, query, cat, convs, matters);
  const openConv = (v: Conv) => router.push({ pathname: '/conversation', params: { id: v.id } });
  const openMatter = (m: MatterRec) => router.push({ pathname: '/matter', params: { id: m.id } });

  const convRow = (v: Conv, under: boolean) => {
    const due = convFollowUpDue(v, matters, today);
    return (
      <Row
        key={v.id} title={convTitle(v)} sub={convRowSub(v, matters, openFirst(byConv[v.id] || []), under)} mark={stateColor(v.attentionState)}
        aside={convStateLine(v, today)} when={due ? 'Follow-up due' : sinceLabel(v.lastActivityAt, today)} onPress={() => openConv(v)}
        dim={v.attentionState === 'closed'}
      />
    );
  };
  const matterRow = (m: MatterRec) => (
    <Pressable key={m.id} onPress={() => openMatter(m)} accessibilityRole="button" style={({ pressed }) => [s.matter, pressed && { opacity: 0.6 }]}>
      <View style={{ flex: 1 }}>
        <Text style={[T.body, { fontWeight: '600' }, m.status === 'closed' && { color: C.text2 }]} numberOfLines={1}>{m.title || 'Untitled matter'}</Text>
        <Text style={[T.meta, { marginTop: 2 }]}>{matterRowSub(m, convs.filter((v) => v.matterId === m.id).length)}</Text>
      </View>
      <Text style={cs.chev}>›</Text>
    </Pressable>
  );

  function spoke(p: Person) {
    const t = new Date().toISOString();
    fb.patchRecord('ledger_people', p.id, { spoke: spokeToday(p, today), updatedAt: t });
    say('Spoke to ' + (p.name || 'them') + ' today');
  }

  let body: React.ReactNode;
  if (filter === 'people' && !query.trim()) {
    const rows = peopleRows(people, convs, cat, query, today);
    body = (
      <View>
        {!rows.length ? <Text style={s.empty}>{people.length ? 'Nobody here in this category.' : 'Add the people you want to keep in touch with, and how often. Ledger tells you when it’s been too long.'}</Text> : null}
        {rows.map(({ p, st }) => (
          <View key={p.id} style={s.personRow}>
            <View style={{ flex: 1 }}>
              <Row
                title={p.name || 'Unnamed'} sub={personWhen(st)} aside={personStateText(p, st)} when={rhythmShort(p)}
                mark={p.paused ? C.line2 : st.due ? C.gold : C.text3} onPress={() => router.push({ pathname: '/person', params: { id: p.id } })}
              />
            </View>
            {!p.paused ? (
              <Pressable onPress={() => spoke(p)} accessibilityRole="button" accessibilityLabel={'Spoke to ' + (p.name || 'them') + ' today'} style={s.spoke}>
                <Text style={{ color: st.due ? C.gold : C.text2, fontSize: 13, fontWeight: '600' }}>✓ Spoke</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
        <Pressable onPress={() => router.push('/person')} accessibilityRole="button" style={s.addLine}><Text style={cs.link}>+ Add a person</Text></Pressable>
      </View>
    );
  } else if (vis) {
    body = (
      <View>
        {vis.matters.map(matterRow)}
        {vis.convs.map((v) => convRow(v, false))}
        {!vis.matters.length && !vis.convs.length ? <Text style={s.empty}>{emptyText(filter, query)}</Text> : null}
      </View>
    );
  } else {
    const all = commsAll(cat, convs, matters);
    const closedN = all.closedConvs.length + all.closedMatters.length;
    body = (
      <View>
        {all.groups.map((g) => (
          <View key={g.matter.id} style={s.group}>
            {matterRow(g.matter)}
            {g.convs.map((v) => convRow(v, true))}
          </View>
        ))}
        {all.loose.length ? (
          <View style={s.group}>
            {all.groups.length ? <Text style={[T.label, { padding: S[3], paddingBottom: S[1] }]}>Not part of a matter</Text> : null}
            {all.loose.map((v) => convRow(v, false))}
          </View>
        ) : null}
        {!all.groups.length && !all.loose.length ? <Text style={s.empty}>Nothing open. Add a conversation when you’re talking to or waiting on someone.</Text> : null}
        {closedN ? (
          <Pressable onPress={() => setShowClosed(!showClosed)} accessibilityRole="button" accessibilityState={{ expanded: showClosed }} style={s.addLine}>
            <Text style={cs.link}>{(showClosed ? 'Hide' : 'Show') + ' closed (' + closedN + ')'}</Text>
          </Pressable>
        ) : null}
        {showClosed ? (
          <View style={s.group}>
            {all.closedMatters.map(matterRow)}
            {all.closedConvs.map((v) => convRow(v, false))}
          </View>
        ) : null}
      </View>
    );
  }

  const tabs: { value: Filter; label: string }[] = [
    { value: 'needs', label: 'Needs me' + (n.needs ? ' ' + n.needs : '') },
    { value: 'waiting', label: 'Waiting' + (n.waiting ? ' ' + n.waiting : '') },
    { value: 'follow', label: 'Follow-up' + (n.due ? ' ' + n.due : '') },
    { value: 'people', label: 'People' + (dueN ? ' ' + dueN : '') },
    { value: 'all', label: 'All' },
  ];

  return (
    <SafeAreaView style={s.fill} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <Text style={[T.title, { marginTop: S[2] }]} accessibilityRole="header">Comms</Text>

        <Replies />

        <TextInput
          style={[cs.input, { marginTop: S[5] }]} value={query} onChangeText={setQuery} placeholder="Search matters and people" placeholderTextColor={C.text3}
          clearButtonMode="while-editing" returnKeyType="search" accessibilityLabel="Search matters and people"
        />
        <View style={[s.chipRow, { marginTop: S[3] }]}>
          {CATS.map((c) => <Chip key={c.value} title={c.label} on={cat === c.value} onPress={() => setCat(c.value)} />)}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chipRow, { marginTop: S[2] }]}>
          {tabs.map((t) => <Chip key={t.value} title={t.label} on={filter === t.value && !query.trim()} onPress={() => { setQuery(''); setFilter(t.value); }} />)}
        </ScrollView>

        <View style={s.list}>{body}</View>

        <View style={s.adds}>
          <AddBtn title="+ Conversation" onPress={() => router.push({ pathname: '/comms-new', params: { kind: 'conv', category: cat === 'all' ? '' : cat } })} />
          <AddBtn title="Quick capture" onPress={() => router.push({ pathname: '/capture', params: { category: cat === 'all' ? '' : cat } })} />
          <AddBtn title="+ Matter" onPress={() => router.push({ pathname: '/comms-new', params: { kind: 'matter' } })} />
        </View>
      </ScrollView>
      <Toast msg={notice} onDone={clearNotice} aboveTabs />
    </SafeAreaView>
  );
}

function AddBtn({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.addBtn, pressed && { opacity: 0.7 }]}>
      <Text style={{ color: C.text, fontSize: 14, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

// Replies: today's sweep, who still needs a reply, and a name to add
function Replies() {
  const { plans, presets, today, sweepEdit, actions, unfinished, focus, setFocus, say } = useStore();
  const [open, setOpenS] = useState(() => getPref('commsRepliesOpen') !== '0');
  const setOpen = (v: boolean) => { setOpenS(v); setPref('commsRepliesOpen', v ? '1' : '0'); };
  const chans = sweepChannels(presets);
  const [chan, setChan] = useState<string>(() => { const l = getPref<string>('sweepLastChannel'); return l != null && (l === '' || chans.includes(l)) ? l : chans[0] || ''; });
  const [name, setName] = useState('');
  const c = sweepCounts(plans, today);
  const swept = !!sweepOf(plans, today).sweptAt;
  const status = c.open.length ? c.open.length + ' to reply' : c.list.length ? 'All replied' : swept ? 'Nobody waiting' : 'Not swept yet';

  async function pickChan() {
    const opts = [...chans, 'No channel'];
    const i = await choose('Channel', opts, chan ? chans.indexOf(chan) : chans.length);
    if (i < 0) return;
    const v = i < chans.length ? chans[i] : '';
    setChan(v); setPref('sweepLastChannel', v);
  }
  // the Current Focus on the whole list (sweepFocus): the Replies Action
  const act = [...actions, ...unfinished].find((x) => x.sourceType === 'sweep' && x.date === today) || null;
  const focusOn = !!(act && focusIsAction(focus, act.id));
  function toggleFocus() {
    if (!act || act.status === 'completed') { say('Add a name first — then Replies can be the focus'); return; }
    if (focusOn) { setFocus(null); say('Focus cleared'); }
    else { setFocus(focusForAction(act)); say('Current focus · Replies'); }
  }
  function add() {
    const entries = sweepParse(name, chan || null, chans);
    if (!entries.length) return;
    setName('');
    sweepEdit(today, addEntries(entries, new Date().toISOString()));
  }

  return (
    <View style={[s.card, c.open.length ? { borderColor: C.gold2 } : null]}>
      <View style={s.cardHead}>
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={s.cardToggle}>
          <Text style={[T.body, { fontWeight: '600' }]}>Replies</Text>
          <Text style={[T.meta, c.open.length ? { color: C.gold } : null]}>{status}</Text>
          <Text style={[cs.chev, { transform: [{ rotate: open ? '90deg' : '0deg' }] }]}>›</Text>
        </Pressable>
        {c.open.length ? (
          <Pressable
            onPress={toggleFocus} accessibilityRole="button" accessibilityState={{ selected: focusOn }}
            accessibilityLabel={focusOn ? 'Replies is the focus' : 'Focus on replies'} hitSlop={4} style={s.focusBtn}
          >
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={focusOn ? C.gold : C.text2} strokeWidth={1.6}>
              <Circle cx={12} cy={12} r={8.5} />
              <Circle cx={12} cy={12} r={4} />
              <Circle cx={12} cy={12} r={0.9} fill={focusOn ? C.gold : C.text2} stroke="none" />
            </Svg>
          </Pressable>
        ) : null}
        <Pressable onPress={() => router.push('/sweep')} accessibilityRole="button" accessibilityLabel="Comms sweep" hitSlop={8} style={s.plus}>
          <Text style={{ color: C.gold, fontSize: 24, lineHeight: 26 }}>+</Text>
        </Pressable>
      </View>
      {open ? (
        <View style={{ paddingHorizontal: S[4], paddingBottom: S[4] }}>
          <SweepList dateStr={today} empty={swept ? 'Nobody waiting on a reply.' : 'Not swept yet today. Tap + to go through your channels, or add a name below.'} />
          <View style={s.addName}>
            <Pressable onPress={pickChan} accessibilityRole="button" accessibilityLabel={'Channel: ' + (chan || 'No channel')} style={s.chan}>
              <Text style={{ color: C.text2, fontSize: 13 }} numberOfLines={1}>{(chan || 'No channel') + ' ⌄'}</Text>
            </Pressable>
            <TextInput
              style={[cs.input, { flex: 1, minWidth: 0, minHeight: 44 }]} value={name} onChangeText={setName} placeholder="Add a name" placeholderTextColor={C.text3}
              returnKeyType="done" onSubmitEditing={add} maxLength={200} accessibilityLabel="Who needs a reply"
            />
            <Pressable onPress={add} disabled={!name.trim()} accessibilityRole="button" style={[cs.addBtn, { minHeight: 44 }, !name.trim() && { opacity: 0.4 }]}>
              <Text style={{ color: C.ink, fontWeight: '600' }}>Add</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  scroll: { paddingHorizontal: S[4], paddingBottom: 120 },
  chipRow: { flexDirection: 'row', gap: S[2], flexWrap: 'nowrap' },
  list: { marginTop: S[4], backgroundColor: C.surface, borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  group: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line2 },
  matter: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, paddingHorizontal: S[3], paddingVertical: S[2], backgroundColor: C.surface2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  empty: { ...T.sub, padding: S[4] } as object,
  personRow: { flexDirection: 'row', alignItems: 'center' },
  spoke: { minHeight: 60, paddingHorizontal: S[3], justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  addLine: { minHeight: 48, justifyContent: 'center', paddingHorizontal: S[3] },
  adds: { flexDirection: 'row', gap: S[2], marginTop: S[4] },
  addBtn: { flex: 1, minHeight: 44, borderRadius: R.md, backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  card: { marginTop: S[4], backgroundColor: C.surface, borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  cardHead: { flexDirection: 'row', alignItems: 'center' },
  cardToggle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, paddingLeft: S[4] },
  plus: { width: 52, height: 56, alignItems: 'center', justifyContent: 'center' },
  focusBtn: { width: 44, height: 56, alignItems: 'center', justifyContent: 'center' },
  addName: { flexDirection: 'row', gap: S[2], marginTop: S[3], alignItems: 'center' },
  chan: { minHeight: 44, maxWidth: 110, paddingHorizontal: S[3], borderRadius: R.md, backgroundColor: C.surface2, justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
});
