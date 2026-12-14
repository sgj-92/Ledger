// Today: the focus now, the focus block, Morning Prime and the day's Actions.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { Loading, NotOwner, SignIn } from '../ui/Gate';
import { SectionHead, Tick, Toast, ToastMsg } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { categoryOf, completesInLedger, todayActions } from '../core/actions';
import { Action } from '../core/types';
import { fmtDuration, longDayLabel, timeRangeLabel } from '../core/dates';
import { focusActive, focusBlockLeft, focusBlockOf, focusBlockPhase, focusLeftMs, fmtClock } from '../core/focus';
import { primeState, progressLabel } from '../core/prime';
import { openInLedger } from '../data/links';
import { buildFlow } from '../core/flow';
import { FlowView } from '../ui/Flow';

function useNow(ms: number): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export default function Index() {
  const { gate } = useStore();
  if (gate === 'loading' || gate === 'checking') return <Loading />;
  if (gate === 'signedOut') return <SignIn />;
  if (gate === 'notOwner') return <NotOwner />;
  return <Today />;
}

function Today() {
  const store = useStore();
  const { today, actions, plan, presets, focus, sessionTypes, events, backlog, loaded, error, toggle } = store;
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [mode, setMode] = useState<'overview' | 'flow'>('overview');
  const now = useNow(1000);
  const minute = Math.floor(now / 60000);
  const live = useRef(actions);
  live.current = actions;

  const list = useMemo(() => todayActions(actions, today, plan), [actions, today, plan]);
  const prime = useMemo(() => primeState(presets, {
    plan, actions, dateStr: today, weighedIn: sessionTypes.includes('weight'), bodyPhoto: sessionTypes.includes('photo'),
  }), [presets, plan, actions, today, sessionTypes]);
  // the line moves on with the minute, not the second
  const flow = useMemo(() => buildFlow(actions, plan, events, today, today, new Date(minute * 60000)), [actions, plan, events, today, minute]);
  const fb = focusBlockOf(plan);
  const fbPhase = fb ? focusBlockPhase(fb, today, today, new Date(now)) : null;
  const fbAction = fb && fb.actionId ? actions.find((c) => c.id === fb.actionId) || null : null;
  const cur = focusActive(focus);
  const left = focusLeftMs(cur, now);

  const onTick = useCallback((c: Action) => {
    const ledger = completesInLedger(c);
    if (ledger) {
      Alert.alert('Finish in Ledger', ledger, [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Ledger', onPress: () => openInLedger({ openAction: c.id }) },
      ]);
      return;
    }
    const wasDone = c.status === 'completed';
    toggle(c).catch(() => setToast({ text: 'Couldn’t save that. Try again.', key: Date.now() }));
    setToast({
      text: (wasDone ? 'Reopened · ' : 'Done · ') + c.title,
      // undo toggles the Action as it now stands (the listener has the write already)
      undo: () => { const a = live.current.find((x) => x.id === c.id); if (a && (a.status === 'completed') !== wasDone) toggle(a); },
      key: Date.now(),
    });
  }, [toggle]);

  function more() {
    const opts = ['Open Ledger', 'Sign out', 'Cancel'];
    const run = (i: number) => {
      if (i === 0) openInLedger();
      if (i === 1) store.signOut();
    };
    if (Platform.OS === 'ios') ActionSheetIOS.showActionSheetWithOptions({ options: opts, cancelButtonIndex: 2, destructiveButtonIndex: 1 }, run);
    else Alert.alert('Ledger Native', undefined, [{ text: opts[0], onPress: () => run(0) }, { text: opts[1], onPress: () => run(1) }, { text: 'Cancel', style: 'cancel' }]);
  }

  return (
    <SafeAreaView style={s.fill} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            <Text style={T.title} accessibilityRole="header">Today</Text>
            <Text style={[T.sub, { marginTop: 2 }]}>{longDayLabel(today)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="More" onPress={more} hitSlop={8} style={s.iconBtn}>
            <Text style={{ color: C.text2, fontSize: 22, lineHeight: 22 }}>•••</Text>
          </Pressable>
        </View>

        {error ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]}>{'Can’t reach Ledger right now. ' + error}</Text> : null}

        <View style={s.seg} accessibilityRole="tablist">
          {(['overview', 'flow'] as const).map((m) => (
            <Pressable
              key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
              onPress={() => setMode(m)} style={[s.segBtn, mode === m && s.segOn]}
            >
              <Text style={[s.segText, mode === m && { color: C.text }]}>{m === 'overview' ? 'Overview' : 'Flow'}</Text>
            </Pressable>
          ))}
        </View>

        {cur ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'Focus now: ' + (cur.title || '')} onPress={() => router.push('/focus')} style={({ pressed }) => [s.card, s.nowCard, pressed && s.pressed]}>
            <Text style={[T.label, { color: C.gold }]}>Now</Text>
            <Text style={[T.body, { fontSize: 18, marginTop: 6 }]} numberOfLines={2}>{cur.title}</Text>
            <Text style={[T.meta, { marginTop: 6 }]}>{left > 0 ? fmtClock(left) + ' left' : cur.endsAt ? 'Time’s up' : 'No timer'}</Text>
          </Pressable>
        ) : null}

        {mode === 'flow' ? (
          !loaded ? <Text style={[T.meta, { marginTop: S[5] }]}>Loading…</Text> : (
            <FlowView flow={flow} intention={prime.intention.trim()} actions={actions} onTick={onTick}
              focusId={cur && cur.type === 'action' ? cur.sourceId || null : null} />
          )
        ) : (
          <>
        {fb && fbPhase !== 'after' ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/focus-block')} style={({ pressed }) => [s.card, fbPhase === 'now' && s.nowCard, pressed && s.pressed]}>
            <Text style={T.label}>{'Focus block · ' + timeRangeLabel(fb.time, fb.durationMin)}</Text>
            <Text style={[T.body, { marginTop: 6 }]} numberOfLines={2}>{fbAction ? fbAction.title : 'Deep work, nothing else'}</Text>
            <Text style={[T.meta, { marginTop: 4 }]}>{fbPhase === 'now' ? 'Now · ' + fmtDuration(focusBlockLeft(fb, new Date(now))) + ' left' : 'Protected'}</Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Morning Prime, ' + (prime.completedAt ? 'complete' : progressLabel(prime))}
          onPress={() => router.push('/prime')}
          style={({ pressed }) => [s.card, s.primeCard, pressed && s.pressed]}
        >
          <View style={[s.primeMark, prime.completedAt && !prime.skippedDay ? { backgroundColor: C.gold } : null]}>
            <Text style={{ color: prime.completedAt && !prime.skippedDay ? C.ink : C.gold, fontSize: 15 }}>{prime.completedAt ? (prime.skippedDay ? '–' : '✓') : '☀︎'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[T.body, { fontWeight: '600' }]}>Morning Prime</Text>
            <Text style={T.meta}>{prime.skippedDay ? 'Skipped today' : prime.completedAt ? 'Complete' : progressLabel(prime)}</Text>
          </View>
          <Text style={{ color: C.text3, fontSize: 20 }}>›</Text>
        </Pressable>
        {prime.intention.trim() ? <Text style={[T.why, { marginTop: S[3], fontSize: 16 }]}>{'“' + prime.intention.trim() + '”'}</Text> : null}

        <SectionHead
          label="Actions"
          value={!list.open.length && !list.done.length ? '' : list.outstanding ? list.outstanding + ' outstanding' : 'All done'}
          right={(
            <Pressable accessibilityRole="button" accessibilityLabel="Add an Action" onPress={() => router.push('/add')} hitSlop={10} style={s.addBtn}>
              <Text style={{ color: C.gold, fontSize: 24, lineHeight: 26 }}>+</Text>
            </Pressable>
          )}
        />

        {!loaded ? <Text style={T.meta}>Loading…</Text> : null}
        {loaded && !list.open.length && !list.done.length && !list.roadblocks.length ? (
          <View style={s.empty}>
            <Text style={T.sub}>No Actions yet today.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/add')} hitSlop={8}><Text style={{ color: C.gold, fontWeight: '600', marginTop: S[2] }}>Add one</Text></Pressable>
          </View>
        ) : null}

        {list.roadblocks.length ? <Text style={[T.label, { color: C.danger, marginBottom: S[2] }]}>Roadblocks</Text> : null}
        {list.roadblocks.map((c) => <Row key={c.id} c={c} onTick={onTick} focusId={cur && cur.type === 'action' ? cur.sourceId || null : null} />)}
        {list.open.map((c, i) => <Row key={c.id} c={c} seq={i + 1} onTick={onTick} focusId={cur && cur.type === 'action' ? cur.sourceId || null : null} />)}
        {list.done.length ? <Text style={[T.label, { marginTop: S[5], marginBottom: S[2] }]}>Done</Text> : null}
        {list.done.map((c) => <Row key={c.id} c={c} onTick={onTick} focusId={null} />)}

        {backlog.length ? (
          <Pressable
            accessibilityRole="button" accessibilityLabel={'Backlog, ' + backlog.length + ' unfinished from earlier days'}
            onPress={() => router.push('/backlog')}
            style={({ pressed }) => [s.card, s.primeCard, { marginTop: S[5] }, pressed && s.pressed]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[T.body, { fontWeight: '600' }]}>Backlog</Text>
              <Text style={T.meta}>Unfinished from earlier days</Text>
            </View>
            <Text style={[T.meta, { color: C.text2, fontSize: 15 }]}>{backlog.length}</Text>
            <Text style={{ color: C.text3, fontSize: 20 }}>›</Text>
          </Pressable>
        ) : null}
          </>
        )}
      </ScrollView>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </SafeAreaView>
  );
}

