// Someone's daily tasks at Home (index.html openDailySheet): one list a day, stepped through by
// day. The day's list is made with the first thing added to it, in the same write. A day still
// to come shows the repeating tasks it will bring; a day with a list has its photos; then the
// repeating tasks (everyone sees them; an admin changes them), the morning message and Stop.
import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import * as hl from '../data/homeLists';
import { SheetHead } from '../ui/parts';
import { Checklist } from '../ui/Home';
import { HomePhotos } from '../ui/HomeLists';
import { C, R, S, T } from '../ui/theme';
import type { HomeItem } from '../core/home';
import { dailyCanAdd, dailyDayLabel, dailyDoc, dailyId, dailyWhose, nameOf, scheduleLabel, shortDay } from '../core/home';
import type { Repeat } from '../core/homeLists';
import { comingRepeats, DAILY_TIMES, dailyCfgWrite, dailyNote, dailyTimeLabel } from '../core/homeLists';
import { addDays } from '../core/dates';

const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London'; } catch { return 'Europe/London'; } };

export default function HomeDailySheet() {
  const p = useLocalSearchParams<{ uid: string; date?: string }>();
  const h = useHome(), c = h.ctx;
  const uid = String(p.uid);
  const [date, setDate] = useState(p.date ? String(p.date) : c.today);
  const [reps, setReps] = useState<Repeat[]>([]);
  const [dayItems, setDayItems] = useState<HomeItem[]>([]);
  const rid = dailyId(uid, date);
  const r = h.dailyLists.find((x) => x.id === rid) || null;
  const can = dailyCanAdd(c, uid);
  const cfg = h.daily.find((x) => x.uid === uid) || null;
  useEffect(() => hl.watchRepeats(uid, setReps), [uid]);
  const made = !!r;
  useEffect(() => { if (!made || date <= c.today) { setDayItems([]); return; } return hd.watchItems(rid, setDayItems); }, [rid, made, date, c.today]);
  function add(lines: string[], top: number) {
    hd.dailyAdd(rid, r ? null : dailyDoc(h.homeId, h.me, uid, date, new Date().toISOString()), h.me, lines, top);
  }
  const save = (patch: Record<string, unknown>) => hl.saveDailyCfg(uid, dailyCfgWrite(!!cfg, h.homeId, uid, h.me, tz(), new Date().toISOString(), patch));
  const coming = comingRepeats(reps, dayItems, date, c.today);
  const who = uid === h.me ? 'you' : nameOf(c, uid);
  function stop() {
    Alert.alert('Stop daily tasks for ' + who + '?', 'Their lists so far stay as they are.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Stop daily tasks', style: 'destructive', onPress: () => { save({ status: 'off' }); router.back(); } },
    ]);
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={dailyWhose(c, uid)} sub="Daily tasks" onClose={() => router.back()} />
        <View style={s.step}>
          <Pressable onPress={() => setDate(addDays(date, -1))} accessibilityRole="button" accessibilityLabel="The day before" style={s.arrow}><Text style={s.arrowT}>‹</Text></Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={[T.body, { fontWeight: '600' }]} accessibilityRole="header">{dailyDayLabel(date, c.today)}</Text>
            {/^(Today|Tomorrow|Yesterday)$/.test(dailyDayLabel(date, c.today)) ? <Text style={[T.meta, { fontSize: 12 }]}>{shortDay(date)}</Text> : null}
          </View>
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
        {coming.length ? (
          <View style={{ marginTop: S[4] }}>
            <Text style={[T.meta, { marginBottom: S[1] }]}>Added that morning</Text>
            {coming.map((x) => <Text key={x.id} style={[T.sub, { paddingVertical: 4 }]}>{'↻  ' + x.text}</Text>)}
          </View>
        ) : null}
        {r ? <HomePhotos key={'ph' + rid} rid={rid} canAdd={can} /> : null}
        {reps.length || c.admin ? (
          <View>
            <View style={s.secHead}>
              <Text style={T.label}>Repeating tasks</Text>
              <View style={s.rule} />
              {reps.length ? <Text style={T.meta}>{String(reps.length)}</Text> : null}
            </View>
            {reps.map((x) => (
              <Pressable
                key={x.id} disabled={!c.admin} accessibilityRole={c.admin ? 'button' : 'text'} style={s.rep}
                onPress={() => router.push({ pathname: '/home-daily-setup', params: { mode: 'repeat', uid, rep: x.id, date } })}
              >
                <Text style={{ color: C.text3, fontSize: 16 }}>↻</Text>
                <View style={{ flex: 1 }}>
                  <Text style={T.body}>{(x.starred ? '★ ' : '') + x.text}</Text>
                  <Text style={T.meta}>{scheduleLabel(x.schedule)}</Text>
                </View>
                {c.admin ? <Text style={{ color: C.text3 }}>›</Text> : null}
              </Pressable>
            ))}
            {!reps.length ? <Text style={[T.sub, { marginBottom: S[2] }]}>None yet. A repeating task is added to the list each day it falls on.</Text> : null}
            {c.admin ? (
              <Pressable onPress={() => router.push({ pathname: '/home-daily-setup', params: { mode: 'repeat', uid, date } })} accessibilityRole="button" style={s.linkBtn}>
                <Text style={s.link}>+ Repeating task</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {c.admin ? (
          <View>
            <View style={s.secHead}><Text style={T.label}>Morning message</Text><View style={s.rule} /></View>
            <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel="Morning message">
              {DAILY_TIMES.map((t) => {
                const on = (cfg ? cfg.notifyTime || null : null) === t;
                return (
                  <Pressable key={t || 'off'} onPress={() => save({ notifyTime: t })} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[s.chip, on && s.chipOn]}>
                    <Text style={[s.chipT, on && { color: C.ink }]}>{dailyTimeLabel(t)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[T.meta, { marginTop: S[2] }]}>{dailyNote(c, uid, cfg && cfg.notifyTime, nameOf(c, uid))}</Text>
            <Pressable onPress={stop} accessibilityRole="button" style={[s.linkBtn, { marginTop: S[4] }]}>
              <Text style={[s.link, { color: C.text2 }]}>{'Stop daily tasks for ' + (uid === h.me ? 'me' : nameOf(c, uid))}</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  step: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface2, borderRadius: R.md, minHeight: 52 },
  arrow: { width: 52, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  arrowT: { color: C.gold, fontSize: 24 },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: S[3], marginTop: S[6], marginBottom: S[3] },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: C.line2 },
  rep: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  linkBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: C.gold, fontSize: 15, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  chip: { minHeight: 40, paddingHorizontal: S[4], borderRadius: R.lg, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold },
  chipT: { color: C.text, fontSize: 15, fontWeight: '600' },
});
