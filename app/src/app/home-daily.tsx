// Someone's daily tasks at Home (index.html openDailySheet): one list a day, stepped through by
// day. The day's list is made with the first thing added to it, in the same write.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import { SheetHead } from '../ui/parts';
import { Checklist } from '../ui/Home';
import { C, R, S, T } from '../ui/theme';
import { dailyCanAdd, dailyDayLabel, dailyDoc, dailyId, dailyWhose } from '../core/home';
import { addDays } from '../core/dates';

export default function HomeDailySheet() {
  const p = useLocalSearchParams<{ uid: string; date?: string }>();
  const h = useHome(), c = h.ctx;
  const uid = String(p.uid);
  const [date, setDate] = useState(p.date ? String(p.date) : c.today);
  const rid = dailyId(uid, date);
  const r = h.dailyLists.find((x) => x.id === rid) || null;
  const can = dailyCanAdd(c, uid);
  function add(lines: string[], top: number) {
    hd.dailyAdd(rid, r ? null : dailyDoc(h.homeId, h.me, uid, date, new Date().toISOString()), h.me, lines, top);
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={dailyWhose(c, uid)} sub="Daily tasks" onClose={() => router.back()} />
        <View style={s.step}>
          <Pressable onPress={() => setDate(addDays(date, -1))} accessibilityRole="button" accessibilityLabel="The day before" style={s.arrow}><Text style={s.arrowT}>‹</Text></Pressable>
          <Text style={[T.body, { fontWeight: '600', flex: 1, textAlign: 'center' }]} accessibilityRole="header">{dailyDayLabel(date, c.today)}</Text>
          <Pressable onPress={() => setDate(addDays(date, 1))} accessibilityRole="button" accessibilityLabel="The day after" style={s.arrow}><Text style={s.arrowT}>›</Text></Pressable>
        </View>
        {date !== c.today ? (
          <Pressable onPress={() => setDate(c.today)} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center', alignSelf: 'center' }}>
            <Text style={{ color: C.gold, fontWeight: '600' }}>Back to today</Text>
          </Pressable>
        ) : null}
        {r || can ? (
          <Checklist key={rid} rid={rid} r={r} title="Tasks" addPlaceholder="Add a task — or paste a list" onAdd={add}
            empty={date === c.today ? 'Nothing for today yet.' : 'Nothing for ' + dailyDayLabel(date, c.today).toLowerCase() + ' yet.'} />
        ) : <Text style={[T.sub, { marginTop: S[5] }]}>Nothing for this day.</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  step: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface2, borderRadius: R.md, minHeight: 48 },
  arrow: { width: 52, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  arrowT: { color: C.gold, fontSize: 24 },
});
