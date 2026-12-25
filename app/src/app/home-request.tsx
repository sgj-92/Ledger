// One request at Home (index.html openHomeDetail): who it's from and for, where it stands, what
// can happen next (take it on, onto my day, done, can't do, pass on, reopen), its checklist,
// editing it, who sees it, deleting it, and its updates with the field to add one.
import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import { Button, SheetHead } from '../ui/parts';
import { DayPicker } from '../ui/Pickers';
import { choose } from '../ui/choose';
import { useOpenAction } from '../ui/openAction';
import { Checklist, Composer, Label, Opt, Timeline, When, claimSay } from '../ui/Home';
import { HomePhotos, WatchDone } from '../ui/HomeLists';
import { C, R, S, T } from '../ui/theme';
import type { HomeEntry, HomeReq } from '../core/home';
import {
  acceptAction, adminCanTick, canEdit, canPass, dayWord, isAsker, isListEditor, kicker, nameOf, ownIdea, passTargets, requestedWhen, shortDay, statusLabel,
  stepsLabel, steps, timingLabel, unread, uniq,
} from '../core/home';
import { addDays } from '../core/dates';

type Mode = 'view' | 'edit' | 'cant' | 'day';

export default function HomeRequestSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const h = useHome(), c = h.ctx;
  const r = h.find(String(id));
  const [entries, setEntries] = useState<HomeEntry[] | null>(null);
  const [mode, setMode] = useState<Mode>('view');
  const { watchExtra, me } = h;
  useEffect(() => { watchExtra(String(id)); return () => watchExtra(null); }, [id, watchExtra]);
  useEffect(() => hd.watchUpdates(String(id), setEntries, () => setEntries([])), [id]);
  // opened: read up to the latest word (hrMarkRead), once there's something unread
  const latest = r ? r.latestCommentAt || '' : '';
  const isUnread = !!r && unread(c, r);
  useEffect(() => {
    if (!isUnread) return;
    const now = new Date().toISOString();
    hd.markRead(String(id), me, latest > now ? latest : now);
  }, [isUnread, latest, id, me]);

  if (!r || r.deletedAt) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Request" onClose={() => router.back()} />
        <Text style={T.sub}>{h.state === 'loading' ? 'Loading…' : 'This request isn’t here any more.'}</Text>
      </View>
    );
  }
  if (mode === 'edit') return <Edit r={r} done={() => setMode('view')} />;
  if (mode === 'cant') return <CantDo r={r} done={() => setMode('view')} />;
  if (mode === 'day') return <ChooseDay r={r} done={() => setMode('view')} />;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={r.text} sub={kicker(c, r) + (r.visibility === 'home' ? ' · everyone at Home' : '')} onClose={() => router.back()} />
        <Detail r={r} setMode={setMode} />
        <Text style={[T.label, { marginTop: S[6] }]}>Updates</Text>
        <Timeline entries={entries} ctx={c} r={r} today={c.today} />
        <Composer onSend={(t) => hd.write(r.id, h.me, {}, 'comment', t, {})} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Detail({ r, setMode }: { r: HomeReq; setMode: (m: Mode) => void }) {
  const { say } = useStore();
  const h = useHome(), c = h.ctx, me = h.me;
  const openAction = useOpenAction();
  const mine = r.assigneeUid === me, asker = isAsker(c, r), own = ownIdea(r);
  const a = h.linkedAction(r);
  const og = r.ongoingId ? h.ongoing.find((o) => o.id === r.ongoingId) || null : null;
  const requester = nameOf(c, r.requesterUid);

  async function plan(date: string) {
    const res = await hd.accept(r.id, me, date, acceptAction(r, date, requester, new Date().toISOString()));
    if (res === 'ok') say('Planned for ' + dayWord(date, c.today));
    else if (res === 'deleted') say('That request was deleted.');
    else if (res === 'failed') say('Couldn’t plan the request — try again.');
  }
  function confirmDone(go: () => void) {
    const its = h.items[r.id];
    const open = r.hasChecklist && its ? its.filter((x) => !x.done).length : 0;
    if (!open) { go(); return; }
    Alert.alert(open === 1 ? '1 item isn’t ticked' : open + ' items aren’t ticked', 'Mark it done anyway? They’ll stay as they are.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Mark done', onPress: go },
    ]);
  }
  const done = () => confirmDone(() => h.finish(r));
  const status = (st: string, toast: string, extra: Record<string, unknown> = {}) => {
    hd.write(r.id, me, { status: st, ...extra }, 'status', null, { status: st });
    say(toast);
  };
  async function pass() {
    const people = passTargets(c, r);
    if (!people.length) { Alert.alert('Pass it on', 'There’s nobody else to pass it to.'); return; }
    const i = await choose('Pass it on', people.map((m) => (m.uid === me ? 'Me' : m.displayName || 'Someone')));
    if (i < 0) return;
    const to = people[i].uid;
    const parts = uniq([...(r.participants || []), to]);
    hd.write(r.id, me, { assigneeUid: to, participants: parts, status: 'requested', plannedDate: null, linkedActionId: null, linkedByUid: null, cantDoReason: null },
      'reassigned', null, { fromUid: r.assigneeUid, toUid: to });
    say(to === me ? 'It’s yours now' : 'Passed to ' + nameOf(c, to));
    // a step: its new person sees the ongoing task it's part of
    if (og && c.admin && !(og.participants || []).includes(to)) hd.ongoingPeople(og.id, me, uniq([...(og.participants || []), to]));
  }

  const btns: { t: string; on: () => void; gold?: boolean }[] = [];
  if (!r.assigneeUid && r.status === 'requested') btns.push({ t: 'I’ll do it', gold: true, on: () => claimSay(h, r, say) });
  else if (mine && r.status === 'missed') btns.push({ t: 'Done, late', gold: true, on: done });
  else if (mine && r.status === 'requested') {
    btns.push({ t: 'Today', gold: true, on: () => plan(c.today) }, { t: 'Choose day', on: () => setMode('day') }, { t: 'Done', on: done });
    if (!own) btns.push({ t: 'Can’t do', on: () => setMode('cant') });
  } else if (mine && a) {
    if (a.status !== 'completed') btns.push({ t: 'Done', gold: true, on: done });
  } else if (mine && (r.status === 'in_progress' || r.status === 'planned')) {
    btns.push({ t: 'Done', gold: true, on: done });
    if (!own) btns.push({ t: 'Can’t do', on: () => setMode('cant') });
  } else if (mine && (r.status === 'done' || r.status === 'cant_do')) {
    btns.push({ t: 'Reopen', on: () => (r.status === 'cant_do' ? status('requested', 'Reopened', { cantDoReason: null }) : status('in_progress', 'Reopened')) });
  } else if (adminCanTick(c, r)) {
    btns.push({ t: 'Mark done', gold: true, on: () => confirmDone(() => {
      hd.write(r.id, me, { status: 'done' }, 'status', null, { status: 'done', forUid: r.assigneeUid });
      say('Done for ' + nameOf(c, r.assigneeUid) + ' — they’ll see it');
    }) });
  } else if (c.admin && r.assigneeUid && r.assigneeUid !== me && r.status === 'done' && !r.linkedActionId) {
    btns.push({ t: 'Reopen', on: () => status('requested', 'Reopened') });
  }
  if (canPass(c, r)) btns.push({ t: 'Pass on', on: pass });

  const state = statusLabel(r, c.today) + (r.status === 'cant_do' && r.cantDoReason ? ' — “' + r.cantDoReason + '”' : '');
  const meta = [requestedWhen(r, c.today), timingLabel(r, c.today), r.note ? '“' + r.note + '”' : ''].filter(Boolean).join(' · ');
  const editable = canEdit(c, r);
  return (
    <View>
      {r.why ? <Text style={[T.why, { marginTop: -S[2] }]}>{r.why}</Text> : null}
      {og ? (
        <Pressable onPress={() => router.push({ pathname: '/home-ongoing', params: { id: og.id } })} accessibilityRole="button" style={s.link}>
          <Text style={s.linkK}>Part of</Text>
          <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>{og.title}</Text>
          <Text style={T.meta}>{og.status === 'done' ? 'Finished' : c.admin ? stepsLabel({ total: steps(og, h.reqs).length, done: steps(og, h.reqs).filter((x) => x.status === 'done').length }) : 'Ongoing'}  ›</Text>
        </Pressable>
      ) : null}
      <Text style={[s.state, r.status === 'done' && { color: C.good }, r.status === 'cant_do' && { color: C.danger }]}>{state}</Text>
      {meta ? <Text style={[T.sub, { marginTop: S[1] }]}>{meta}</Text> : null}
      {a ? (
        <Pressable onPress={() => openAction(a)} accessibilityRole="button" style={s.link}>
          <Text style={s.linkK}>Your action</Text>
          <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>{a.title}</Text>
          <Text style={T.meta}>{(a.status === 'completed' ? 'Done' : a.status === 'partial' ? 'In progress' : 'Planned') + ' · ' + shortDay(a.date)}  ›</Text>
        </Pressable>
      ) : null}
      {btns.length ? (
        <View style={s.btns}>
          {btns.map((b) => (
            <Pressable key={b.t} onPress={b.on} accessibilityRole="button" style={({ pressed }) => [s.btn, b.gold && s.btnGold, pressed && { opacity: 0.75 }]}>
              <Text style={[s.btnT, b.gold && { color: C.ink }]}>{b.t}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {editable || (asker && r.status === 'requested' && !own) ? (
        <View style={{ flexDirection: 'row', gap: S[5], marginTop: S[3] }}>
          {editable ? <Pressable onPress={() => setMode('edit')} accessibilityRole="button" style={s.quiet}><Text style={s.linkT}>{own ? 'Edit task' : 'Edit request'}</Text></Pressable> : null}
          {asker && r.status === 'requested' && !own ? (
            <Pressable accessibilityRole="button" style={s.quiet} onPress={() => Alert.alert('Withdraw this request?', undefined, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Withdraw', style: 'destructive', onPress: () => { hd.write(r.id, me, { status: 'withdrawn' }, 'withdrawn', null, {}, 'withdrawn'); say('Withdrawn'); } },
            ])}>
              <Text style={[s.linkT, { color: C.text2 }]}>Withdraw</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {/* something bigger than one request: an admin files it under an ongoing task, where its other steps go */}
      {c.admin && ['requested', 'planned', 'in_progress'].includes(r.status) && !r.ongoingId && !r.recurringId && !r.kind ? (
        <Pressable onPress={() => router.push({ pathname: '/home-ongoing-form', params: { fromReq: r.id } })} accessibilityRole="button" style={[s.quiet, { alignSelf: 'flex-start' }]}>
          <Text style={s.linkT}>Move to Ongoing</Text>
        </Pressable>
      ) : null}
      <WatchDone r={r} />
      {r.hasChecklist || isListEditor(c, r) ? (
        <Checklist
          rid={r.id} r={r} title={r.hasChecklist ? 'Checklist' : 'Add a checklist'}
          addPlaceholder={r.hasChecklist ? 'Add an item — or paste a list' : 'Add a checklist — one item per line'} empty={r.hasChecklist ? 'Nothing on it yet.' : undefined}
        />
      ) : null}
      <HomePhotos rid={r.id} canAdd={!r.deletedAt && isListEditor(c, r)} />
      {r.createdByUid === me || c.admin ? (
        <Opt
          title="Everyone at Home can see it" sub="Otherwise only the people in it." on={r.visibility === 'home'}
          onPress={() => {
            const v = r.visibility === 'home' ? 'private' : 'home';
            hd.write(r.id, me, { visibility: v }, 'visibility', null, { visibility: v });
            say(v === 'home' ? 'Everyone at Home can see it' : 'Only the people in it can see it');
          }}
        />
      ) : null}
      {asker ? (
        <Button
          title={own ? 'Delete task' : 'Delete request'} kind="danger" style={{ marginTop: S[4] }}
          onPress={() => Alert.alert('Delete this request?',
            '“' + r.text + '”\n\nThis will remove the request from both people’s request lists. This cannot be undone.' + (r.linkedActionId ? '\n\nThe Action already added to Ledger will remain.' : ''), [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete request', style: 'destructive', onPress: () => { hd.softDelete(r.id, me, !!r.linkedActionId); router.back(); say('Request deleted'); } },
            ])}
        />
      ) : null}
    </View>
  );
}

// Edit: whoever asked (while it waits), or an admin while it's open; each edit is in its updates
function Edit({ r, done }: { r: HomeReq; done: () => void }) {
  const { say } = useStore();
  const h = useHome(), c = h.ctx;
  const own = ownIdea(r);
  const [text, setText] = useState(r.text);
  const [timing, setTiming] = useState(r.requestedTiming || 'none');
  const [date, setDate] = useState(r.requestedDate || addDays(c.today, 1));
  const [why, setWhy] = useState(r.why || '');
  const [note, setNote] = useState(r.note || '');
  const [err, setErr] = useState('');
  function save() {
    const t = text.trim();
    if (!t) { setErr('Say what’s needed.'); return; }
    const d = timing === 'date' ? date : null;
    const patch: Record<string, unknown> = { text: t.slice(0, 280), note: note.trim() ? note.trim().slice(0, 500) : null, requestedTiming: timing, requestedDate: d };
    if (why.trim() || r.why) patch.why = why.trim() ? why.trim().slice(0, 300) : null;
    const changed = patch.text !== r.text || patch.note !== (r.note || null) || timing !== (r.requestedTiming || 'none') || d !== (r.requestedDate || null)
      || ('why' in patch && patch.why !== (r.why || null));
    if (!changed) { done(); return; }
    const meta: Record<string, unknown> = { timing, date: d };
    if (patch.text !== r.text) meta.fromText = String(r.text).slice(0, 280);
    hd.write(r.id, h.me, patch, 'edited', null, meta);
    say('Saved');
    done();
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={own ? 'Edit task' : 'Edit request'} onClose={done} closeLabel="Cancel" />
        <Label t="What’s needed?" />
        <TextInput style={[s.input, s.multi]} value={text} onChangeText={setText} multiline maxLength={280} accessibilityLabel="What’s needed" />
        <When timing={timing} setTiming={setTiming} date={date} setDate={setDate} noneLabel="No date" today={c.today} />
        <Label t="Why it matters" opt />
        <TextInput style={[s.input, s.multi]} value={why} onChangeText={setWhy} multiline maxLength={300} accessibilityLabel="Why it matters" />
        <Label t="Note" opt />
        <TextInput style={[s.input, s.multi]} value={note} onChangeText={setNote} multiline maxLength={500} accessibilityLabel="Note" />
        <Text style={[T.meta, { marginTop: S[3] }]}>{'Saved changes show in its updates' + (r.requesterUid !== h.me && !own ? ', for ' + nameOf(c, r.requesterUid) + ' to see' : '') + '.'}</Text>
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]}>{err}</Text> : null}
        <Button title="Save" onPress={save} style={{ marginTop: S[5] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function CantDo({ r, done }: { r: HomeReq; done: () => void }) {
  const { say } = useStore();
  const h = useHome();
  const [why, setWhy] = useState('');
  const who = nameOf(h.ctx, r.requesterUid);
  function send() {
    const t = why.trim().slice(0, 200);
    hd.write(r.id, h.me, { status: 'cant_do', cantDoReason: t || null }, 'cant_do', t || null, {});
    say(who + ' will see you can’t do it');
    done();
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Can’t do it" sub={r.text} onClose={done} closeLabel="Back" />
        <Label t="Why" opt />
        <TextInput style={[s.input, s.multi]} value={why} onChangeText={setWhy} multiline maxLength={200} placeholder="e.g. Out until Friday" placeholderTextColor={C.text3} autoFocus accessibilityLabel="Why" />
        <Button title={'Tell ' + who} onPress={send} style={{ marginTop: S[5] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ChooseDay({ r, done }: { r: HomeReq; done: () => void }) {
  const { say } = useStore();
  const h = useHome(), c = h.ctx;
  const [date, setDate] = useState(r.requestedDate && r.requestedDate >= c.today ? r.requestedDate : addDays(c.today, 1));
  async function go() {
    const res = await hd.accept(r.id, h.me, date, acceptAction(r, date, nameOf(c, r.requesterUid), new Date().toISOString()));
    if (res === 'ok') say('Planned for ' + dayWord(date, c.today));
    else if (res === 'deleted') say('That request was deleted.');
    else if (res === 'failed') say('Couldn’t plan the request — try again.');
    done();
  }
  const quick = [c.today, addDays(c.today, 1), addDays(c.today, 2)];
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Choose day" sub={(ownIdea(r) ? 'Your task' : 'From ' + nameOf(c, r.requesterUid)) + ' · ' + r.text} onClose={done} closeLabel="Back" />
      <View style={s.btns}>
        {quick.map((d) => (
          <Pressable key={d} onPress={() => setDate(d)} accessibilityRole="radio" accessibilityState={{ selected: date === d }} style={[s.btn, date === d && s.btnGold]}>
            <Text style={[s.btnT, date === d && { color: C.ink }]}>{d === c.today ? 'Today' : d === quick[1] ? 'Tomorrow' : shortDay(d)}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.dayRow}>
        <Text style={T.body}>Day</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
          <Text style={T.sub}>{shortDay(date)}</Text>
          <DayPicker label="Day" value={date} onChange={(d) => setDate(d < c.today ? c.today : d)} />
        </View>
      </View>
      <Button title={'Add to ' + (date === c.today ? 'today' : dayWord(date, c.today))} onPress={go} style={{ marginTop: S[5] }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  state: { color: C.gold, fontSize: 15, fontWeight: '600', marginTop: S[3] },
  link: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 52, marginTop: S[3], paddingHorizontal: S[3], backgroundColor: C.surface2, borderRadius: R.md },
  linkK: { color: C.text3, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[4] },
  btn: { minHeight: 44, paddingHorizontal: S[4], borderRadius: R.md, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  btnGold: { backgroundColor: C.gold },
  btnT: { color: C.text, fontSize: 15, fontWeight: '600' },
  chip: { minHeight: 40, paddingHorizontal: S[4], borderRadius: 20, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  quiet: { minHeight: 44, justifyContent: 'center' },
  linkT: { color: C.gold, fontSize: 15, fontWeight: '600' },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  multi: { minHeight: 72, paddingTop: 12, textAlignVertical: 'top' },
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, marginTop: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
