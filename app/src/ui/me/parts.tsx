// What Me's three views and their sheets share: the header (kicker, title, line, ‹ ›), a card,
// a recorded session's row (renderSessionItem) and where tapping it goes, a dot, a link.
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { router } from 'expo-router';

import { C, R, S, T } from '../theme';
import { Sess, TRAINING_TYPES, TYPE_COLOR, TYPE_LABEL, sessionDetailText } from '../../core/me';
import { hhmm } from '../../core/dates';

export function MeHeader({ kicker, title, line, onPrev, onNext, prevLabel, nextLabel, switcher }: {
  kicker: string; title: string; line?: string; onPrev?: () => void; onNext?: () => void; prevLabel?: string; nextLabel?: string; switcher: React.ReactNode;
}) {
  return (
    <View style={{ marginBottom: S[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Text style={[T.label, { color: C.gold, marginTop: S[3] }]}>{kicker}</Text>
          <Text style={[T.title, { marginTop: 2 }]} accessibilityRole="header">{title}</Text>
          {line ? <Text style={[T.sub, { marginTop: 2 }]}>{line}</Text> : null}
        </View>
        {onPrev ? <Arrow label={prevLabel || 'Previous'} glyph="‹" onPress={onPrev} /> : null}
        {onNext ? <Arrow label={nextLabel || 'Next'} glyph="›" onPress={onNext} /> : null}
      </View>
      {switcher}
    </View>
  );
}
function Arrow({ label, glyph, onPress }: { label: string; glyph: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => [ms.arrow, pressed && { opacity: 0.6 }]}>
      <Text style={{ color: C.text2, fontSize: 28, lineHeight: 30 }}>{glyph}</Text>
    </Pressable>
  );
}

export function Card({ children, style, onPress, label }: { children: React.ReactNode; style?: ViewStyle | (ViewStyle | null | false)[]; onPress?: () => void; label?: string }) {
  if (!onPress) return <View style={[ms.card, style as ViewStyle]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [ms.card, style as ViewStyle, pressed && { opacity: 0.8 }]}>
      {children}
    </Pressable>
  );
}

export const Dot = ({ color, size = 8 }: { color: string; size?: number }) => <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;

export function LinkText({ title, onPress, style }: { title: string; onPress: () => void; style?: ViewStyle }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={6} style={[{ minHeight: 36, justifyContent: 'center' }, style]}>
      <Text style={{ color: C.gold, fontSize: 15, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

// a recorded session opens its own form; any other kind shows what was recorded
export function openSession(s: Sess, today: string): void {
  if (s.type === 'weight') router.push({ pathname: '/weigh-in', params: { date: s.date } });
  else if (s.type === 'steps') router.push({ pathname: '/steps', params: { date: s.date } });
  else if (TRAINING_TYPES.includes(s.type)) router.push({ pathname: '/training', params: { type: s.type, date: s.date, id: s.id } });
  else if (s.type === 'photo') router.push(s.date === today ? '/body-photo' : { pathname: '/body-photo', params: { date: s.date } });
  else if (s.type === 'nutrition') router.push({ pathname: '/nutrition', params: { date: s.date } });
  else if (s.type === 'symptom' || s.type === 'gluten') router.push({ pathname: '/symptom', params: { id: s.id } });
  else Alert.alert(TYPE_LABEL[s.type] || s.type, sessionDetailText(s) || 'Recorded on ' + s.date);
}

export function SessionRow({ s, all, today, onPress }: { s: Sess; all?: Sess[]; today: string; onPress?: () => void }) {
  const label = TYPE_LABEL[s.type] || s.type;
  const time = hhmm(s.activityTime);
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress || (() => openSession(s, today))}
      style={({ pressed }) => [ms.row, pressed && { backgroundColor: C.surface2 }]}
    >
      <View style={[ms.icon, { backgroundColor: (TYPE_COLOR[s.type] || C.text3) + '33' }]}><Dot color={TYPE_COLOR[s.type] || C.text3} size={10} /></View>
      <View style={{ flex: 1 }}>
        <Text style={T.body}>{label}</Text>
        <Text style={T.meta} numberOfLines={2}>{sessionDetailText(s, all || [])}</Text>
      </View>
      {time ? <Text style={T.meta}>{time}</Text> : null}
      <Text style={ms.chev}>›</Text>
    </Pressable>
  );
}

// Week / Month / Quarter / Year and the like
export function Segments<K extends string>({ items, value, onChange }: { items: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={ms.seg} accessibilityRole="tablist">
      {items.map((x) => (
        <Pressable key={x.key} accessibilityRole="tab" accessibilityState={{ selected: value === x.key }} onPress={() => onChange(x.key)} style={[ms.segBtn, value === x.key && ms.segOn]}>
          <Text style={[ms.segText, value === x.key && { color: C.text }]}>{x.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export const ms = StyleSheet.create({
  scroll: { paddingHorizontal: S[4], paddingBottom: 120 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.surface, borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, padding: S[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, paddingVertical: S[2] },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  chev: { color: C.text3, fontSize: 20, marginLeft: S[1] },
  seg: { flexDirection: 'row', backgroundColor: C.surface2, borderRadius: 10, padding: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  segBtn: { flex: 1, minHeight: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.surface3 },
  segText: { fontSize: 13, fontWeight: '600', color: C.text3 },
  stat: { flex: 1 },
  statN: { fontSize: 26, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] },
  empty: { ...T.sub, paddingVertical: S[3] } as object,
});
