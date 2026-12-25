// Quick capture (index.html openCommsCapture, openCommsCapturePreview, cqRowEditor): several
// people at once, one per line — "James — reply about accounts", or just "James". Every line
// becomes Needs me. Before anything is saved, each line shows whether it's someone new or
// someone already here (matched on the same name only, never a similar one), and each line can
// have its own source, category, follow-up and Matter. Saving never makes an Action. The draft
// stays on this phone until it's saved.
import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useList } from '../data/live';
import { getPref, setPref } from '../data/prefs';
import * as fb from '../data/firebase';
import { Button, SheetHead } from '../ui/parts';
import { choose } from '../ui/choose';
import { DayPicker } from '../ui/Pickers';
import { Chips, s as cs } from '../ui/Comms';
import { C, R, S, T } from '../ui/theme';
import { addDays } from '../core/dates';
import { matterLogPatch } from '../core/comms';
import {
  CQ_MAX, CQ_SOURCES, Conv, CqRow, CqState, MatterRec, convTitle, cqAutoTarget, cqCandidates, cqNorm, cqParse, cqPlan, cqRowCat, cqSourceLabel, friendlyDay,
} from '../core/commsCentre';

const DRAFT = 'commsCaptureDraft', SOURCE = 'commsCaptureSource';
const CATS = [{ value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }];
const CAT_LABEL: Record<string, string> = { personal: 'Personal', business: 'Business' };
let seq = 0;
const rowId = () => 'r' + Date.now().toString(36) + (seq++);

