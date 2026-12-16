// Evening Wind-down (index.html renderWindDown): Morning Prime's evening sibling, a step quieter.
// Review today (the one review screen, Catch-up for today) and Plan tomorrow (the Day Plan for
// tomorrow) come first and are done by their records; then the routine's own items, ticked here
// and kept on today's day record. Whatever isn't finished tonight, Catch-up picks up tomorrow.
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { useWindDown } from '../data/windDown';
import { SheetHead, Tick } from '../ui/parts';
import { C, S, T } from '../ui/theme';
import { addDays } from '../core/dates';
import { hourLabel, windDownHour, windDownNote, windDownValue, WdCheck } from '../core/windDown';

export default function WindDown() {
  const { today, presets, say } = useStore();
  const { st, ready, tick } = useWindDown();
  const [restOpen, setRestOpen] = useState(false);

  function openCheck(c: WdCheck) {
    if (c.id === 'wd-check-review') router.push({ pathname: '/catch-up', params: { date: today } });
    else router.push({ pathname: '/plan-day', params: { date: addDays(today, 1) } });
  }
  const onTick = (id: string, label: string, on: boolean) => {
    tick(id, on).catch(() => say('Couldn’t save that. Try again.'));
    if (on) say('Done · ' + label);
  };

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Evening Wind-down" sub={ready ? windDownValue(st) : ' '} onClose={() => router.back()} />

      {st.checks.map((c) => <CheckRow key={c.id} c={c} onOpen={() => openCheck(c)} />)}
      {st.items.map((x) => <ItemRow key={x.item.id} label={x.item.label} done={x.done} onTick={() => onTick(x.item.id, x.item.label, !x.done)} />)}

      {st.minimum ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: restOpen }} onPress={() => setRestOpen(!restOpen)} style={({ pressed }) => [s.fold, pressed && { opacity: 0.6 }]}>
            <Text style={[T.label, { flex: 1 }]}>The rest, if you feel like it</Text>
            <Text style={[s.chev, { fontSize: 18, transform: [{ rotate: restOpen ? '90deg' : '0deg' }] }]}>›</Text>
          </Pressable>
          {restOpen ? (
            <>
              {st.rest.checks.map((c) => <CheckRow key={c.id} c={c} onOpen={() => openCheck(c)} />)}
              {st.rest.items.map((x) => <ItemRow key={x.item.id} label={x.item.label} done={x.done} onTick={() => onTick(x.item.id, x.item.label, !x.done)} />)}
            </>
          ) : null}
        </>
      ) : null}

      {ready ? <Text style={[T.sub, { marginTop: S[5] }]}>{windDownNote(st)}</Text> : null}
      <Text style={[T.meta, { marginTop: S[4] }]}>
        {'Leans forward on Today from ' + hourLabel(windDownHour(presets)) + '. Change it, and the routine, in Settings.'}
      </Text>
    </ScrollView>
  );
}

function CheckRow({ c, onOpen }: { c: WdCheck; onOpen: () => void }) {
  return (
    <View style={s.row}>
      <View style={[s.mark, c.done && s.markOn]}>
        <Text style={{ color: c.done ? C.ink : C.text3, fontSize: 12 }}>{c.done ? '✓' : '•'}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={c.label + ', ' + c.value} onPress={onOpen} style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.6 }]}>
        <Text style={[T.body, c.done && { color: C.text2 }]}>{c.label}</Text>
        <Text style={T.meta}>{c.value}</Text>
      </Pressable>
      <Text style={s.chev}>›</Text>
    </View>
  );
}
function ItemRow({ label, done, onTick }: { label: string; done: boolean; onTick: () => void }) {
  return (
    <View style={s.row}>
      <Tick done={done} onPress={onTick} label={(done ? 'Undo ' : 'Complete ') + label} />
      <View style={s.rowMain}><Text style={[T.body, done && { color: C.text2 }]}>{label}</Text></View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rowMain: { flex: 1, paddingVertical: S[3] },
  mark: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.4, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  markOn: { backgroundColor: C.gold, borderColor: C.gold },
  chev: { color: C.text3, fontSize: 20 },
  fold: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginTop: S[4] },
});
