// The focus, full screen: what you're doing now and its timer. The timer lives on the focus
// record (endsAt), so the web app, the widgets and this phone count down the same one.
// Done works as Ledger's completeFocus: an Action is ticked; a sprint's thing is ticked in its
// sprint (the focus moves on to the next); Morning Prime opens; a training exercise moves on to
// the next one, and the session itself opens its log.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useStore } from '../data/store';
import { Button, Chip } from '../ui/parts';
import { C, S, T } from '../ui/theme';
import { focusActive, focusLeftMs, fmtClock, FOCUS_TIMER_CHOICES } from '../core/focus';
import { fmtDuration } from '../core/dates';
import { askNotifyPermission } from '../data/notify';
import { currentDeviceId } from '../data/store';
import { anyFocusDoc, focusForTraining, trainingExercises } from '../core/focusTimer';
import { sprintFocusMeta, sprintItems } from '../core/sprint';
import { TYPE_LABEL } from '../core/flow';
import { useSprints, useSprintWrites } from '../ui/Sprint';

export default function Focus() {
  const { focus, actions, setTimer, extend, setFocus, toggle, today, plan, user, writeFocusDoc } = useStore();
  const sp = useSprints(today);
  const wr = useSprintWrites();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const cur = focusActive(focus);
  const left = focusLeftMs(cur, now);
  const action = cur && cur.type === 'action' ? actions.find((c) => c.id === cur.sourceId) || null : null;
  const sprint = cur && cur.type === 'sprint_item' ? sp.list.find((x) => x.id === cur.sourceId) || null : null;
  const sItem = sprint && cur ? sprintItems(sprint).find((x) => x.id === cur.childId) || null : null;
  const exNames = cur && cur.type === 'training' ? trainingExercises(plan, String(cur.sourceId || '')) : [];
  const canTick = (!!action && action.status !== 'completed') || (!!sItem && !sItem.completed && sprint!.state === 'active')
    || (!!cur && (cur.type === 'prime' || cur.type === 'training'));
  const meta = sprint ? sprintFocusMeta(sprint, now)
    : cur && cur.type === 'training' ? trainingMeta(String(cur.sourceId || ''), cur.childId || null, exNames)
      : cur && cur.type === 'prime' ? 'Morning Prime' : '';

  async function done() {
    if (!cur) return;
    if (action) { await toggle(action); router.back(); return; }
    if (sprint && sItem) { await wr.toggle(sprint, sItem.id); return; }      // the focus moves on to the next
    if (cur.type === 'prime') { router.replace('/prime'); return; }
    if (cur.type === 'training') {
      const type = String(cur.sourceId || ''), ex = cur.childId && exNames.includes(cur.childId) ? cur.childId : null;
      if (!ex) { router.replace({ pathname: '/training', params: { type } }); return; }
      // the next exercise: a new focus, the same timer
      const nextName = exNames[exNames.indexOf(ex) + 1] || null;
      const d = anyFocusDoc(focusForTraining(type, nextName), user ? user.uid : '', await currentDeviceId(), today, new Date().toISOString());
      await writeFocusDoc(cur.endsAt ? { ...d, endsAt: cur.endsAt, timerMin: cur.timerMin || null } : d);
    }
  }

  if (!cur) {
    return (
      <SafeAreaView style={s.fill}>
        <View style={s.center}>
          <Text style={T.h2}>Nothing in focus</Text>
          <Button title="Focus timer" onPress={() => router.replace('/focus-timer')} style={{ marginTop: S[6], alignSelf: 'stretch' }} />
          <Button title="Back to Today" kind="quiet" onPress={() => router.back()} style={{ marginTop: S[2], alignSelf: 'stretch' }} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.fill}>
      <View style={s.top}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: C.gold, fontSize: 16, fontWeight: '600' }}>Today</Text>
        </Pressable>
      </View>
      <View style={s.center}>
        <Text style={[T.label, { color: C.gold }]}>Now</Text>
        <Text style={[T.h2, { fontSize: 28, textAlign: 'center', marginTop: S[3] }]}>{cur.title}</Text>
        {meta ? <Text style={[T.meta, { marginTop: S[2], textAlign: 'center' }]}>{meta}</Text> : null}
        {cur.endsAt ? (
          <>
            <Text style={s.clock} accessibilityLabel={left > 0 ? fmtDuration(Math.ceil(left / 60000)) + ' left' : 'Time’s up'}>
              {left > 0 ? fmtClock(left) : 'Time’s up'}
            </Text>
            <View style={s.row}>
              <Chip title="+5 min" on={false} onPress={() => extend(5)} />
              <Chip title="+15 min" on={false} onPress={() => extend(15)} />
              <Chip title="Stop timer" on={false} onPress={() => setTimer(null)} />
            </View>
          </>
        ) : (
          <>
            <Text style={[T.sub, { marginTop: S[6], marginBottom: S[3] }]}>Set a timer</Text>
            <View style={s.row}>
              {FOCUS_TIMER_CHOICES.map((m) => <Chip key={m} title={fmtDuration(m)} on={false} onPress={() => { askNotifyPermission(); setTimer(m); }} />)}
            </View>
          </>
        )}
      </View>
      <View style={s.bottom}>
        {canTick ? <Button title="Done" onPress={done} /> : null}
        <Button title="Clear focus" kind="link" onPress={async () => { await setFocus(null); router.back(); }} style={{ marginTop: S[2] }} />
      </View>
    </SafeAreaView>
  );
}

function trainingMeta(type: string, ex: string | null, names: string[]): string {
  const lbl = TYPE_LABEL[type] || 'Training', n = names.length;
  if (ex && names.includes(ex)) return lbl + ' · ' + (names.indexOf(ex) + 1) + ' of ' + n;
  return lbl + (n ? ' · ' + n + (n === 1 ? ' exercise' : ' exercises') : '');
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  top: { paddingHorizontal: S[5] },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S[6] },
  clock: { color: C.text, fontSize: 72, fontWeight: '200', fontVariant: ['tabular-nums'], marginTop: S[6] },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: S[2], marginTop: S[5] },
  bottom: { paddingHorizontal: S[5], paddingBottom: S[5] },
});
