// Quick capture (index.html openCommsCapture): several people at once, one per line —
// "James — reply about accounts", or just "James". Every line becomes Needs me. Before
// anything is saved, each line shows whether it's someone new or someone already here
// (matched on the same name only, never a similar one) and that can be changed. Saving
// never makes an Action. The draft stays on this phone until it's saved.
import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useList } from '../data/live';
import { getPref, setPref } from '../data/prefs';
import * as fb from '../data/firebase';
import { Button, SheetHead } from '../ui/parts';
import { choose } from '../ui/choose';
import { Chips, s as cs } from '../ui/Comms';
import { C, R, S, T } from '../ui/theme';
import {
  CQ_MAX, CQ_SOURCES, Conv, CqRow, CqState, MatterRec, convIsActive, convTitle, cqAutoTarget, cqNorm, cqParse, cqPlan,
} from '../core/commsCentre';

const DRAFT = 'commsCaptureDraft', SOURCE = 'commsCaptureSource';

export default function Capture() {
  const p = useLocalSearchParams<{ category?: string }>();
  const { say } = useStore();
  const convs = useList<Conv>('ledger_conversations') as Conv[];
  const matters = useList<MatterRec>('ledger_matters') as MatterRec[];
  const [text, setText] = useState(() => getPref<string>(DRAFT) || '');
  const [source, setSource] = useState(() => getPref<string>(SOURCE) || 'whatsapp');
  const [cat, setCat] = useState(String(p.category || getPref<string>('commsLastCategory') || 'personal'));
  const [step, setStep] = useState<'write' | 'check'>('write');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // the checked list: rows, with where each goes; kept so a retry writes the same records
  const st = useRef<CqState | null>(null);
  const [, bump] = useState(0);
  const lines = useMemo(() => cqParse(text), [text]);

  const matterTitle = (id: string | null | undefined) => (id ? (matters.find((m) => m.id === id) || { title: '' }).title || 'Matter' : '');
  const convLabel = (v: Conv) => convTitle(v) + (v.matterId ? ' · ' + matterTitle(v.matterId) : '') + (v.attentionState === 'closed' ? ' · closed' : '');

  function check() {
    if (!lines.length) return;
    const rows: CqRow[] = lines.slice(0, CQ_MAX).map((x, i) => ({
      id: 'r' + i, convId: fb.newRecordId('ledger_conversations'), name: x.name, note: x.note, source: null, category: null,
      followUp: null, matterId: null, target: 'new', userTarget: false,
    }));
    const s0: CqState = { source, category: cat, rows };
    rows.forEach((r) => cqAutoTarget(s0, r, convs, matters));
    st.current = s0;
    setErr('');
    setStep('check');
  }
  function targetLabel(r: CqRow): string {
    if (r.target === 'new') return 'New conversation';
    if (r.target.indexOf('row:') === 0) {
      const e = st.current!.rows.find((x) => x.id === r.target.slice(4));
      return 'With ' + (e ? e.name : 'the line above') + ' (new, above)';
    }
    const v = convs.find((x) => x.id === r.target.slice(5));
    return v ? 'Into ' + convLabel(v) : 'New conversation';
  }
  async function retarget(r: CqRow) {
    const S0 = st.current!;
    const cands = r.cands || { exact: [], near: [] };
    const earlier = S0.rows.filter((x, j) => j < S0.rows.indexOf(r) && x.target === 'new' && cqNorm(x.name) === cqNorm(r.name));
    const opts: { label: string; target: string }[] = [{ label: 'New conversation', target: 'new' }];
    earlier.forEach((x) => opts.push({ label: 'With ' + x.name + ' (new, above)', target: 'row:' + x.id }));
    [...cands.exact, ...cands.near].forEach((v) => opts.push({ label: 'Into ' + convLabel(v), target: 'conv:' + v.id }));
    // anyone else, by name, for a match the names don't make
    const rest = convs.filter((v) => !opts.some((o) => o.target === 'conv:' + v.id) && convIsActive(v, matters)).sort((a, b) => convTitle(a).localeCompare(convTitle(b))).slice(0, 25);
    rest.forEach((v) => opts.push({ label: 'Into ' + convLabel(v), target: 'conv:' + v.id }));
    const i = await choose(r.name, opts.map((o) => o.label), opts.findIndex((o) => o.target === r.target));
    if (i < 0) return;
    r.target = opts[i].target; r.userTarget = true;
    // a later line about the same new person follows this one
    S0.rows.forEach((x) => { if (!x.userTarget) cqAutoTarget(S0, x, convs, matters); });
    bump((n) => n + 1);
  }
  async function save() {
    const S0 = st.current;
    if (!S0) return;
    setBusy(true); setErr('');
    try {
      const plan = cqPlan(S0, convs, new Date().toISOString());
      await Promise.all(plan.records.map((rec) => fb.setRecord('ledger_conversations', rec.id, rec as never)));
      setPref(DRAFT, ''); setPref(SOURCE, S0.source); setPref('commsLastCategory', S0.category);
      router.back();
      const bits = [plan.added ? plan.added + ' new' : '', plan.updated ? plan.updated + ' updated' : ''].filter(Boolean).join(', ');
      say('In Comms · Needs me' + (bits ? ' · ' + bits : ''));
    } catch { setErr('Couldn’t save. Check your connection and try again.'); }
    finally { setBusy(false); }
  }

  if (step === 'check' && st.current) {
    const rows = st.current.rows;
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead title="Check before saving" sub="Tap a line to change where it goes." onClose={() => router.back()} />
        {rows.map((r) => (
          <Pressable key={r.id} onPress={() => retarget(r)} accessibilityRole="button" accessibilityLabel={r.name + ', ' + targetLabel(r) + '. Change'} style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
            <View style={{ flex: 1 }}>
              <Text style={T.body} numberOfLines={1}>{r.name}</Text>
              {r.note ? <Text style={T.sub} numberOfLines={2}>{r.note}</Text> : null}
              <Text style={[T.meta, { marginTop: 2, color: r.target === 'new' ? C.gold : C.text2 }]} numberOfLines={1}>
                {targetLabel(r) + (r.target === 'new' && r.cands && r.cands.near.length ? ' · similar names here' : '')}
              </Text>
            </View>
            <Text style={cs.chev}>›</Text>
          </Pressable>
        ))}
        {lines.length > CQ_MAX ? <Text style={[T.meta, { marginTop: S[3] }]}>Only the first {CQ_MAX} lines are taken at once.</Text> : null}
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]}>{err}</Text> : null}
        <Button title={busy ? 'Saving…' : 'Save ' + rows.length + (rows.length === 1 ? ' line' : ' lines')} onPress={save} disabled={busy} style={{ marginTop: S[6] }} />
        <Button title="Back to the list" kind="quiet" onPress={() => setStep('write')} style={{ marginTop: S[3] }} />
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Quick capture" sub="One person per line: “James — reply about accounts”, or just “James”." onClose={() => router.back()} />
        <TextInput
          style={s.box} value={text} onChangeText={(t) => { setText(t); setPref(DRAFT, t); }} multiline autoFocus maxLength={8000}
          placeholder={'James — reply about accounts\nPriya — venue shortlist\nNursery office'} placeholderTextColor={C.text3} accessibilityLabel="People, one per line"
        />
        <Text style={[cs.label, { marginTop: S[5] }]}>From</Text>
        <Chips options={CQ_SOURCES} value={source} onChange={setSource} />
        <Text style={[cs.label, { marginTop: S[5] }]}>Category</Text>
        <Chips options={[{ value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }]} value={cat} onChange={setCat} />
        <Button title={lines.length ? 'Check ' + Math.min(lines.length, CQ_MAX) + (lines.length === 1 ? ' line' : ' lines') : 'Check'} onPress={check} disabled={!lines.length} style={{ marginTop: S[6] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  box: { minHeight: 160, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, lineHeight: 22, padding: S[4], textAlignVertical: 'top', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], paddingVertical: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
