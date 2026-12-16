// "What will you commit to today?" (core/minimum.ts): each area from its Settings default (empty
// if none), changed or cleared for today, plus one free line. Commit makes the day a minimum day
// with these texts; while it's on, it renames, adds or removes the day's minimum Actions (a ticked
// one stays). Its own sheet from Today (app/minimum.tsx); in place inside Morning Prime, so Prime
// never has a second sheet stacked on it.
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useMinimumDay } from '../data/minimum';
import { useStore } from '../data/store';
import { MINIMUM_TEXT_MAX, MinimumArea, MinimumItems, minimumStepAreas } from '../core/minimum';
import { Button } from './parts';
import { C, S, T } from './theme';

const AREAS = minimumStepAreas();

export function MinimumStep({ by, onDone, onCancel }: { by: 'prime' | 'today'; onDone: () => void; onCancel?: () => void }) {
  const { say } = useStore();
  const md = useMinimumDay();
  const [v, setV] = useState<Record<MinimumArea, string>>(() => ({ ...md.draft }));
  const [busy, setBusy] = useState(false);
  const any = AREAS.some((a) => (v[a.key] || '').trim());

  async function commit() {
    if (!any || busy) return;
    setBusy(true);
    const items: MinimumItems = {};
    AREAS.forEach((a) => { const t = (v[a.key] || '').trim(); if (t) items[a.key] = t; });
    const was = md.on;
    try {
      await md.commit(items, by);
      onDone();
      say(was ? 'Today’s minimum changed' : 'Minimum day · one is enough');
    } catch {
      setBusy(false);
      say('Couldn’t save that. Try again.');
    }
  }

  return (
    <View>
      {AREAS.map((a) => (
        <View key={a.key} style={s.field}>
          <Text style={s.label}>{a.label}</Text>
          <TextInput
            value={v[a.key]} onChangeText={(t) => setV((o) => ({ ...o, [a.key]: t }))} placeholder={a.placeholder} placeholderTextColor={C.text3}
            maxLength={MINIMUM_TEXT_MAX} returnKeyType="done" accessibilityLabel={'Today’s minimum for ' + a.label} style={s.input}
          />
        </View>
      ))}
      <Text style={[T.meta, { marginTop: S[3] }]}>
        {md.on ? 'A ticked one stays as it is. Your Settings defaults don’t change.' : 'Leave an area empty to skip it today. Your Settings defaults don’t change.'}
      </Text>
      <Button title={busy ? 'Saving…' : 'Commit'} onPress={commit} disabled={!any || busy} style={{ marginTop: S[6] }} />
      {onCancel ? <Button title="Cancel" kind="quiet" onPress={onCancel} style={{ marginTop: S[2] }} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  field: { marginTop: S[4] },
  label: { ...T.label, marginBottom: S[2] } as object,
  input: { color: C.text, fontSize: 16, minHeight: 44, paddingHorizontal: S[3], borderRadius: 10, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg },
});
