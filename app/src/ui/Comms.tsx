// The Communications Centre's shared pieces: a conversation, matter or person row, a field that
// saves when it's left, the movement list with its adder, and a record's Actions.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

import { C, R, S, T } from './theme';
import { Chip } from './parts';
import type { Action } from '../core/types';
import { relativeDayLabel } from '../core/dates';
import { Entry, LOG_ADD_KINDS, LOG_KIND_LABEL, dayOf, friendlyDay } from '../core/commsCentre';
import { MsConn } from '../core/commsMs';
import { watchMsConn } from '../data/commsMs';

// Microsoft 365 for the sweep: connected or not, live (undefined until the first answer)
export function useMsConn(): MsConn | null | undefined {
  const [c, setC] = useState<MsConn | null | undefined>(undefined);
  useEffect(() => watchMsConn(setC), []);
  return c;
}

// the state's colour, as the web's cv-mark: needs me is gold, waiting is soft, the rest quiet
export function stateColor(state: string | undefined): string {
  const st = state || 'needs_me';
  if (st === 'needs_me') return C.gold;
  if (st === 'waiting_on_person' || st === 'waiting_on_third_party') return C.gold2;
  if (st === 'follow_up_later') return C.text2;
  return C.line2;
}

export function Row({ title, sub, aside, when, mark, onPress, label, dim }: {
  title: string; sub?: string; aside?: string; when?: string; mark?: string | null; onPress: () => void; label?: string; dim?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityLabel={label || [title, sub, aside, when].filter(Boolean).join(', ')}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: C.surface2 }]}
    >
      {mark !== null ? <View style={[s.mark, { backgroundColor: mark || C.line2 }]} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[T.body, dim && { color: C.text2 }]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {aside || when ? (
        <View style={s.aside}>
          {aside ? <Text style={s.asideText} numberOfLines={1}>{aside}</Text> : null}
          {when ? <Text style={[T.meta, { fontSize: 12 }]} numberOfLines={1}>{when}</Text> : null}
        </View>
      ) : null}
      <Text style={s.chev}>›</Text>
    </Pressable>
  );
}

// a text field that saves when it's left (and when the sheet goes, if it changed)
export function Field({ label, value, onSave, ...rest }: { label?: string; value: string; onSave: (t: string) => void } & TextInputProps) {
  const [t, setT] = useState(value);
  const was = useRef(value);
  const latest = useRef({ t, onSave });
  latest.current = { t, onSave };
  // a change from elsewhere shows, unless it's being typed over
  useEffect(() => { if (value !== was.current) { was.current = value; setT(value); } }, [value]);
  useEffect(() => () => { const L = latest.current; if (L.t !== was.current) L.onSave(L.t); }, []);
  function save() { if (t !== was.current) { was.current = t; onSave(t); } }
  return (
    <View style={{ marginTop: S[4] }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <TextInput
        style={[s.input, rest.multiline && { minHeight: 72, paddingTop: 12, textAlignVertical: 'top' }]} value={t} onChangeText={setT} onBlur={save}
        placeholderTextColor={C.text3} accessibilityLabel={label || rest.placeholder} {...rest}
      />
    </View>
  );
}

export function Chips<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V | ''; onChange: (v: V) => void }) {
  return (
    <View style={s.chips}>
      {options.map((o) => <Chip key={o.value} title={o.label} on={value === o.value} onPress={() => onChange(o.value)} />)}
    </View>
  );
}

