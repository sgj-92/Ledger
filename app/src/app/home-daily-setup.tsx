// Daily tasks' setup (index.html openDailySetup): an admin switches them on for someone, with
// the morning message's time, or opens theirs. With ?mode=repeat, a repeating task
// (openDailyRepeat): what, which days, a star; Remove when it's one already.
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hl from '../data/homeLists';
import { Button, SheetHead } from '../ui/parts';
import { Label, Opt } from '../ui/Home';
import { C, R, S, T } from '../ui/theme';
import { activeMembers, meFirst, nameOf } from '../core/home';
import type { Repeat } from '../core/homeLists';
import { DAILY_TIMES, dailyCfgWrite, dailyTimeLabel, RC_DAYS, RC_WEEK, repeatDays, repeatDoc } from '../core/homeLists';

const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London'; } catch { return 'Europe/London'; } };

export default function HomeDailySetupSheet() {
  const p = useLocalSearchParams<{ mode?: string; uid?: string; rep?: string; date?: string }>();
  return p.mode === 'repeat' ? <RepeatForm uid={String(p.uid)} repId={p.rep ? String(p.rep) : null} /> : <Setup />;
}

function Chips<V extends string | null>({ opts, value, onPick, label }: { opts: [V, string][]; value: V; onPick: (v: V) => void; label: string }) {
  return (
    <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {opts.map(([v, l]) => (
        <Pressable key={String(v) + l} onPress={() => onPick(v)} accessibilityRole="radio" accessibilityState={{ selected: value === v }} style={[s.chip, value === v && s.chipOn]}>
          <Text style={[s.chipT, value === v && { color: C.ink }]}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Setup() {
  const h = useHome(), c = h.ctx;
  const people = meFirst(c, activeMembers(c));
  const [pick, setPick] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>('08:00');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const on = (uid: string) => h.daily.some((x) => x.uid === uid && x.status === 'active');
  function choose(uid: string) {
    if (on(uid)) { router.replace({ pathname: '/home-daily', params: { uid, date: c.today } }); return; }
    setPick(uid);
  }
  function start() {
    if (!pick) { setErr('Choose who it’s for.'); return; }
    setBusy(true);
    const exists = h.daily.some((x) => x.uid === pick);
    hl.saveDailyCfg(pick, dailyCfgWrite(exists, h.homeId, pick, h.me, tz(), new Date().toISOString(), { status: 'active', notifyTime: time }));
    router.replace({ pathname: '/home-daily', params: { uid: pick, date: c.today } });
  }
  if (!c.admin) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Daily tasks" onClose={() => router.back()} />
        <Text style={T.sub}>Only an admin at Home sets up daily tasks.</Text>
      </View>
    );
  }
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Daily tasks" sub="One list a day — tasks that repeat come by themselves, and what’s left moves on overnight." onClose={() => router.back()} />
      <Label t="For" />
      <Chips label="For" value={pick} onPick={(v) => v && choose(v)}
        opts={people.map((m) => [m.uid, (m.uid === h.me ? 'Me' : m.displayName || 'Someone') + (on(m.uid) ? ' · on' : '')] as [string, string])} />
      <Label t="Morning message" />
      <Chips label="Morning message" value={time} onPick={setTime} opts={DAILY_TIMES.map((t) => [t, dailyTimeLabel(t)] as [string | null, string])} />
      {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityRole="alert">{err}</Text> : null}
      <Button title="Start daily tasks" onPress={start} disabled={busy} style={{ marginTop: S[6] }} />
    </ScrollView>
  );
}

function RepeatForm({ uid, repId }: { uid: string; repId: string | null }) {
  const { say } = useStore();
  const h = useHome(), c = h.ctx;
  const [reps, setReps] = useState<Repeat[] | null>(repId ? null : []);
  const rep = repId && reps ? reps.find((x) => x.id === repId) || null : null;
  const [text, setText] = useState('');
  const [days, setDays] = useState<number[]>(RC_WEEK.slice());
  const [starred, setStarred] = useState(false);
  const [loaded, setLoaded] = useState(!repId);
  const [err, setErr] = useState('');
  useEffect(() => hl.watchRepeats(uid, setReps), [uid]);
  useEffect(() => {
    if (loaded || !rep) return;
    setText(rep.text); setDays(repeatDays(rep)); setStarred(!!rep.starred); setLoaded(true);
  }, [rep, loaded]);
  const toggle = (d: number) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]);
  function save() {
    const t = text.replace(/\s+/g, ' ').trim();
    if (!t) { setErr('Say what the task is.'); return; }
    if (!days.length) { setErr('Choose at least one day.'); return; }
    hl.saveRepeat(uid, rep ? rep.id : null, repeatDoc(rep, t, days, starred, h.me, new Date().toISOString(), c.today));
    router.back();
  }
  function remove() {
    if (!rep) return;
    hl.deleteRepeat(uid, rep.id);
    say('Removed');
    router.back();
  }
  const whose = uid === h.me ? 'your' : nameOf(c, uid) + '’s';
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={repId ? 'Repeating task' : 'New repeating task'} sub={'On ' + whose + ' list, each day it falls on'} onClose={() => router.back()} closeLabel="Back" />
        {repId && !loaded ? <Text style={T.meta}>Loading…</Text> : null}
        <Label t="Task" />
        <TextInput
          style={[s.input, s.multi]} value={text} onChangeText={setText} multiline maxLength={200} placeholder="e.g. Water the plants" placeholderTextColor={C.text3}
          autoFocus={!repId} accessibilityLabel="Task"
        />
        <Label t="Which days" />
        <View style={s.chips} accessibilityLabel="Which days">
          <Pressable onPress={() => setDays(days.length === 7 ? [] : RC_WEEK.slice())} accessibilityRole="button" accessibilityState={{ selected: days.length === 7 }}
            style={[s.chip, days.length === 7 && s.chipOn]}>
            <Text style={[s.chipT, days.length === 7 && { color: C.ink }]}>Every day</Text>
          </Pressable>
          {RC_WEEK.map((d) => (
            <Pressable key={d} onPress={() => toggle(d)} accessibilityRole="button" accessibilityState={{ selected: days.includes(d) }} style={[s.chip, days.includes(d) && s.chipOn]}>
              <Text style={[s.chipT, days.includes(d) && { color: C.ink }]}>{RC_DAYS[d]}</Text>
            </Pressable>
          ))}
        </View>
        <Opt title="Priority" sub="A star, and first on the list" on={starred} onPress={() => setStarred(!starred)} />
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityRole="alert">{err}</Text> : null}
        <Button title={repId ? 'Save' : 'Add'} onPress={save} disabled={!!repId && !loaded} style={{ marginTop: S[5] }} />
        {rep ? <Button title="Remove this repeating task" kind="danger" onPress={remove} style={{ marginTop: S[3] }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  chip: { minHeight: 40, paddingHorizontal: S[4], borderRadius: R.lg, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold },
  chipT: { color: C.text, fontSize: 15, fontWeight: '600' },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  multi: { minHeight: 56, paddingTop: 12, textAlignVertical: 'top' },
});