function Row({ c, seq, onTick, focusId }: { c: Action; seq?: number; onTick: (c: Action) => void; focusId: string | null }) {
  const done = c.status === 'completed';
  const cat = categoryOf(c.category);
  const meta = [c.isKeyTask ? '★ Key task' : '', c.time ? String(c.time) + (c.durationMin ? ' · ' + fmtDuration(Number(c.durationMin)) : '') : '', cat ? cat.label : '']
    .filter(Boolean).join(' · ');
  return (
    <View style={[s.row, focusId === c.id && { borderColor: C.gold2 }]}>
      <View style={{ paddingTop: 11 }}>
        <Tick done={done} onPress={() => onTick(c)} label={(done ? 'Reopen ' : 'Complete ') + c.title} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens the Action"
        onPress={() => router.push({ pathname: '/action/[id]', params: { id: c.id } })}
        style={({ pressed }) => [{ flex: 1, paddingVertical: S[3] }, pressed && { opacity: 0.6 }]}
      >
        <Text style={[T.body, done && s.doneText]} numberOfLines={3}>{(seq ? seq + '. ' : '') + c.title}</Text>
        {c.why && !done ? <Text style={[T.why, { marginTop: 3 }]} numberOfLines={2}>{c.why}</Text> : null}
        {meta ? <Text style={[T.meta, { marginTop: 4 }]} numberOfLines={1}>{meta}</Text> : null}
      </Pressable>
      {cat ? <View style={[s.dot, { backgroundColor: cat.color }]} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  scroll: { paddingHorizontal: S[4], paddingBottom: 120 },
  head: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: S[4], paddingBottom: S[4] },
  seg: { flexDirection: 'row', backgroundColor: C.surface, borderRadius: 12, padding: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  segBtn: { flex: 1, minHeight: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.surface3 },
  segText: { fontSize: 14, fontWeight: '600', color: C.text3 },
  iconBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.surface, borderRadius: R.lg, padding: S[4], marginTop: S[3], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  nowCard: { backgroundColor: C.surface3, borderColor: C.gold2 },
  pressed: { opacity: 0.8 },
  primeCard: { flexDirection: 'row', alignItems: 'center', gap: S[3] },
  primeMark: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.4, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  addBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  empty: { backgroundColor: C.surface, borderRadius: R.md, padding: S[5], alignItems: 'center' },
  row: {
    flexDirection: 'row', alignItems: 'flex-start', gap: S[3], backgroundColor: C.surface, borderRadius: R.md,
    paddingLeft: S[4], paddingRight: S[4], marginBottom: S[2], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line,
  },
  doneText: { color: C.text3, textDecorationLine: 'line-through' },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 20 },
});
