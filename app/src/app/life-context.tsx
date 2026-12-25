// Life context (index.html openLifeContextSheet and openLifeContextDaySheet): what affected a
// day, private to him. ?id= edits a record; ?date= adds one starting that day; ?date=&list=1
// lists the day's records, each to edit, with Add context. It sits beside the day's facts and
// never changes them. Saving builds on the stored record (ledger_life_context/<id>).
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { Button, Chip, SheetHead } from '../ui/parts';
import { DayPicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import { LC_AREAS, LC_CATEGORIES, LifeContext, lcAreasLabel, lcCategoryLabel, lcSpanLabel, lifeContextFor, niceDate, shortDate } from '../core/me';

type Span = 'day' | 'days' | 'ongoing';

export default function LifeContextSheet() {
  const p = useLocalSearchParams<{ id?: string; date?: string; list?: string }>();
  const { today } = useStore();
  const { lifeContext, loaded } = useMe();
  const date = String(p.date || today);
  if (p.list) return <DayList date={date} today={today} all={lifeContext} />;
  if (p.id) {
    const r = lifeContext.find((x) => x.id === p.id) || null;
    if (!r) {
      return (
        <View style={s.wrap}>
          <SheetHead title="Life context" sub={loaded ? 'This record is no longer here.' : undefined} onClose={() => router.back()} />
        </View>
      );
    }
    return <Editor key={r.id} r={r} date={r.startDate || date} today={today} />;
  }
  return <Editor r={null} date={date} today={today} />;
}

function DayList({ date, today, all }: { date: string; today: string; all: LifeContext[] }) {
  const list = lifeContextFor(all, date, today);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Life context" sub={niceDate(date)} onClose={() => router.back()} />
      <View style={s.card}>
        {list.map((r) => (
          <Pressable
            key={r.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/life-context', params: { id: r.id } })}
            style={({ pressed }) => [s.row, pressed && { backgroundColor: C.surface3 }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={T.body}>{lcCategoryLabel(r)}</Text>
              <Text style={T.meta}>{lcSpanLabel(r, today) + ' · ' + lcAreasLabel(r) + (r.status === 'resolved' ? ' · resolved' : '')}</Text>
              {String(r.note || '').trim() ? <Text style={[T.sub, { marginTop: 2 }]}>{String(r.note).trim()}</Text> : null}
            </View>
            <Text style={{ color: C.text3, fontSize: 20 }}>›</Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button" onPress={() => router.push({ pathname: '/life-context', params: { date } })}
          style={({ pressed }) => [s.row, { borderBottomWidth: 0 }, pressed && { backgroundColor: C.surface3 }]}
        >
          <Text style={{ color: C.gold, fontSize: 20, width: 22 }}>+</Text>
          <Text style={[T.body, { flex: 1 }]}>Add context</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function Editor({ r, date, today }: { r: LifeContext | null; date: string; today: string }) {
  const { say } = useStore();
  const [cat, setCat] = useState<string | null>(r ? r.category || null : null);
  const [label, setLabel] = useState(r && r.label ? r.label : '');
  const [areas, setAreas] = useState<string[]>(r ? (r.areas || []).slice() : []);
  const [span, setSpan] = useState<Span>(r ? (r.endDate === r.startDate ? 'day' : !r.endDate && r.status !== 'resolved' ? 'ongoing' : 'days') : 'day');
  const [start, setStart] = useState(r && r.startDate ? r.startDate : date);
  const [end, setEnd] = useState((r && r.endDate) || (r && r.startDate) || date);
  const [note, setNote] = useState(r && r.note ? r.note : '');
  const [err, setErr] = useState('');
  const [confirm, setConfirm] = useState(false);
  const toggleArea = (k: string) => setAreas((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]));

  async function save() {
    if (!cat) { setErr('Choose what happened.'); return; }
    const e = span === 'day' ? start : span === 'days' ? end : null;
    if (span === 'days' && (!end || end < start)) { setErr('Choose an end on or after the start.'); return; }
    const now = new Date().toISOString();
    const id = (r && r.id) || fb.newRecordId('ledger_life_context');
    const { id: _id, ...base } = (r || {}) as LifeContext;
    const out: Record<string, unknown> = {
      ...base, category: cat, label: cat === 'other' ? label.trim().slice(0, 60) || null : null,
      note: note.trim().slice(0, 500) || null, startDate: start, endDate: e,
      areas: areas.length ? LC_AREAS.map((a) => a.key).filter((k) => areas.includes(k)) : ['day'],
      status: span === 'ongoing' ? 'active' : r && r.status === 'resolved' ? 'resolved' : e && e < today ? 'resolved' : 'active',
      createdAt: (r && r.createdAt) || now, updatedAt: now,
    };
    if (out.status === 'active') out.resolvedAt = null;
    router.back();
    await fb.setRecord('ledger_life_context', id, out).catch(() => say('Couldn’t save that. Try again.'));
    say('Life context saved');
  }
  async function resolve() {
    if (!r || !r.startDate) return;
    const e = r.endDate && r.endDate < today ? r.endDate : today < r.startDate ? r.startDate : today;
    const { id: _id, ...base } = r;
    router.back();
    await fb.setRecord('ledger_life_context', r.id, { ...base, status: 'resolved', endDate: e, resolvedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    say('Marked resolved');
  }
  async function remove() {
    if (!r) return;
    if (!confirm) { setConfirm(true); return; }
    router.back();
    await fb.deleteRecord('ledger_life_context', r.id);
    say('Life context deleted');
  }
  const canResolve = !!r && r.status !== 'resolved' && span !== 'day';

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Life context" sub="What affected the day. Private to you." onClose={() => router.back()} />

        <Text style={s.label}>What happened</Text>
        <View style={s.chips} accessibilityRole="radiogroup">
          {LC_CATEGORIES.map((c) => <Chip key={c.key} title={c.label} on={cat === c.key} onPress={() => { setCat(c.key); setErr(''); }} />)}
        </View>
        {cat === 'other' ? (
          <>
            <Text style={s.label}>What was it?</Text>
            <TextInput style={s.input} value={label} onChangeText={setLabel} maxLength={60} autoFocus accessibilityLabel="What was it?" placeholderTextColor={C.text3} />
          </>
        ) : null}

        <Text style={s.label}>Affected</Text>
        <View style={s.chips}>
          {LC_AREAS.map((a) => (
            <Pressable
              key={a.key} accessibilityRole="checkbox" accessibilityState={{ checked: areas.includes(a.key) }} onPress={() => toggleArea(a.key)}
              style={({ pressed }) => [s.chip, areas.includes(a.key) && s.chipOn, pressed && { opacity: 0.7 }]}
            >
              <Text style={[s.chipText, areas.includes(a.key) && { color: C.ink }]}>{a.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={s.label}>How long</Text>
        <View style={s.chips} accessibilityRole="radiogroup">
          <Chip title="Just this day" on={span === 'day'} onPress={() => setSpan('day')} />
          <Chip title="Several days" on={span === 'days'} onPress={() => setSpan('days')} />
          <Chip title="Ongoing" on={span === 'ongoing'} onPress={() => setSpan('ongoing')} />
        </View>
        <View style={s.dateRow}>
          <Text style={[T.body, { flex: 1 }]}>From</Text>
          <DayPicker label="From" value={start} onChange={(d) => { setStart(d); setErr(''); }} />
        </View>
        {span === 'days' ? (
          <View style={s.dateRow}>
            <Text style={[T.body, { flex: 1 }]}>Until</Text>
            <DayPicker label="Until" value={end} onChange={(d) => { setEnd(d); setErr(''); }} />
          </View>
        ) : null}

        <Text style={s.label}>Note <Text style={{ textTransform: 'none', fontWeight: '400' }}>optional</Text></Text>
        <TextInput style={[s.input, { minHeight: 70 }]} value={note} onChangeText={setNote} maxLength={500} multiline accessibilityLabel="Note" placeholderTextColor={C.text3} />

        {err ? <Text style={{ color: C.danger, marginTop: S[3] }} accessibilityLiveRegion="assertive">{err}</Text> : null}
        <Button title="Save" onPress={save} style={{ marginTop: S[6] }} />

        {r ? (
          <View style={[s.card, { marginTop: S[5] }]}>
            {canResolve ? (
              <Pressable accessibilityRole="button" onPress={resolve} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.surface3 }]}>
                <Text style={[T.body, { flex: 1 }]}>Mark resolved</Text>
                <Text style={T.meta}>{'ends ' + (today < start ? shortDate(start) : 'today')}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={remove} style={({ pressed }) => [s.row, { borderBottomWidth: 0 }, pressed && { backgroundColor: C.surface3 }]}>
              <Text style={[T.body, { flex: 1, color: C.danger }]}>{confirm ? 'Tap again to delete' : 'Delete'}</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold, borderColor: C.gold },
  chipText: { color: C.text, fontSize: 14, fontWeight: '500' },
  dateRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginTop: S[3] },
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, padding: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, textAlignVertical: 'top' },
  card: { backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 52, paddingHorizontal: S[4], paddingVertical: S[2], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
