// A checklist item to another day (index.html hlRow's "Another day"): the day chosen, then it
// moves into that day's list between the same two people, or a new one like this one.
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hl from '../data/homeLists';
import { Button, SheetHead } from '../ui/parts';
import { DayPicker } from '../ui/Pickers';
import { moveItemsTo } from '../ui/HomeLists';
import { C, R, S, T } from '../ui/theme';
import type { HomeItem } from '../core/home';
import { dayWord, shortDay } from '../core/home';
import { addDays } from '../core/dates';

export default function HomeDaySheet() {
  const p = useLocalSearchParams<{ rid: string; iid?: string; text?: string }>();
  const { say } = useStore();
  const h = useHome(), c = h.ctx;
  const rid = String(p.rid);
  const r = h.find(rid);
  const tmw = addDays(c.today, 1);
  const [date, setDate] = useState(tmw);
  const [items, setItems] = useState<HomeItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => hl.watchItemsOnce(rid, setItems), [rid]);
  const its = (items || []).filter((x) => !x.done && (!p.iid || x.id === p.iid)).map((x) => (p.iid && p.text ? { ...x, text: String(p.text) } : x));
  const what = its.length === 1 ? '“' + its[0].text + '”' : its.length + (r && r.kind === 'daily' ? ' tasks' : ' items');
  async function go() {
    if (!r || !its.length) return;
    setBusy(true);
    await moveItemsTo(h, r, its, date, say);
    router.back();
  }
  const quick = [tmw, addDays(c.today, 2), addDays(c.today, 7)];
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Another day" sub={items === null ? '' : its.length ? 'Move ' + what : 'Nothing left to move.'} onClose={() => router.back()} closeLabel="Cancel" />
      <View style={s.chips}>
        {quick.map((d, i) => (
          <Pressable key={d} onPress={() => setDate(d)} accessibilityRole="radio" accessibilityState={{ selected: date === d }} style={[s.chip, date === d && s.chipOn]}>
            <Text style={[s.chipT, date === d && { color: C.ink }]}>{i === 0 ? 'Tomorrow' : i === 1 ? shortDay(d) : 'In a week'}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.dayRow}>
        <Text style={T.body}>Day</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
          <Text style={T.sub}>{shortDay(date)}</Text>
          <DayPicker label="Day" value={date} onChange={(d) => setDate(d < tmw ? tmw : d)} />
        </View>
      </View>
      <Button title={'Move to ' + dayWord(date, c.today)} onPress={go} disabled={busy || !r || !its.length} style={{ marginTop: S[5] }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[2] },
  chip: { minHeight: 40, paddingHorizontal: S[4], borderRadius: R.lg, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold },
  chipT: { color: C.text, fontSize: 15, fontWeight: '600' },
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, marginTop: S[4], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
