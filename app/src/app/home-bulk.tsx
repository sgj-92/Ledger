// Add several tasks (index.html openHomeBulk and openHomeBulkPreview): a list in, one request
// per line out. Every line is one task; bullets, numbers and checkboxes come off. Check the
// list, change any one's person or day, then one tap makes them all, a few at a time, with
// ids fixed first so a retry never makes a second copy. One summary per list lets the server
// tell each person once.
import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hl from '../data/homeLists';
import { getPref, setPref } from '../data/prefs';
import { Button, SheetHead } from '../ui/parts';
import { DayPicker } from '../ui/Pickers';
import { Label } from '../ui/Home';
import { C, R, S, T } from '../ui/theme';
import type { HomeMember } from '../core/home';
import { activeMembers, listLines, meFirst, shortDay, who } from '../core/home';
import type { BulkRow, BulkWhen } from '../core/homeLists';
import {
  BULK_CHUNK, BULK_MAX, bulkCreatedMeta, bulkDefaultFor, bulkDoneToast, bulkRequestDoc, bulkSummary, bulkWhenLabel, chunks, whenKind,
} from '../core/homeLists';
import { addDays } from '../core/dates';

const DRAFT = 'homeBulkDraft';

export default function HomeBulkSheet() {
  const { say } = useStore();
  const h = useHome(), c = h.ctx;
  const people = useMemo(() => meFirst(c, activeMembers(c)), [c]);
  const [stage, setStage] = useState<'list' | 'check'>('list');
  const [text, setText] = useState(() => getPref<string>(DRAFT) || '');
  // chosen, or (until then) who it's usually for, read now rather than when the sheet opened
  const [forPick, setFor] = useState<string | null>(null);
  const forUid = forPick || bulkDefaultFor(c, activeMembers(c));
  const [when, setWhen] = useState<BulkWhen>({ kind: 'today' });
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [opened, setOpened] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [failedN, setFailedN] = useState(0);
  const batch = useRef<{ id: string; part: number; announced: Record<string, true> }>({ id: '', part: 0, announced: {} });
  const n = listLines(text).length;

  function preview() {
    const lines = listLines(text);
    if (!lines.length) { setErr('Add at least one task.'); return; }
    if (lines.length > BULK_MAX) { setErr('That’s ' + lines.length + ' lines — up to ' + BULK_MAX + ' at a time.'); return; }
    setErr('');
    setRows(lines.map((t) => ({ id: hl.newReqId(), text: t.slice(0, 280), forUid: null, when: null, saved: false })));
    batch.current = { id: hl.newBatchId(), part: 0, announced: {} };
    setStage('check');
  }
  function back() {
    if (busy) return;
    setText(rows.filter((r) => !r.saved && r.text.trim()).map((r) => r.text).join('\n'));
    setErr(''); setStage('list');
  }
  const announce = async (list: BulkRow[]) => {
    const b = batch.current, ids = list.filter((r) => r.saved && !b.announced[r.id]).map((r) => r.id);
    if (!ids.length) return;
    ids.forEach((id) => { b.announced[id] = true; });
    const part = b.part++;
    await hl.announce(b.id + (part ? '_' + part : ''), { homeId: h.homeId, createdByUid: h.me, batchId: b.id, requestIds: ids, count: ids.length, createdAt: new Date().toISOString() });
  };
  async function create() {
    if (busy) return;
    const todo = rows.filter((r) => !r.saved && r.text.trim());
    if (!todo.length) return;
    if (todo.some((r) => !(r.forUid || forUid))) { setErr('Choose who they’re for.'); return; }
    setErr('');
    const all = rows.filter((r) => r.saved || r.text.trim()).map((r) => ({ ...r }));
    const total = all.length;
    let done = total - todo.length;
    setBusy('Creating ' + done + ' of ' + total + '…');
    const saved: BulkRow[] = [], failed: BulkRow[] = [];
    for (const chunk of chunks(all.filter((r) => !r.saved), BULK_CHUNK)) {
      const now = new Date().toISOString();
      const ok = await hl.writeChunk(h.me, chunk.map((r) => ({
        id: r.id, rec: bulkRequestDoc(h.homeId, h.me, r, String(forUid), when, note.trim(), why.trim(), now), meta: bulkCreatedMeta(r, when, batch.current.id),
      })));
      // failed, or we can't tell: whichever of these exist were made
      const there = ok ? chunk.map(() => true) : await Promise.all(chunk.map((r) => hl.exists(r.id)));
      chunk.forEach((r, k) => { if (there[k]) { r.saved = true; saved.push(r); } else failed.push(r); });
      done = all.filter((r) => r.saved).length;
      setBusy('Creating ' + done + ' of ' + total + '…');
    }
    await announce(all);
    setRows(all); setBusy(null); setFailedN(failed.length);
    if (!failed.length) {
      setPref(DRAFT, '');
      router.back();
      say(bulkDoneToast(c, saved, String(forUid), (u) => who(c, u)));
      return;
    }
    setErr((saved.length ? saved.length + ' of ' + (saved.length + failed.length) + ' were created. ' : 'Nothing was created. ')
      + failed.length + ' couldn’t be — check your connection and try again.');
  }

  if (stage === 'list') {
    return (
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
          <SheetHead title="Add several tasks" sub="One per line — type them or paste a list." onClose={() => router.back()} />
          <Label t="Tasks" />
          <TextInput
            style={[s.input, s.big]} value={text} onChangeText={(t) => { setText(t); setPref(DRAFT, t); }} multiline maxLength={6000} autoFocus
            placeholder={'Empty the dishwasher\nWash the school uniform\nPick up the dry cleaning'} placeholderTextColor={C.text3} accessibilityLabel="Tasks, one per line"
          />
          <Label t="For" />
          <Who people={people} me={h.me} value={forUid} onPick={setFor} label="For" />
          <WhenChips value={when} onPick={setWhen} today={c.today} label="When" />
          <Label t="Why they matter" opt />
          <TextInput style={s.input} value={why} onChangeText={setWhy} maxLength={300} placeholder="e.g. the in-laws arrive on Friday" placeholderTextColor={C.text3} accessibilityLabel="Why they matter, for all of them" />
          <Label t="Note for all of them" opt />
          <TextInput style={s.input} value={note} onChangeText={setNote} maxLength={200} placeholder="e.g. before school pickup" placeholderTextColor={C.text3} accessibilityLabel="Note for all of them" />
          {err ? <Text style={s.err} accessibilityRole="alert">{err}</Text> : null}
          <Button title={n ? 'Preview ' + n + (n === 1 ? ' task' : ' tasks') : 'Preview tasks'} onPress={preview} disabled={!n} style={{ marginTop: S[5] }} />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  const sum = bulkSummary(h.me, rows, forUid, note.trim());
  const live = rows.filter((r) => !r.saved);
  const tag = (r: BulkRow) => (r.forUid || forUid ? who(c, r.forUid || forUid) : 'Choose who') + ' · ' + bulkWhenLabel(r.when || when, c.today);
  const setRow = (id: string, patch: Partial<BulkRow>) => setRows((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Check the list" sub={sum.sub} onClose={() => router.back()} />
        <Label t="For" />
        <Who people={people} me={h.me} value={forUid} onPick={setFor} label="For all" />
        <WhenChips value={when} onPick={setWhen} today={c.today} label="When" />
        <View style={{ marginTop: S[5] }}>
          {live.map((r) => (
            <View key={r.id} style={s.row}>
              <View style={s.line}>
                <View style={{ flex: 1 }}>
                  <TextInput style={s.rowInput} value={r.text} onChangeText={(t) => setRow(r.id, { text: t })} maxLength={280} accessibilityLabel="Task" />
                  <Pressable onPress={() => setOpened(opened === r.id ? null : r.id)} accessibilityRole="button" accessibilityState={{ expanded: opened === r.id }} style={s.tagBtn}>
                    <Text style={[s.tag, (r.forUid || r.when) && { color: C.gold }]}>{tag(r)}</Text>
                  </Pressable>
                </View>
                <Pressable hitSlop={8} onPress={() => { setRows((l) => l.filter((x) => x.id !== r.id)); if (opened === r.id) setOpened(null); }}
                  accessibilityRole="button" accessibilityLabel={'Remove ' + r.text} style={s.x}>
                  <Text style={{ color: C.text3, fontSize: 18 }}>✕</Text>
                </Pressable>
              </View>
              {opened === r.id ? (
                <View style={{ paddingBottom: S[3] }}>
                  <Who people={people} me={h.me} value={r.forUid || forUid} onPick={(u) => setRow(r.id, { forUid: u === forUid ? null : u })} label="For this one" />
                  <WhenChips value={r.when || when} onPick={(w) => setRow(r.id, { when: w })} today={c.today} label="When for this one" bare />
                  <Pressable onPress={() => { setRow(r.id, { forUid: null, when: null }); setOpened(null); }} accessibilityRole="button" style={s.linkBtn}>
                    <Text style={s.link}>Same as the rest</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ))}
        </View>
        <Pressable
          onPress={() => {
            if (rows.length >= BULK_MAX) { setErr('Up to ' + BULK_MAX + ' at a time.'); return; }
            setRows((l) => [...l, { id: hl.newReqId(), text: '', forUid: null, when: null, saved: false }]);
          }}
          accessibilityRole="button" style={s.linkBtn}
        >
          <Text style={s.link}>+ Add another</Text>
        </Pressable>
        {err ? <Text style={s.err} accessibilityRole="alert">{err}</Text> : null}
        <Button title={busy || (failedN ? 'Try the ' + sum.n + ' again' : sum.save)} onPress={create} disabled={!!busy || !sum.n} style={{ marginTop: S[5] }} />
        <Button title="Back to the list" kind="quiet" onPress={back} style={{ marginTop: S[2] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Who({ people, me, value, onPick, label }: { people: HomeMember[]; me: string; value: string | null; onPick: (u: string) => void; label: string }) {
  return (
    <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {people.map((m) => (
        <Pressable key={m.uid} onPress={() => onPick(m.uid)} accessibilityRole="radio" accessibilityState={{ selected: value === m.uid }} style={[s.chip, value === m.uid && s.chipOn]}>
          <Text style={[s.chipT, value === m.uid && { color: C.ink }]}>{m.uid === me ? 'Me' : m.displayName || 'Someone'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function WhenChips({ value, onPick, today, label, bare }: { value: BulkWhen; onPick: (w: BulkWhen) => void; today: string; label: string; bare?: boolean }) {
  const k = whenKind(value, today), tmw = addDays(today, 1);
  const opts: [string, string][] = [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['date', 'Choose date'], ['none', 'No date']];
  const pick = (o: string) => {
    if (o === 'tomorrow') onPick({ kind: 'date', date: tmw });
    else if (o === 'date') onPick({ kind: 'date', date: value.kind === 'date' ? value.date : addDays(today, 2), chosen: true });
    else onPick({ kind: o as 'today' | 'none' });
  };
  return (
    <View>
      {bare ? <View style={{ height: S[3] }} /> : <Label t="When" />}
      <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {opts.map(([v, l]) => (
          <Pressable key={v} onPress={() => pick(v)} accessibilityRole="radio" accessibilityState={{ selected: k === v }} style={[s.chip, k === v && s.chipOn]}>
            <Text style={[s.chipT, k === v && { color: C.ink }]}>{l}</Text>
          </Pressable>
        ))}
      </View>
      {k === 'date' && value.kind === 'date' ? (
        <View style={s.dayRow}>
          <Text style={T.body}>Date</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
            <Text style={T.sub}>{shortDay(value.date)}</Text>
            <DayPicker label="Date" value={value.date} onChange={(d) => onPick({ kind: 'date', date: d < today ? today : d, chosen: true })} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  big: { minHeight: 160, paddingTop: 12, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  chip: { minHeight: 40, paddingHorizontal: S[4], borderRadius: R.lg, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold },
  chipT: { color: C.text, fontSize: 15, fontWeight: '600' },
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, marginTop: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  row: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  line: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 60 },
  rowInput: { color: C.text, fontSize: 16, minHeight: 36, paddingVertical: 6 },
  tagBtn: { minHeight: 28, justifyContent: 'center', alignSelf: 'flex-start' },
  tag: { color: C.text2, fontSize: 13, fontWeight: '600' },
  x: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  linkBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: C.gold, fontSize: 15, fontWeight: '600' },
  err: { ...T.sub, color: C.danger, marginTop: S[3] } as object,
});
