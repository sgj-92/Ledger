// An ongoing task at Home (index.html openHomeOngoing): something bigger than one request — why
// it matters, who it's waiting on, its steps (each an ordinary request), finishing it, and its
// updates. An admin adds steps, says who it's waiting on, chases them, and edits it
// (home-ongoing-form.tsx).
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import { SheetHead } from '../ui/parts';
import { Composer, HomeRow, Timeline } from '../ui/Home';
import { C, R, S, T } from '../ui/theme';
import type { HomeEntry } from '../core/home';
import { chaseDue, chaseWord, dayWord, isOpen, nameOf, shortDay, steps } from '../core/home';
import { chaseTitle } from '../core/homeForms';
import { fmtDate } from '../core/dates';

export default function HomeOngoingSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { say, actions, addAction } = useStore();
  const h = useHome(), c = h.ctx, me = h.me;
  const [entries, setEntries] = useState<HomeEntry[] | null>(null);
  const [doneOpen, setDoneOpen] = useState(false);
  React.useEffect(() => hd.watchOngoingUpdates(String(id), setEntries, () => setEntries([])), [id]);
  const o = h.ongoing.find((x) => x.id === String(id)) || null;
  if (!o) {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead title="Ongoing" onClose={() => router.back()} />
        <Text style={T.sub}>{h.state === 'loading' ? 'Loading…' : 'This isn’t here any more.'}</Text>
      </ScrollView>
    );
  }
  const active = o.status === 'active';
  const all = steps(o, h.reqs);
  const open = all.filter((r) => r.status !== 'done' && !h.pending[r.id]), done = all.filter((r) => r.status === 'done' || h.pending[r.id]);
  const mine = c.admin ? all : all.filter((r) => r.assigneeUid === me);
  const p = { total: mine.length, done: mine.filter((r) => r.status === 'done').length };
  const state = o.status === 'done' ? 'Finished' + (o.doneAt ? ' · ' + shortDay(fmtDate(new Date(o.doneAt))) : '')
    : !p.total ? 'No steps yet' : c.admin ? p.done + ' of ' + p.total + (p.total === 1 ? ' step' : ' steps') + ' done' : 'Your part · ' + p.done + ' of ' + p.total + ' done';
  const kick = 'Ongoing · ' + (o.createdByUid === me ? 'started by you' : 'from ' + nameOf(c, o.createdByUid)) + (o.visibility === 'home' ? ' · everyone at Home' : '');
  const w = active ? o.waiting : null;

  const form = (mode: string) => router.push({ pathname: '/home-ongoing-form', params: { id: o!.id, mode } });
  // "Chase Tara — Kitchen refit" on his day, once
  function chase() {
    const title = chaseTitle(o!);
    if (actions.some((x) => x.date === c.today && x.title === title && x.status !== 'completed')) { say('Already on your day'); return; }
    addAction(title, { category: 'family' });
    say('On your day: Chase ' + (o!.waiting ? o!.waiting.on : ''));
  }
  function finish() {
    const left = all.filter(isOpen).length;
    const go = () => { hd.ongoingStatus(o!.id, me, true); say('Finished — it moves to Finished in Ongoing'); };
    if (!left) { go(); return; }
    Alert.alert('Mark “' + o!.title + '” finished?', left + (left === 1 ? ' step is' : ' steps are') + ' still open. Open steps stay as they are.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Mark finished', onPress: go },
    ]);
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={o.title} sub={kick} onClose={() => router.back()} />
        {o.why ? <Text style={[T.why, { marginTop: -S[2] }]}>{o.why}</Text> : null}
        <Text style={[s.state, o.status === 'done' && { color: C.good }]}>{state}</Text>
        {w ? (
          <View style={[s.wait, chaseDue(o, c.today) && { borderColor: C.gold }]}>
            <Text style={s.waitK}>Waiting on</Text>
            <Text style={T.body}>{w.on}</Text>
            <Text style={[T.meta, { marginTop: 2 }]}>
              {[w.since ? 'Since ' + dayWord(w.since, c.today) : '', w.chaseBy ? chaseWord(w.chaseBy, c.today) : '', w.byUid && w.byUid !== me ? 'set by ' + nameOf(c, w.byUid) : ''].filter(Boolean).join(' · ')}
            </Text>
            {c.admin ? (
              <View style={s.btns}>
                <Pressable accessibilityRole="button" style={s.btn} onPress={() => { hd.ongoingPost(o.id, me, 'waiting_cleared', null, { on: w.on }, { waiting: null }); say('No longer waiting — add an update if there’s news'); }}>
                  <Text style={s.btnT}>They replied</Text>
                </Pressable>
                <Pressable accessibilityRole="button" style={s.btn} onPress={chase}><Text style={s.btnT}>Chase today</Text></Pressable>
                <Pressable accessibilityRole="button" style={s.btn} onPress={() => form('waiting')}><Text style={s.btnT}>Change</Text></Pressable>
              </View>
            ) : null}
          </View>
        ) : null}
        {o.note ? <Text style={[T.sub, { marginTop: S[2] }]}>{'“' + o.note + '”'}</Text> : null}

        <Text style={[T.label, { marginTop: S[6], marginBottom: S[2] }]}>{c.admin ? 'Steps' : 'Your steps'}</Text>
        <View style={s.card}>
          {open.map((r) => <HomeRow key={r.id} r={r} inOngoing />)}
          {!open.length ? <Text style={[T.sub, { padding: S[4] }]}>{all.length ? 'Every step is done.' : c.admin ? 'No steps yet. Add the first — each one is for someone, with a date if it has one.' : 'No steps for you yet.'}</Text> : null}
        </View>
        {done.length ? (
          <Pressable onPress={() => setDoneOpen(!doneOpen)} accessibilityRole="button" accessibilityState={{ expanded: doneOpen }} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={s.link}>{(doneOpen ? '▾ ' : '▸ ') + 'Done · ' + done.length}</Text>
          </Pressable>
        ) : null}
        {doneOpen ? <View style={s.card}>{done.map((r) => <HomeRow key={r.id} r={r} inOngoing />)}</View> : null}
        {c.admin ? (
          <View style={s.btns}>
            {active ? (
              <>
                <Pressable accessibilityRole="button" style={[s.btn, { backgroundColor: C.gold }]} onPress={() => form('steps')}><Text style={[s.btnT, { color: C.ink }]}>＋ Add steps</Text></Pressable>
                {o.waiting ? null : <Pressable accessibilityRole="button" style={s.btn} onPress={() => form('waiting')}><Text style={s.btnT}>Waiting on…</Text></Pressable>}
                <Pressable accessibilityRole="button" style={s.btn} onPress={finish}><Text style={s.btnT}>Mark finished</Text></Pressable>
              </>
            ) : (
              <Pressable accessibilityRole="button" style={s.btn} onPress={() => { hd.ongoingStatus(o.id, me, false); say('Reopened'); }}><Text style={s.btnT}>Reopen</Text></Pressable>
            )}
          </View>
        ) : null}

        {c.admin ? (
          <Pressable onPress={() => form('edit')} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: S[2] }}>
            <Text style={s.link}>Edit task</Text>
          </Pressable>
        ) : null}

        <Text style={[T.label, { marginTop: S[6] }]}>Updates</Text>
        <Timeline entries={entries} ctx={c} ongoing today={c.today} />
        <Composer onSend={(t) => hd.ongoingPost(o.id, me, 'comment', t, {})} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  state: { color: C.gold, fontSize: 15, fontWeight: '600', marginTop: S[3] },
  wait: { marginTop: S[3], backgroundColor: C.surface2, borderRadius: R.md, padding: S[3], borderWidth: 1, borderColor: 'transparent' },
  waitK: { color: C.text3, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  card: { backgroundColor: C.surface2, borderRadius: R.md, overflow: 'hidden' },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[3] },
  btn: { minHeight: 44, paddingHorizontal: S[4], borderRadius: R.md, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  btnT: { color: C.text, fontSize: 15, fontWeight: '600' },
  link: { color: C.gold, fontSize: 14, fontWeight: '600' },
});
