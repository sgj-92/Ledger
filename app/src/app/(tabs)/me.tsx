// Me (index.html's meSwitch): Calendar, Progress and Goals behind one switch, the choice kept on
// this phone (Ledger's ledger_me_sub). Calendar answers "what actually happened?", Progress
// "am I moving there?", Goals "where am I going?". Each view draws its own header.
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';

import { useStore } from '../../data/store';
import { useMe } from '../../data/meStore';
import { getPref, setPref } from '../../data/prefs';
import { Toast } from '../../ui/parts';
import { C, S } from '../../ui/theme';
import { MeGo, MeSub, clearPending, onMeGo, takePending } from '../../ui/me/nav';
import { MeCalendar } from '../../ui/me/Calendar';
import { MeProgress } from '../../ui/me/Progress';
import { MeGoals } from '../../ui/me/Goals';

const SUBS: { key: MeSub; label: string }[] = [{ key: 'calendar', label: 'Calendar' }, { key: 'stats', label: 'Progress' }, { key: 'focus', label: 'Goals' }];

export default function MeTab() {
  const { notice, clearNotice } = useStore();
  useMe();
  const [sub, setSubS] = useState<MeSub>(() => (getPref<MeSub>('meSub') || 'calendar'));
  const [jump, setJump] = useState<MeGo | null>(null);
  const setSub = useCallback((k: MeSub) => { setSubS(k); setPref('meSub', k); }, []);
  const go = useCallback((g: MeGo) => { setSub(g.sub); setJump({ ...g }); }, [setSub]);
  useEffect(() => onMeGo((g) => { clearPending(); go(g); }), [go]);
  // a jump asked for from a sheet while Me wasn't showing
  useFocusEffect(useCallback(() => { const p = takePending(); if (p) go(p); }, [go]));

  const switcher = (
    <View style={s.seg} accessibilityRole="tablist">
      {SUBS.map((x) => (
        <Pressable
          key={x.key} accessibilityRole="tab" accessibilityState={{ selected: sub === x.key }}
          onPress={() => { if (x.key !== sub) setSub(x.key); }} style={[s.segBtn, sub === x.key && s.segOn]}
        >
          <Text style={[s.segText, sub === x.key && { color: C.text }]}>{x.label}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <SafeAreaView style={s.fill} edges={['top']}>
      {sub === 'calendar' ? <MeCalendar switcher={switcher} jump={jump && jump.sub === 'calendar' ? jump : null} onGo={go} /> : null}
      {sub === 'stats' ? <MeProgress switcher={switcher} jump={jump && jump.sub === 'stats' ? jump : null} onGo={go} /> : null}
      {sub === 'focus' ? <MeGoals switcher={switcher} onGo={go} /> : null}
      <Toast msg={notice} onDone={clearNotice} aboveTabs />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  seg: { flexDirection: 'row', backgroundColor: C.surface, borderRadius: 12, padding: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, marginTop: S[3] },
  segBtn: { flex: 1, minHeight: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.surface3 },
  segText: { fontSize: 14, fontWeight: '600', color: C.text3 },
});