// Movement: what kind (Received, Sent, Call, Note) and a line
export function LogAdder({ onAdd }: { onAdd: (kind: string, text: string) => void }) {
  const [kind, setKind] = useState('received');
  const [text, setText] = useState('');
  function add() { const v = text.trim(); if (!v) return; onAdd(kind, v.slice(0, 500)); setText(''); }
  return (
    <View>
      <Chips options={LOG_ADD_KINDS} value={kind} onChange={setKind} />
      <View style={s.addRow}>
        <TextInput
          style={[s.input, { flex: 1, minWidth: 0 }]} value={text} onChangeText={setText} placeholder="What happened?" placeholderTextColor={C.text3}
          returnKeyType="done" onSubmitEditing={add} maxLength={500} accessibilityLabel="What happened"
        />
        <Pressable onPress={add} disabled={!text.trim()} accessibilityRole="button" style={[s.addBtn, !text.trim() && { opacity: 0.4 }]}>
          <Text style={{ color: C.ink, fontWeight: '600' }}>Log</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function Movement({ entries, today, empty }: { entries: Entry[]; today: string; empty: string }) {
  const [all, setAll] = useState(false);
  if (!entries.length) return <Text style={[T.meta, { marginTop: S[3] }]}>{empty}</Text>;
  const shown = all ? entries : entries.slice(0, 12);
  return (
    <View style={{ marginTop: S[3] }}>
      {shown.map((e, i) => (
        <View key={i} style={s.entry}>
          <Text style={s.entryKind}>{LOG_KIND_LABEL[e.kind || 'note'] || 'Note'}</Text>
          <View style={{ flex: 1 }}>
            <Text style={T.sub}>{(e.who ? e.who + ' · ' : '') + String(e.text || '')}</Text>
            <Text style={[T.meta, { fontSize: 12, marginTop: 1 }]}>{e.at ? cap(friendlyDay(dayOf(e.at), today)) : ''}</Text>
          </View>
        </View>
      ))}
      {entries.length > shown.length ? (
        <Pressable onPress={() => setAll(true)} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center' }}>
          <Text style={s.link}>Show all {entries.length}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ActionList({ list, today, empty, onOpen }: { list: Action[]; today: string; empty: string; onOpen: (c: Action) => void }) {
  if (!list.length) return <Text style={[T.meta, { marginTop: S[1] }]}>{empty}</Text>;
  return (
    <View>
      {list.map((c) => {
        const done = c.status === 'completed';
        return (
          <Pressable key={c.id} onPress={() => onOpen(c)} accessibilityRole="button" style={({ pressed }) => [s.act, pressed && { opacity: 0.6 }]}>
            <View style={[s.dot, done && { backgroundColor: C.gold, borderColor: C.gold }]} />
            <Text style={[T.body, { flex: 1 }, done && { color: C.text3, textDecorationLine: 'line-through' }]} numberOfLines={2}>{c.title}</Text>
            <Text style={T.meta}>{c.date ? relativeDayLabel(c.date, today) : ''}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// a setting on one line: its name, its value, tapped to change it
export function Line({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label + ': ' + value} style={({ pressed }) => [s.line, pressed && { opacity: 0.6 }]}>
      <Text style={T.body}>{label}</Text>
      <Text style={[T.sub, { flexShrink: 1, textAlign: 'right' }]} numberOfLines={1}>{value + '  ›'}</Text>
    </Pressable>
  );
}

export const cap = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 60, paddingVertical: S[2], paddingHorizontal: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  mark: { width: 8, height: 8, borderRadius: 4 },
  aside: { alignItems: 'flex-end', maxWidth: 150 },
  asideText: { color: C.text2, fontSize: 13, fontWeight: '600' },
  chev: { color: C.text3, fontSize: 20 },
  label: { ...T.label, marginBottom: S[2] } as object,
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  addRow: { flexDirection: 'row', gap: S[2], marginTop: S[3] },
  addBtn: { minHeight: 48, paddingHorizontal: S[5], borderRadius: R.md, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  entry: { flexDirection: 'row', gap: S[3], paddingVertical: S[2], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  entryKind: { width: 70, color: C.text3, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, paddingTop: 2 },
  act: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.4, borderColor: C.line2 },
  link: { color: C.gold, fontSize: 14, fontWeight: '600' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S[3], minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line, marginTop: S[2] },
});
