// Signing Morning Prime, full screen (Shaun, 2026-12-21: "The screen moves when I'm trying to
// sign so it's difficult to do"). Nothing here scrolls and the page can't be swiped away, so a
// stroke is never taken by the sheet. The pad keeps the signature's own proportions (320×120),
// as wide as the screen allows; Done hands the strokes back to the open Morning Prime.
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { C, S, T } from '../ui/theme';
import { DrawPad, deliverSigned, signPagePledge } from '../ui/Signature';
import { sigHasInk, SIG_H, SIG_W } from '../core/signature';

export default function Sign() {
  const [ink, setInk] = useState<number[][]>([]);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const w = Math.floor(Math.min(area.w - 2 * S[4], area.h * SIG_W / SIG_H));
  const h = Math.floor(w * SIG_H / SIG_W);
  const ok = sigHasInk(ink);
  return (
    <SafeAreaView style={s.root} edges={['top', 'bottom', 'left', 'right']}>
      <View style={s.bar}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={10}>
          <Text style={s.link}>Cancel</Text>
        </Pressable>
        <Text style={T.h2} accessibilityRole="header">Sign</Text>
        <Pressable
          onPress={() => { deliverSigned(ink); router.back(); }} disabled={!ok}
          accessibilityRole="button" accessibilityState={{ disabled: !ok }} hitSlop={10}
        >
          <Text style={[s.link, { fontWeight: '700' }, !ok && { opacity: 0.4 }]}>Done</Text>
        </Pressable>
      </View>
      <Text style={[T.body, s.pledge]} numberOfLines={1}>{signPagePledge() || 'I commit to today’s plan.'}</Text>
      <View style={s.area} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {w > 0 ? <DrawPad strokes={ink} onChange={setInk} width={w} height={h} /> : null}
      </View>
      <View style={s.foot}>
        {ink.length ? (
          <Pressable onPress={() => setInk([])} accessibilityRole="button" accessibilityLabel="Clear the signature" hitSlop={10}>
            <Text style={s.link}>Clear</Text>
          </Pressable>
        ) : <Text style={T.meta}>Draw your signature with your finger</Text>}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S[5], paddingVertical: S[3] },
  link: { color: C.gold, fontWeight: '600', fontSize: 17 },
  pledge: { paddingHorizontal: S[5], marginTop: S[2] },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S[4], marginVertical: S[4] },
  foot: { alignItems: 'center', paddingBottom: S[5], minHeight: 44, justifyContent: 'center' },
});
