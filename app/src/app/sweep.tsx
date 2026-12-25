// The Comms sweep (index.html openSweepSheet): go through each channel and note who needs a
// reply. Choosing a channel only selects it; "Done with <channel>" is the one thing that ticks it
// (Shaun, 2026-12-21: a tap by accident ticked it); return adds the name and stays on the channel; "Done sweeping" is Morning Prime's evidence. His channels are his own list. With
// Microsoft 365 connected, "Check Outlook & Teams" adds who's waiting there (names only).
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { msPull } from '../data/commsMs';
import { useMsConn } from '../ui/Comms';
import { Button, Check, SheetHead } from '../ui/parts';
import { SweepList } from '../ui/SweepList';
import { C, R, S, T } from '../ui/theme';
import { addEntries, checkChannel, sweepChannels, sweepCounts, sweepOf, sweepParse } from '../core/sweep';
import { addMsEntries, msAdds, msPullSay } from '../core/commsMs';

export default function Sweep() {
  const { plans, presets, today, sweepEdit, sweepDone } = useStore();
  const conn = useMsConn();
  const [pulling, setPulling] = useState(false);
  const [pullMsg, setPullMsg] = useState('');
  const [channel, setChannel] = useState<string | null>(null);
  const [text, setText] = useState('');
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const chans = sweepChannels(presets);
  const checked = sweepOf(plans, today).checked || [];
  const c = sweepCounts(plans, today);
  const per: Record<string, number> = {};
  c.open.forEach((x) => { const k = x.item.channel || ''; per[k] = (per[k] || 0) + 1; });
  const swept = !!sweepOf(plans, today).sweptAt;

  function add() {
    const entries = sweepParse(text, channel, chans);
    if (!entries.length) return;
    setText('');
    sweepEdit(today, addEntries(entries, new Date().toISOString()));
    input.current?.focus();
  }
  function pick(ch: string) {
    const next = channel === ch ? null : ch;
    setChannel(next);
    input.current?.focus();
  }
  function done() {
    if (text.trim()) add();
    router.back();
    sweepDone(today);
  }
  // the pull: who's waiting in Outlook and Teams, new names only
  async function check() {
    setPulling(true); setPullMsg('');
    const res = await msPull();
    setPulling(false);
    if (!res.ok) { setPullMsg(res.body.error || 'Couldn’t check Outlook & Teams.'); return; }
    const add = msAdds(res.body.found || [], plans, today, chans, presets);
    if (add.length) await sweepEdit(today, addMsEntries(add, new Date().toISOString()));
    setPullMsg(msPullSay(add.length, res.body.errors));
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Comms sweep" sub="Go through each channel. Note who needs a reply." onClose={() => router.back()} />

        {conn && conn.connected ? (
          <View style={{ marginBottom: S[4] }}>
            <Pressable onPress={check} disabled={pulling} accessibilityRole="button" style={({ pressed }) => [s.ms, (pressed || pulling) && { opacity: 0.6 }]}>
              <Text style={{ color: C.gold, fontWeight: '600', fontSize: 15 }}>{pulling ? 'Checking…' : 'Check Outlook & Teams'}</Text>
            </Pressable>
            {pullMsg ? <Text style={[T.meta, { marginTop: S[2] }]} accessibilityLiveRegion="polite">{pullMsg}</Text> : null}
          </View>
        ) : null}
        <View style={s.chips} accessibilityLabel="Channels">
          {chans.map((ch) => {
            const sel = channel === ch, ok = checked.includes(ch);
            return (
              <Pressable
                key={ch} onPress={() => pick(ch)} accessibilityRole="button" accessibilityState={{ selected: sel }}
                style={({ pressed }) => [s.chan, ok && s.chanOk, sel && s.chanSel, pressed && { opacity: 0.7 }]}
              >
                {ok ? <Check size={12} color={sel ? C.ink : C.gold} /> : null}
                <Text style={[s.chanText, sel && { color: C.ink }]}>{ch}</Text>
                {per[ch] ? <Text style={[s.count, sel && { color: C.ink }]}>{per[ch]}</Text> : null}
              </Pressable>
            );
          })}
        </View>
        <Text style={[T.meta, { marginTop: S[3] }]}>
          {channel ? 'Writing for ' + channel + ' — a name, then return' : 'Choose a channel, then write the names — or “Name — channel”'}
        </Text>
        <View style={s.add}>
          <TextInput
            ref={input} style={[T.body, { flex: 1, paddingVertical: 12 }]} value={text} onChangeText={setText}
            placeholder={channel ? 'Name' : 'James — Email'} placeholderTextColor={C.text3} accessibilityLabel="Who needs a reply"
            returnKeyType="next" blurOnSubmit={false} onSubmitEditing={add} maxLength={4000}
          />
          <Pressable onPress={add} disabled={!text.trim()} hitSlop={8} accessibilityRole="button" style={{ opacity: text.trim() ? 1 : 0.4, paddingLeft: S[3] }}>
            <Text style={{ color: C.gold, fontWeight: '700', fontSize: 16 }}>Add</Text>
          </Pressable>
        </View>

        {channel ? (
          checked.includes(channel) ? (
            <View style={s.doneRow}>
              <Check size={13} color={C.gold} />
              <Text style={[T.body, { color: C.text2, flex: 1 }]}>{'Done with ' + channel}</Text>
              <Pressable
                onPress={() => { sweepEdit(today, checkChannel(channel, false)); }} hitSlop={10}
                accessibilityRole="button" accessibilityLabel={'Undo done with ' + channel}
              >
                <Text style={{ color: C.gold, fontWeight: '600', fontSize: 15 }}>Undo</Text>
              </Pressable>
            </View>
          ) : (
            <Button title={'Done with ' + channel} kind="quiet" onPress={() => { sweepEdit(today, checkChannel(channel, true)); }} style={{ marginTop: S[3] }} />
          )
        ) : null}

        {c.list.length ? (
          <View style={s.secHead}>
            <Text style={T.h2}>To reply</Text>
            <Text style={T.meta}>{c.open.length ? String(c.open.length) : 'all done'}</Text>
          </View>
        ) : null}
        <SweepList dateStr={today} />

        <Button title={swept ? 'Done' : 'Done sweeping'} onPress={done} style={{ marginTop: S[7] }} />
        <Button title="Edit channels" kind="quiet" onPress={() => router.push('/comms-connect')} style={{ marginTop: S[3] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  ms: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: S[4], borderRadius: R.md, backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  chan: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 18,
    backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
  },
  chanOk: { borderColor: C.gold2 },
  chanSel: { backgroundColor: C.gold, borderColor: C.gold },
  chanText: { color: C.text, fontSize: 14, fontWeight: '500' },
  count: { color: C.gold, fontSize: 12, fontWeight: '700' },
  add: {
    flexDirection: 'row', alignItems: 'center', marginTop: S[3], backgroundColor: C.surface2, borderRadius: R.md,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, paddingHorizontal: S[4],
  },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 44, marginTop: S[3] },
  secHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: S[6] },
});
