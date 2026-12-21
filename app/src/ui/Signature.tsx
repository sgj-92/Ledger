// Morning Prime's signature (core/signature.ts): the pad to sign on (on app/sign.tsx), Prime's
// preview of it, and the small signature Today shows. Drawn with react-native-svg and a PanResponder, so nothing native is added.
import React, { useMemo, useRef } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { router } from 'expo-router';

import { C, R, S, T } from './theme';
import { PrimeSignature, sigAddPoint, sigPath, SIG_H, SIG_W } from '../core/signature';

function Ink({ strokes, width }: { strokes: number[][]; width: number }) {
  return (
    <>
      {strokes.map((st, i) => (
        <Path key={i} d={sigPath(st)} stroke={C.text} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </>
  );
}

// Signing happens on its own full-screen page (app/sign.tsx), never inside a sheet: in a
// formSheet the sheet's own drag took the finger away mid-stroke (Shaun, 2026-12-21: "The
// screen moves when I'm trying to sign"). Prime shows a preview that opens it; the strokes come
// back through this small handoff, as the open Prime listens while the page is up.
let signedListener: ((strokes: number[][]) => void) | null = null;
let signPledge = '';
export function openSignPage(pledge: string, onSigned: (strokes: number[][]) => void) {
  signPledge = pledge;
  signedListener = onSigned;
  router.push('/sign');
}
export const signPagePledge = () => signPledge;
export function deliverSigned(strokes: number[][]) {
  const fn = signedListener;
  signedListener = null;
  if (fn) fn(strokes);
}

// the drawing surface, w × h in the box's proportions (sigFit maps it into 320×120 unstretched)
export function DrawPad({ strokes, onChange, width, height }: {
  strokes: number[][]; onChange: (s: number[][]) => void; width: number; height: number;
}) {
  const live = useRef({ strokes, onChange, width, height });
  live.current = { strokes, onChange, width, height };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (e) => {
      const L = live.current;
      L.onChange(sigAddPoint(L.strokes, e.nativeEvent.locationX, e.nativeEvent.locationY, L.width, L.height, true));
    },
    onPanResponderMove: (e) => {
      const L = live.current;
      const next = sigAddPoint(L.strokes, e.nativeEvent.locationX, e.nativeEvent.locationY, L.width, L.height, false);
      if (next !== L.strokes) L.onChange(next);
    },
  }), []);
  return (
    <View style={[s.pad, { width, height }]} accessible accessibilityLabel="Signature pad. Draw your signature." {...pan.panHandlers}>
      <Svg width={width} height={height} viewBox={'0 0 ' + SIG_W + ' ' + SIG_H} preserveAspectRatio="xMidYMid meet" pointerEvents="none">
        <Line x1={16} y1={SIG_H - 26} x2={SIG_W - 16} y2={SIG_H - 26} stroke={C.line2} strokeWidth={1} />
        <Ink strokes={strokes} width={2.4} />
      </Svg>
      {!strokes.length ? <View style={s.placeholder} pointerEvents="none"><Text style={T.meta}>Sign here</Text></View> : null}
    </View>
  );
}

// in Morning Prime: what's drawn so far (or "Tap to sign"), opening the signing page
export function SignaturePreview({ strokes, onOpen, onClear, onTapSign }: {
  strokes: number[][]; onOpen: () => void; onClear: () => void; onTapSign: () => void;
}) {
  const empty = !strokes.length;
  return (
    <View>
      <Pressable
        onPress={onOpen} style={({ pressed }) => [s.pad, s.preview, pressed && { opacity: 0.7 }]}
        accessibilityRole="button" accessibilityLabel={empty ? 'Tap to sign' : 'Your signature. Tap to sign again.'}
        accessibilityActions={[{ name: 'activate' }, { name: 'longpress', label: 'Sign with a tap' }]}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'longpress') onTapSign(); else onOpen(); }}
      >
        <Svg width="100%" height="100%" viewBox={'0 0 ' + SIG_W + ' ' + SIG_H} preserveAspectRatio="xMidYMid meet" pointerEvents="none">
          <Line x1={16} y1={SIG_H - 26} x2={SIG_W - 16} y2={SIG_H - 26} stroke={C.line2} strokeWidth={1} />
          <Ink strokes={strokes} width={2.4} />
        </Svg>
        {empty ? <View style={s.tapHint} pointerEvents="none"><Text style={{ color: C.gold, fontWeight: '600' }}>Tap to sign</Text></View> : null}
      </Pressable>
      <View style={s.under}>
        <Pressable accessibilityRole="button" accessibilityLabel="Sign with a tap" onPress={onTapSign} hitSlop={8}>
          <Text style={s.tiny}>Sign with a tap</Text>
        </Pressable>
        {!empty ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear the signature" onPress={onClear} hitSlop={10}>
            <Text style={s.clear}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

// a saved signature, drawn at height h (Today shows it small)
export function SignatureMark({ sig, height }: { sig: PrimeSignature; height: number }) {
  if (sig.typed || !sig.strokes.length) return null;
  const w = Math.round(height * SIG_W / SIG_H);
  return (
    <Svg width={w} height={height} viewBox={'0 0 ' + SIG_W + ' ' + SIG_H} preserveAspectRatio="xMidYMid meet" pointerEvents="none" accessibilityLabel="Your signature">
      <Ink strokes={sig.strokes} width={height < 60 ? 4 : 2.4} />
    </Svg>
  );
}

const s = StyleSheet.create({
  pad: {
    borderRadius: R.md, backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
    overflow: 'hidden', justifyContent: 'center',
  },
  placeholder: { position: 'absolute', left: S[4], top: S[3] },
  preview: { height: 120 },
  tapHint: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  under: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: S[2] },
  tiny: { color: C.text3, fontSize: 12 },
  clear: { color: C.gold, fontWeight: '600', fontSize: 14 },
});
