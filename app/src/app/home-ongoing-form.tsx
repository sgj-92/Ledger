// An ongoing task's forms (index.html openOngoingForm, openOngoingSteps, openOngoingWaiting):
// start one, edit it, or move a request into one (?fromReq: the request becomes its first
// step, undated, still the asker's); add steps, one per line, each an ordinary request for
// someone with a date if it has one (?mode=steps); or say who it's waiting on (?mode=waiting).
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import * as hf from '../data/homeForms';
import { Button, Chip, SheetHead } from '../ui/parts';
import { Label, Opt } from '../ui/Home';
import { DayPicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import type { HomeReq, Ongoing } from '../core/home';
import { activeMembers, listLines, meFirst, member, shortDay } from '../core/home';
import type { When } from '../core/homeForms';
import {
  WHEN_OPTS, fromReqPatch, ogFields, ogFromNote, ogNewDoc, ogSaveLabel, ogSavedToast, ogTitle, pickWhen, stepDoc, stepMeta, stepsButton, stepsOgPatch, stepsToast,
  waitingNext, waitingToast, waitingUnchanged, whenKind,
} from '../core/homeForms';
import { addDays } from '../core/dates';

const OFFLINE = 'Couldn’t save it — check your connection and try again.';
let lastFor = '';   // the last person given steps, as the web remembers it

export default function HomeOngoingForm() {
  const p = useLocalSearchParams<{ id?: string; mode?: string; fromReq?: string }>();
  const h = useHome();
  const o = p.id ? h.ongoing.find((x) => x.id === String(p.id)) || null : null;
  const r = p.fromReq ? h.find(String(p.fromReq)) : null;
  if ((p.id && !o) || (p.fromReq && !r)) {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead title="Ongoing" onClose={() => router.back()} />
        <Text style={T.sub}>{h.state === 'loading' ? 'Loading…' : 'This isn’t here any more.'}</Text>
      </ScrollView>
    );
  }
  if (o && p.mode === 'steps') return <Steps o={o} />;
  if (o && p.mode === 'waiting') return <Waiting o={o} />;
  return <Task o={o} fromReq={r} />;
}

