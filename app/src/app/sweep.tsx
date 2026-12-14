// The Comms sweep (index.html openSweepSheet): go through each channel and note who needs a
// reply. Choosing a channel counts it as gone through; return adds the name and stays on the
// channel; "Done sweeping" is Morning Prime's evidence. His channels are his own list.
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import * as fb from '../data/firebase';
import { Button, Check, SheetHead } from '../ui/parts';
import { SweepList } from '../ui/SweepList';
import { C, R, S, T } from '../ui/theme';
import { addEntries, checkChannel, lines, sweepChannels, sweepCounts, sweepOf, sweepParse } from '../core/sweep';

export default function Sweep() {
  const { plans, presets, today, sweepEdit, sweepDone } = useStore();
  const [channel, setChannel] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const [chanText, setChanText] = useState('');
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
    // choosing a channel means you're going through it: it counts as checked
    if (next && !checked.includes(ch)) sweepEdit(today, checkChannel(ch, true));
    input.current?.focus();
  }
  function done() {
    if (text.trim()) add();
    router.back();
    sweepDone(today);
  }
  function saveChannels() {
    const list = lines(chanText).map((l) => l.slice(0, 40)).filter((l, i, a) => a.indexOf(l) === i).slice(0, 20);
    if (list.length) fb.setPresetField('sweepChannels', list);
    setEditing(false);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Comms sweep" sub="Go through each channel. Note who needs a reply." onClose={() => router.back()} />

        {editing ? (
          <>
            <Text style={s.label}>Your channels, one per line</Text>
            <TextInput
              style={[s.input, { minHeight: 180 }]} value={chanText} onChangeText={setChanText} multiline autoFocus
              accessibilityLabel="Your channels, one per line" placeholderTextColor={C.text3}
            />
            <Button title="Save channels" onPress={saveChannels} style={{ marginTop: S[4] }} />
            <Button title="Cancel" kind="link" onPress={() => setEditing(false)} />
          </>
        ) : (
          <>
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

            {c.list.length ? (
              <View style={s.secHead}>
                <Text style={T.h2}>To reply</Text>
                <Text style={T.meta}>{c.open.length ? String(c.open.length) : 'all done'}</Text>
              </View>
            ) : null}
            <SweepList dateStr={today} />

            <Button title={swept ? 'Done' : 'Done sweeping'} onPress={done} style={{ marginTop: S[7] }} />
            <Button title="Edit channels" kind="quiet" onPress={() => { setChanText(chans.join('\n')); setEditing(true); }} style={{ marginTop: S[3] }} />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginBottom: S[2] } as object,
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, padding: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, textAlignVertical: 'top' },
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
  secHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: S[6] },
});