export default function Capture() {
  const p = useLocalSearchParams<{ category?: string }>();
  const { say, today } = useStore();
  const convs = useList<Conv>('ledger_conversations') as Conv[];
  const matters = useList<MatterRec>('ledger_matters') as MatterRec[];
  const [text, setText] = useState(() => getPref<string>(DRAFT) || '');
  const [source, setSourceS] = useState(() => getPref<string>(SOURCE) || 'whatsapp');
  const [cat, setCatS] = useState(() => {
    const c = String(p.category || getPref<string>('commsLastCategory') || 'personal');
    return CAT_LABEL[c] ? c : 'personal';
  });
  const [step, setStep] = useState<'write' | 'check'>('write');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  // the checked list: rows, with where each goes; kept so a retry writes the same records
  const st = useRef<CqState | null>(null);
  const [, bump] = useState(0);
  const repaint = () => bump((n) => n + 1);
  const lines = useMemo(() => cqParse(text), [text]);

  const setSource = (v: string) => { setSourceS(v); setPref(SOURCE, v); if (st.current) { st.current.source = v; repaint(); } };
  const setCat = (v: string) => { setCatS(v); setPref('commsLastCategory', v); if (st.current) { st.current.category = v; repaint(); } };
  const matterOf = (id: string | null | undefined) => (id ? matters.find((m) => m.id === id) || null : null);
  const convLabel = (v: Conv) => { const m = matterOf(v.matterId); return convTitle(v) + (m ? ' · ' + (m.title || 'Matter') : '') + (v.attentionState === 'closed' ? ' · closed' : ''); };
  const convById = (id: string) => convs.find((v) => v.id === id) || null;
  const autoAll = () => { const S0 = st.current!; S0.rows.forEach((x) => cqAutoTarget(S0, x, convs, matters)); };

  function preview() {
    if (!lines.length) return;
    if (lines.length > CQ_MAX) { setErr('That’s ' + lines.length + ' lines — up to ' + CQ_MAX + ' at a time.'); return; }
    const rows: CqRow[] = lines.map((x) => ({
      id: rowId(), convId: fb.newRecordId('ledger_conversations'), name: x.name.slice(0, 120), note: x.note.slice(0, 500), source: null, category: null,
      followUp: null, matterId: null, target: 'new', userTarget: false,
    }));
    st.current = { source, category: cat, rows };
    autoAll();
    setErr(''); setOpened(null);
    setStep('check');
  }
  function back() {
    if (busy || !st.current) return;
    const t = st.current.rows.filter((r) => r.name.trim()).map((r) => r.name.trim() + (r.note.trim() ? ' — ' + r.note.trim() : '')).join('\n');
    setText(t); setPref(DRAFT, t);
    st.current = null; setErr('');
    setStep('write');
  }

  function targetText(r: CqRow): string {
    const S0 = st.current!;
    if (r.target === 'new') return 'New' + (r.cands && r.cands.near.length ? ' — or ' + convTitle(r.cands.near[0]) + '?' : '');
    if (r.target.indexOf('row:') === 0) { const e = S0.rows.find((x) => x.id === r.target.slice(4)); return 'With line ' + (e ? S0.rows.indexOf(e) + 1 : '?') + (e ? ' (' + e.name + ')' : ''); }
    const v = convById(r.target.slice(5));
    return v ? 'Updates ' + convLabel(v) : 'New';
  }
  function metaText(r: CqRow): string {
    const S0 = st.current!, c = cqRowCat(S0, r, convs);
    return cqSourceLabel(r.source || S0.source) + ' · ' + (c ? CAT_LABEL[c] || c : 'No category') + ' · ' + targetText(r) + (r.followUp ? ' · follow up ' + friendlyDay(r.followUp, today) : '');
  }
  function counts() {
    const S0 = st.current!;
    let add = 0; const upd: Record<string, true> = {};
    S0.rows.forEach((r) => { if (!r.name.trim()) return; if (r.target === 'new') add++; else if (r.target.indexOf('conv:') === 0) upd[r.target] = true; });
    return { add, upd: Object.keys(upd).length, n: S0.rows.filter((r) => r.name.trim()).length };
  }
  function remove(r: CqRow) {
    const S0 = st.current!;
    S0.rows = S0.rows.filter((y) => y !== r);
    S0.rows.forEach((y) => { if (y.target === 'row:' + r.id) { y.target = 'new'; y.userTarget = false; cqAutoTarget(S0, y, convs, matters); } });
    if (opened === r.id) setOpened(null);
    repaint();
  }
  function addRow() {
    const S0 = st.current!;
    if (S0.rows.length >= CQ_MAX) { setErr('Up to ' + CQ_MAX + ' at a time.'); return; }
    const r: CqRow = { id: rowId(), convId: fb.newRecordId('ledger_conversations'), name: '', note: '', source: null, category: null, followUp: null, matterId: null, target: 'new', userTarget: false };
    S0.rows.push(r);
    repaint();
  }
  async function pickFollowUp(r: CqRow) {
    const ch = [{ label: 'Tomorrow', date: addDays(today, 1) }, { label: 'In 3 days', date: addDays(today, 3) }, { label: 'Next week', date: addDays(today, 7) }];
    const opts = [...ch.map((x) => x.label), 'Another day…', 'No follow-up'];
    const i = await choose('Follow up', opts);
    if (i < 0) return;
    r.followUp = i < ch.length ? ch[i].date : i === ch.length ? (r.followUp || addDays(today, 1)) : null;
    repaint();
  }
  async function pickMatter(r: CqRow) {
    const open = matters.filter((m) => m.status !== 'closed');
    const opts = ['No matter', ...open.map((m) => m.title || 'Untitled matter')];
    const i = await choose('Matter', opts, r.matterId ? open.findIndex((m) => m.id === r.matterId) + 1 : 0);
    if (i < 0) return;
    r.matterId = i === 0 ? null : open[i - 1].id;
    repaint();
  }

  async function save() {
    const S0 = st.current;
    if (!S0 || busy) return;
    S0.rows = S0.rows.filter((r) => r.name.trim());
    if (!S0.rows.length) return;
    setBusy(true); setErr('');
    try {
      const nowIso = new Date().toISOString();
      const isNew = new Set(S0.rows.filter((r) => r.target === 'new').map((r) => r.convId));
      const plan = cqPlan(S0, convs, nowIso);
      await Promise.all(plan.records.map((rec) => fb.setRecord('ledger_conversations', rec.id, rec as never)));
      // a new conversation that is part of a Matter shows in the Matter's movement
      plan.records.forEach((rec) => {
        if (!isNew.has(rec.id) || !rec.matterId) return;
        const m = matterOf(rec.matterId);
        if (m) fb.patchRecord('ledger_matters', m.id, matterLogPatch(m as never, 'note', 'Conversation added: ' + rec.title, nowIso));
      });
      setPref(DRAFT, ''); setPref('commsFilter', 'needs');
      router.back();
      say([plan.added ? plan.added + (plan.added === 1 ? ' person added' : ' people added') : '', plan.updated ? plan.updated + (plan.updated === 1 ? ' conversation updated' : ' conversations updated') : ''].filter(Boolean).join(' · ') || 'Saved');
    } catch { setErr('Couldn’t save. Check your connection and try again.'); }
    finally { setBusy(false); }
  }

  if (step === 'check' && st.current) {
    const S0 = st.current, c = counts();
    return (
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
          <SheetHead title="Check the list" sub={[c.add ? c.add + ' new' : '', c.upd ? c.upd + ' to update' : ''].filter(Boolean).join(' · ') || 'Nothing yet'} onClose={() => router.back()} />
          <Text style={cs.label}>From</Text>
          <Chips options={CQ_SOURCES} value={S0.source} onChange={setSource} />
          <Text style={[cs.label, { marginTop: S[4] }]}>Category</Text>
          <Chips options={CATS} value={S0.category} onChange={setCat} />

          <View style={{ marginTop: S[5] }}>
            {S0.rows.map((r, i) => {
              const open = opened === r.id;
              const target = r.target.indexOf('conv:') === 0 ? convById(r.target.slice(5)) : null;
              const keeps = target && target.matterId ? matterOf(target.matterId) : null;
              const cands = r.cands || cqCandidates(r.name, convs, matters);
              const tOpts = [{ value: 'new', label: 'New conversation' }];
              [...cands.exact, ...cands.near].forEach((v) => tOpts.push({ value: 'conv:' + v.id, label: 'Update ' + convLabel(v) }));
              S0.rows.forEach((x, j) => { if (j < i && x.target === 'new' && cqNorm(x.name) === cqNorm(r.name)) tOpts.push({ value: 'row:' + x.id, label: 'With line ' + (j + 1) }); });
              const rowCat = cqRowCat(S0, r, convs);
              return (
                <View key={r.id} style={[s.row, open && s.rowOpen]}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: S[2] }}>
                    <View style={{ flex: 1 }}>
                      <TextInput
                        style={[T.body, s.name]} value={r.name} maxLength={120} placeholder="Name" placeholderTextColor={C.text3}
                        accessibilityLabel={'Name, line ' + (i + 1)}
                        onChangeText={(t) => { r.name = t; repaint(); }}
                        onEndEditing={() => { autoAll(); repaint(); }}
                      />
                      <TextInput
                        style={[T.sub, s.note]} value={r.note} maxLength={500} placeholder="What’s needed (optional)" placeholderTextColor={C.text3}
                        accessibilityLabel={'What’s needed, line ' + (i + 1)} onChangeText={(t) => { r.note = t; repaint(); }}
                      />
                      <Pressable onPress={() => setOpened(open ? null : r.id)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={4}>
                        <Text style={[T.meta, { color: r.target !== 'new' ? C.text2 : C.gold, paddingVertical: 6 }]}>{metaText(r)}</Text>
                      </Pressable>
                    </View>
                    <Pressable onPress={() => remove(r)} accessibilityRole="button" accessibilityLabel={'Remove ' + (r.name || 'this line')} hitSlop={8} style={s.x}>
                      <Text style={{ color: C.text3, fontSize: 20 }}>×</Text>
                    </Pressable>
                  </View>
                  {open ? (
                    <View style={s.own}>
                      <Chips options={tOpts} value={r.target} onChange={(v) => { r.target = v; r.userTarget = true; repaint(); }} />
                      <View style={{ height: S[3] }} />
                      <Chips options={CQ_SOURCES} value={r.source || S0.source} onChange={(v) => { r.source = v === S0.source ? null : v; repaint(); }} />
                      <View style={{ height: S[3] }} />
                      <Chips options={CATS} value={rowCat || ''} onChange={(v) => { r.category = v; repaint(); }} />
                      <Pressable onPress={() => pickFollowUp(r)} accessibilityRole="button" accessibilityLabel={'Follow up: ' + (r.followUp ? friendlyDay(r.followUp, today) : 'none')} style={s.line}>
                        <Text style={T.body}>Follow up</Text>
                        <Text style={T.sub}>{(r.followUp ? friendlyDay(r.followUp, today) : 'None') + '  ›'}</Text>
                      </Pressable>
                      {r.followUp ? (
                        <View style={{ alignItems: 'flex-end', marginTop: S[2] }}>
                          <DayPicker value={r.followUp} label="Follow up" onChange={(d) => { r.followUp = d; repaint(); }} />
                        </View>
                      ) : null}
                      {keeps ? (
                        <Text style={[T.meta, { marginTop: S[3] }]}>{'Stays part of ' + (keeps.title || 'its matter')}</Text>
                      ) : r.target.indexOf('row:') !== 0 ? (
                        <Pressable onPress={() => pickMatter(r)} accessibilityRole="button" accessibilityLabel={'Matter: ' + ((matterOf(r.matterId) || { title: '' }).title || 'No matter')} style={s.line}>
                          <Text style={T.body}>Matter</Text>
                          <Text style={[T.sub, { flexShrink: 1 }]} numberOfLines={1}>{((matterOf(r.matterId) || { title: '' }).title || (r.matterId ? 'Untitled matter' : 'No matter')) + '  ›'}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
          <Button title="＋ Add another" kind="link" onPress={addRow} style={{ alignSelf: 'flex-start' }} />
          {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityRole="alert">{err}</Text> : null}
          <Button
            title={busy ? 'Saving…' : c.n ? 'Save ' + c.n + (c.n === 1 ? ' person' : ' people') : 'Nothing to save'}
            onPress={save} disabled={busy || !c.n} style={{ marginTop: S[5] }}
          />
          <Button title="Back to the list" kind="quiet" onPress={back} style={{ marginTop: S[3] }} />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  const n = lines.length;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Quick capture" sub="Who needs a reply? One per line — a name, then what’s needed." onClose={() => router.back()} />
        <Text style={cs.label}>People</Text>
        <TextInput
          style={s.box} value={text} onChangeText={(t) => { setText(t); setPref(DRAFT, t); setErr(''); }} multiline autoFocus maxLength={6000}
          placeholder={'James — reply about accounts\nAbi — confirm weekend plans\nMichael — send proposal\nDaniel'} placeholderTextColor={C.text3} accessibilityLabel="People, one per line"
        />
        <Text style={[cs.label, { marginTop: S[5] }]}>From</Text>
        <Chips options={CQ_SOURCES} value={source} onChange={setSource} />
        <Text style={[cs.label, { marginTop: S[5] }]}>Category</Text>
        <Chips options={CATS} value={cat} onChange={setCat} />
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityRole="alert">{err}</Text> : null}
        <Button title={n ? 'Preview ' + n + (n === 1 ? ' person' : ' people') : 'Preview'} onPress={preview} disabled={!n} style={{ marginTop: S[6] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  box: { minHeight: 160, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, lineHeight: 22, padding: S[4], textAlignVertical: 'top', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  row: { paddingVertical: S[2], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rowOpen: { backgroundColor: C.surface2, borderRadius: R.md, paddingHorizontal: S[3], marginVertical: S[1], borderBottomWidth: 0 },
  name: { paddingVertical: 6, fontWeight: '600' },
  note: { paddingVertical: 4 },
  x: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  own: { paddingTop: S[2], paddingBottom: S[3] },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S[3], minHeight: 48, marginTop: S[2], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line2 },
});
