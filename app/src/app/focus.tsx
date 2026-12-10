// The focus, full screen: what you're doing now and its timer. The timer lives on the focus
// record (endsAt), so the web app, the widgets and this phone count down the same one.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useStore } from '../data/store';
import { Button, Chip } from '../ui/parts';
import { C, S, T } from '../ui/theme';
import { focusActive, focusLeftMs, fmtClock, FOCUS_TIMER_CHOICES } from '../core/focus';
import { fmtDuration } from '../core/dates';
import { completesInLedger } from '../core/actions';
import { askNotifyPermission } from '../data/notify';

export default function Focus() {
  const { focus, actions, setTimer, extend, setFocus, toggle } = useStore();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const cur = focusActive(focus);
  const left = focusLeftMs(cur, now);
  const action = cur && cur.type === 'action' ? actions.find((c) => c.id === cur.sourceId) || null : null;
  const canTick = !!action && action.status !== 'completed' && !completesInLedger(action);

  if (!cur) {
    return (
      <SafeAreaView style={s.fill}>
        <View style={s.center}>
          <Text style={T.h2}>Nothing in focus</Text>
          <Button title="Back to Today" kind="quiet" onPress={() => router.back()} style={{ marginTop: S[6], alignSelf: 'stretch' }} />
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
        {canTick ? <Button title="Done" onPress={async () => { await toggle(action!); router.back(); }} /> : null}
        <Button title="Clear focus" kind="link" onPress={async () => { await setFocus(null); router.back(); }} style={{ marginTop: S[2] }} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  top: { paddingHorizontal: S[5] },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S[6] },
  clock: { color: C.text, fontSize: 72, fontWeight: '200', fontVariant: ['tabular-nums'], marginTop: S[6] },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: S[2], marginTop: S[5] },
  bottom: { paddingHorizontal: S[5], paddingBottom: S[5] },
});
