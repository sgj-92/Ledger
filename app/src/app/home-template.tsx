// A recurring responsibility (index.html openHomeRecurring): set it up once, or edit the series
// (from the next one). What, who (a named person, or anyone at Home), how it repeats, from and
// until when, at what time, why, a note, a checklist each time, and who can see it.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hf from '../data/homeForms';
import { Button, Chip, SheetHead } from '../ui/parts';
import { Label, Opt } from '../ui/Home';
import { DayPicker, TimePicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import type { Template } from '../core/home';
import { activeMembers, listLines, meFirst, shortDay } from '../core/home';
import {
  RC_DAYS, RC_FREQ, RC_WEEK, dayOn, pickDay, pickFreq, rcError, rcFields, rcNewDoc, rcPreview, rcSavedToast, rcShared, rcStart, readSchedule,
} from '../core/homeForms';

const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London'; } catch { return 'Europe/London'; } };

export default function HomeTemplateSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const h = useHome();
  const t = id ? h.recurring.find((x) => x.id === String(id)) || null : null;
  if (id && !t) {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead title="Edit responsibility" onClose={() => router.back()} />
        <Text style={T.sub}>{h.state === 'loading' ? 'Loading…' : 'This isn’t here any more.'}</Text>
      </ScrollView>
    );
  }
  return <Form t={t} />;
}

