// The small pieces every screen shares: the completion circle, section headers, buttons,
// chips, the sheet header and the toast. One shape each, as in the web app.
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { C, R, S, T } from './theme';

export function Check({ size = 14, color = C.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// The completion control: a 26pt circle in a 44pt target, gold and filled once done
export function Tick({ done, onPress, label, disabled }: { done: boolean; onPress: () => void; label: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, disabled: !!disabled }}
      accessibilityLabel={label}
      hitSlop={9}
      disabled={disabled}
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(); }}
      style={({ pressed }) => [st.tick, done && st.tickOn, pressed && { opacity: 0.6 }, disabled && { opacity: 0.45 }]}
    >
      {done ? <Check /> : null}
    </Pressable>
  );
}

export function SectionHead({ label, value, right }: { label: string; value?: string; right?: React.ReactNode }) {
  return (
    <View style={st.secHead}>
      <Text style={T.label}>{label}</Text>
      <View style={st.rule} />
      {value ? <Text style={T.meta}>{value}</Text> : null}
      {right}
    </View>
  );
}

export function Button({ title, onPress, kind = 'primary', disabled, style }: {
  title: string; onPress: () => void; kind?: 'primary' | 'quiet' | 'link' | 'danger'; disabled?: boolean; style?: ViewStyle;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [st.btn, st[kind], pressed && { opacity: 0.75 }, disabled && { opacity: 0.4 }, style]}
    >
      <Text style={[st.btnText, kind === 'primary' ? { color: C.ink } : kind === 'danger' ? { color: C.danger } : kind === 'link' ? { color: C.gold } : { color: C.text }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => [st.chip, on && st.chipOn, pressed && { opacity: 0.7 }]}
    >
      <Text style={[st.chipText, on && { color: C.ink }]}>{title}</Text>
    </Pressable>
  );
}

export function SheetHead({ title, sub, onClose, closeLabel = 'Close' }: { title: string; sub?: string; onClose: () => void; closeLabel?: string }) {
  return (
    <View style={st.sheetHead}>
      <View style={st.handle} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={T.h2}>{title}</Text>
          {sub ? <Text style={[T.sub, { marginTop: 4 }]}>{sub}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12} style={st.close}>
          <Text style={{ color: C.gold, fontSize: 16, fontWeight: '600' }}>{closeLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export interface ToastMsg { text: string; undo?: () => void; key: number }

// aboveTabs: on a tab's screen the tab bar floats over the bottom of it, so the toast sits
// above the bar (its height plus the home indicator's)
export function Toast({ msg, onDone, aboveTabs }: { msg: ToastMsg | null; onDone: () => void; aboveTabs?: boolean }) {
  const a = useRef(new Animated.Value(0)).current;
  const inset = useSafeAreaInsets();
  useEffect(() => {
    if (!msg) return;
    Animated.timing(a, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const t = setTimeout(() => {
      Animated.timing(a, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => onDone());
    }, 3000);
    return () => clearTimeout(t);
  }, [msg, a, onDone]);
  if (!msg) return null;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[st.toast, aboveTabs ? { bottom: inset.bottom + 64 } : null, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}
    >
      <Text style={{ color: C.text, flex: 1, fontSize: 15 }} numberOfLines={2}>{msg.text}</Text>
      {msg.undo ? (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { msg.undo!(); onDone(); }}>
          <Text style={{ color: C.gold, fontWeight: '700', fontSize: 15 }}>Undo</Text>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={12} onPress={onDone} style={{ paddingLeft: 4 }}>
        <Text style={{ color: C.text3, fontSize: 17, fontWeight: '600' }}>✕</Text>
      </Pressable>
    </Animated.View>
  );
}

export const st = StyleSheet.create({
  tick: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.6, borderColor: C.text3, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: C.gold, borderColor: C.gold },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: S[3], marginTop: S[6], marginBottom: S[3] },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: C.line2 },
  btn: { minHeight: 50, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S[5] },
  primary: { backgroundColor: C.gold },
  quiet: { backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  link: { backgroundColor: 'transparent', minHeight: 44 },
  danger: { backgroundColor: 'transparent', minHeight: 44 },
  btnText: { fontSize: 16, fontWeight: '600' },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold, borderColor: C.gold },
  chipText: { color: C.text, fontSize: 14, fontWeight: '500' },
  sheetHead: { paddingTop: S[2], paddingBottom: S[4] },
  handle: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: C.line2, marginBottom: S[4] },
  close: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'flex-start', paddingTop: 4 },
  toast: {
    position: 'absolute', left: S[4], right: S[4], bottom: S[6], flexDirection: 'row', alignItems: 'center', gap: S[4],
    backgroundColor: C.surface3, borderRadius: R.md, paddingHorizontal: S[4], minHeight: 52,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
    shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 10 },
  },
});