function Task({ o, fromReq }: { o: Ongoing | null; fromReq: HomeReq | null }) {
  const { say, removeAction } = useStore();
  const h = useHome(), c = h.ctx, me = h.me;
  const editing = !!o;
  const src = o || fromReq;
  const [title, setTitle] = useState(o ? o.title : fromReq ? fromReq.text : '');
  const [why, setWhy] = useState((src && src.why) || '');
  const [note, setNote] = useState((src && src.note) || '');
  const [shared, setShared] = useState(editing ? o!.visibility === 'home' : fromReq ? fromReq.visibility === 'home' : false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // his Action for it comes off his day: it becomes an undated step
  const a = fromReq && fromReq.status !== 'done' ? h.linkedAction(fromReq) : null;

  async function save() {
    if (!title.trim()) { setErr('Say what it is.'); return; }
    setBusy(true); setErr('');
    const now = new Date().toISOString(), fields = ogFields(title, why, note, shared);
    let id = o ? o.id : '';
    let ok: boolean;
    if (o) ok = await hf.updateOngoing(o.id, me, fields);
    else {
      id = hf.newOngoingId();
      ok = await hf.createOngoing(id, ogNewDoc(h.homeId, me, fields, fromReq, now), fromReq ? fromReq.id : null, fromReq ? fromReqPatch(id, now) : null);
      if (ok && a) await removeAction(a);
    }
    if (!ok) { setBusy(false); setErr(OFFLINE); return; }
    say(ogSavedToast(editing, !!fromReq));
    if (editing) { router.back(); return; }
    // the new task opens, as the web opens it; from a request, in place of the request
    router.dismiss(fromReq ? 2 : 1);
    router.push({ pathname: '/home-ongoing', params: { id } });
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={ogTitle(editing, !!fromReq)} onClose={() => router.back()} closeLabel="Cancel" />
        {fromReq ? <Text style={[T.meta, { marginBottom: S[2] }]}>{ogFromNote(c, fromReq, a ? a.date : null)}</Text> : null}
        <Label t="What is it?" />
        <TextInput style={[s.input, s.multi]} value={title} onChangeText={setTitle} multiline maxLength={280} placeholder="e.g. Kitchen refit" placeholderTextColor={C.text3}
          accessibilityLabel="What is it?" />
        <Label t="Why it matters" opt />
        <TextInput style={[s.input, s.multi]} value={why} onChangeText={setWhy} multiline maxLength={300} placeholder="Everyone with a step sees this" placeholderTextColor={C.text3}
          accessibilityLabel="Why it matters" />
        <Label t="Note" opt />
        <TextInput style={[s.input, s.multi]} value={note} onChangeText={setNote} multiline maxLength={500} accessibilityLabel="Note" />
        <Opt title="Everyone at Home can see it" sub="Otherwise admins and the people with a step." on={shared} onPress={() => setShared(!shared)} />
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityRole="alert">{err}</Text> : null}
        <Button title={ogSaveLabel(editing, !!fromReq)} onPress={save} disabled={busy} style={{ marginTop: S[5] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Today, Tomorrow, Choose date, No date
function WhenChips({ label, w, setW, today }: { label: string; w: When; setW: (x: When) => void; today: string }) {
  const k = whenKind(w, today);
  return (
    <View>
      <Label t={label} opt={label === 'Chase by'} />
      <View style={s.chips}>
        {WHEN_OPTS.map(([v, l]) => <Chip key={v} title={l} on={k === v} onPress={() => setW(pickWhen(v, w.kind === 'date' && w.date ? w.date : addDays(today, 1), today))} />)}
      </View>
      {k === 'date' ? (
        <View style={s.dayRow}>
          <Text style={T.body}>Date</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
            <Text style={T.sub}>{shortDay(w.date || addDays(today, 1))}</Text>
            <DayPicker label="Date" value={w.date || addDays(today, 1)} onChange={(d) => setW({ kind: 'date', date: d < today ? today : d, chosen: true })} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Steps({ o }: { o: Ongoing }) {
  const { say } = useStore();
  const h = useHome(), c = h.ctx, me = h.me;
  const people = meFirst(c, activeMembers(c));
  const last = member(c, lastFor);
  const [forUid, setFor] = useState(last && last.status === 'active' ? lastFor : me);
  const [w, setW] = useState<When>({ kind: 'none' });
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const n = listLines(text).length;

  async function save() {
    const lines = listLines(text).slice(0, 40);
    if (!lines.length) { setErr('Write a step.'); return; }
    if (o.status !== 'active') { setErr('This ongoing task is finished — reopen it first.'); return; }
    setBusy(true); setErr('');
    const now = new Date().toISOString(), to = forUid;
    const batchId = to !== me && lines.length > 1 ? hf.newBatchId() : null;
    const steps = lines.map((t) => ({ id: hf.newRequestId(), rec: stepDoc(h.homeId, me, t, to, w, o, now), meta: stepMeta(w, o, batchId) }));
    const ok = await hf.addSteps(o.id, me, steps, stepsOgPatch(o, steps.map((x) => x.id), to, me, now));
    if (!ok) { setBusy(false); setErr('Couldn’t add them — check your connection and try again.'); return; }
    lastFor = to;
    if (batchId) hf.announce(h.homeId, me, batchId, steps.map((x) => x.id));
    say(stepsToast(c, lines.length, to));
    router.back();
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Add steps" sub={o.title} onClose={() => router.back()} closeLabel="Back" />
        <Label t="Steps · one per line" />
        <TextInput style={[s.input, { minHeight: 110, paddingTop: 12, textAlignVertical: 'top' }]} value={text} onChangeText={setText} multiline maxLength={4000} autoFocus
          placeholder={'Get three quotes\nChoose the worktop'} placeholderTextColor={C.text3} accessibilityLabel="Steps, one per line" />
        <Label t="For" />
        <View style={s.chips}>
          {people.map((m) => <Chip key={m.uid} title={m.uid === me ? 'Me' : m.displayName || 'Someone'} on={forUid === m.uid} onPress={() => setFor(m.uid)} />)}
        </View>
        <WhenChips label="When" w={w} setW={setW} today={c.today} />
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityRole="alert">{err}</Text> : null}
        <Button title={stepsButton(n)} onPress={save} disabled={busy} style={{ marginTop: S[5] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Waiting({ o }: { o: Ongoing }) {
  const { say } = useStore();
  const h = useHome(), c = h.ctx, me = h.me;
  const prev = o.waiting || null;
  const [on, setOn] = useState(prev ? prev.on : '');
  const [w, setW] = useState<When>(prev && prev.chaseBy ? { kind: 'date', date: prev.chaseBy, chosen: true } : { kind: 'none' });
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    const who = on.trim().slice(0, 80), n = note.trim().slice(0, 500);
    if (!who) { setErr('Say who or what it’s waiting on.'); return; }
    if (o.status !== 'active') { setErr('This ongoing task is finished — reopen it first.'); return; }
    const chase = w.kind === 'today' ? c.today : w.kind === 'date' ? w.date || null : null;
    if (w.kind === 'date' && !chase) { setErr('Choose a date.'); return; }
    if (waitingUnchanged(prev, who, chase, n)) { router.back(); return; }
    setBusy(true); setErr('');
    await hd.ongoingPost(o.id, me, 'waiting', n || null, { on: who, chaseBy: chase }, { waiting: waitingNext(prev, who, chase, me, c.today) });
    say(waitingToast(who, chase, c.today));
    router.back();
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={prev ? 'Waiting on' : 'Waiting on someone'} sub={o.title} onClose={() => router.back()} closeLabel="Back" />
        <Label t="Who, or what" />
        <TextInput style={s.input} value={on} onChangeText={setOn} maxLength={80} autoFocus={!prev} placeholder="e.g. Tara at NAS to reply" placeholderTextColor={C.text3}
          accessibilityLabel="Who, or what" />
        <WhenChips label="Chase by" w={w} setW={setW} today={c.today} />
        <Label t="Note" opt />
        <TextInput style={[s.input, s.multi]} value={note} onChangeText={setNote} multiline maxLength={500} placeholder="e.g. Sent the email on Monday" placeholderTextColor={C.text3}
          accessibilityLabel="Note" />
        <Text style={[T.meta, { marginTop: S[4] }]}>Everyone on the task sees this, and hears about it.</Text>
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityRole="alert">{err}</Text> : null}
        <Button title={prev ? 'Save' : 'Mark as waiting'} onPress={save} disabled={busy} style={{ marginTop: S[5] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  multi: { minHeight: 72, paddingTop: 12, textAlignVertical: 'top' },
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, marginTop: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