// read once the responsibility is known, so an edit starts from what it is
function Form({ t }: { t: Template | null }) {
  const { say } = useStore();
  const h = useHome(), c = h.ctx, me = h.me;
  const editing = !!t;
  const people = meFirst(c, activeMembers(c));
  const [f, setF] = useState(() => rcStart(c, people, t));
  const [title, setTitle] = useState(t ? t.title : '');
  const [why, setWhy] = useState(t && t.why ? t.why : '');
  const [note, setNote] = useState(t && t.note ? t.note : '');
  const [list, setList] = useState(t ? (t.checklist || []).join('\n') : '');
  const [monthDay, setMonthDay] = useState(String(f.sc.monthDay || 1));
  const [every, setEvery] = useState(String(f.sc.every || 2));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const sc = f.sc;
  const read = readSchedule(sc, monthDay, every, c.today);
  const shared = rcShared(c, f);
  const setSc = (patch: Partial<typeof sc>) => setF({ ...f, sc: { ...sc, ...patch } });

  async function save() {
    const e = rcError(title, f, read, c.today);
    if (e) { setErr(e); return; }
    setBusy(true); setErr('');
    const now = new Date().toISOString();
    const fields = rcFields(c, f, read, { title, note, why, list: listLines(list) }, t, zone(), now);
    const ok = editing ? await hf.updateTemplate(t!.id, fields) : await hf.createTemplate(hf.newTemplateId(), rcNewDoc(h.homeId, me, fields, now));
    if (!ok) { setBusy(false); setErr('Couldn’t save it — check your connection and try again.'); return; }
    router.back();
    say(rcSavedToast(read, editing, c.today));
  }

  const daysOn = sc.freq === 'weekdays' || sc.freq === 'weekly';
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={editing ? 'Edit responsibility' : 'Recurring responsibility'} sub={editing ? 'Changes apply from the next one.' : 'Set it up once; it comes round by itself.'}
          onClose={() => router.back()} closeLabel="Cancel" />
        <Label t="What" />
        <TextInput style={[s.input, s.multi]} value={title} onChangeText={setTitle} multiline maxLength={280} placeholder="e.g. School uniform washed, ironed and ready"
          placeholderTextColor={C.text3} accessibilityLabel="What" />
        <Label t="Who" />
        <View style={s.chips}>
          <Chip title="A named person" on={f.mode === 'assigned'} onPress={() => setF({ ...f, mode: 'assigned' })} />
          <Chip title="Anyone at Home" on={f.mode === 'anyone'} onPress={() => setF({ ...f, mode: 'anyone' })} />
        </View>
        {f.mode === 'assigned' ? (
          <View>
            <Label t="For" />
            <View style={s.chips}>
              {people.map((m) => <Chip key={m.uid} title={m.uid === me ? 'Me' : m.displayName || 'Someone'} on={f.assignee === m.uid} onPress={() => setF({ ...f, assignee: m.uid })} />)}
            </View>
          </View>
        ) : null}
        <Label t="Repeats" />
        <View style={s.chips}>
          {RC_FREQ.map(([v, l]) => <Chip key={v} title={l} on={sc.freq === v} onPress={() => setF({ ...f, sc: pickFreq(sc, v, c.today) })} />)}
        </View>
        {daysOn ? (
          <View>
            <Label t="On" />
            <View style={s.chips}>
              {RC_WEEK.map((d) => <Chip key={d} title={RC_DAYS[d]} on={dayOn(sc, d)} onPress={() => setF({ ...f, sc: pickDay(sc, d) })} />)}
            </View>
          </View>
        ) : null}
        {sc.freq === 'monthly' ? (
          <View>
            <Label t="Day of the month" />
            <TextInput style={[s.input, s.num]} value={monthDay} onChangeText={(v) => setMonthDay(v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" accessibilityLabel="Day of the month" />
          </View>
        ) : null}
        {sc.freq === 'interval' ? (
          <View>
            <Label t="Every how many days" />
            <TextInput style={[s.input, s.num]} value={every} onChangeText={(v) => setEvery(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" accessibilityLabel="Every how many days" />
          </View>
        ) : null}
        <View style={s.dayRow}>
          <Text style={T.body}>Starts</Text>
          <View style={s.right}>
            <Text style={T.sub}>{shortDay(sc.startDate || c.today)}</Text>
            <DayPicker label="Starts" value={sc.startDate || c.today} onChange={(d) => setSc({ startDate: d })} />
          </View>
        </View>
        <View style={s.dayRow}>
          <Text style={T.body}>Time <Text style={T.meta}>optional</Text></Text>
          <View style={s.right}>
            {sc.time ? (
              <Pressable onPress={() => setSc({ time: null })} accessibilityRole="button" accessibilityLabel="No time" hitSlop={8}><Text style={s.clear}>Clear</Text></Pressable>
            ) : null}
            {sc.time ? <TimePicker label="Time" value={sc.time} onChange={(v) => setSc({ time: v })} /> : (
              <Pressable onPress={() => setSc({ time: '09:00' })} accessibilityRole="button" style={s.add}><Text style={s.clear}>Add a time</Text></Pressable>
            )}
          </View>
        </View>
        <View style={s.dayRow}>
          <Text style={T.body}>Ends <Text style={T.meta}>optional</Text></Text>
          <View style={s.right}>
            {sc.endDate ? (
              <>
                <Pressable onPress={() => setSc({ endDate: null })} accessibilityRole="button" accessibilityLabel="No end date" hitSlop={8}><Text style={s.clear}>Clear</Text></Pressable>
                <DayPicker label="Ends" value={sc.endDate} onChange={(d) => setSc({ endDate: d })} />
              </>
            ) : (
              <Pressable onPress={() => setSc({ endDate: sc.startDate && sc.startDate > c.today ? sc.startDate : c.today })} accessibilityRole="button" style={s.add}>
                <Text style={s.clear}>Add an end</Text>
              </Pressable>
            )}
          </View>
        </View>
        <Label t="Why it matters" opt />
        <TextInput style={s.input} value={why} onChangeText={setWhy} maxLength={300} placeholder="e.g. so the uniform is ready for Monday" placeholderTextColor={C.text3} accessibilityLabel="Why it matters" />
        <Label t="Note" opt />
        <TextInput style={s.input} value={note} onChangeText={setNote} maxLength={500} accessibilityLabel="Note" />
        <Label t="Checklist each time · one per line" opt />
        <TextInput style={[s.input, { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }]} value={list} onChangeText={setList} multiline maxLength={4000}
          accessibilityLabel="Checklist each time, one per line" />
        <Opt title="Everyone at Home can see it" sub={f.mode === 'anyone' ? 'Always, so anyone can take it.' : 'Otherwise only the people in it.'} on={shared}
          onPress={() => { if (f.mode !== 'anyone') setF({ ...f, shared: !shared, shareTouched: true }); }} />
        <Text style={[T.meta, { marginTop: S[4] }]}>{rcPreview(read, c.today)}</Text>
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityRole="alert">{err}</Text> : null}
        <Button title={editing ? 'Save' : 'Set it up'} onPress={save} disabled={busy} style={{ marginTop: S[5] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  multi: { minHeight: 72, paddingTop: 12, textAlignVertical: 'top' },
  num: { width: 100 },
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, marginTop: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  right: { flexDirection: 'row', alignItems: 'center', gap: S[3] },
  clear: { color: C.gold, fontSize: 15, fontWeight: '600' },
  add: { minHeight: 44, justifyContent: 'center' },
});
