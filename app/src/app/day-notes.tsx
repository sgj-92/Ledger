// Day notes (index.html openDayNotesSheet): the day's thoughts and context, autosaved as you
// type onto the day's plan record (`dayNotes`); Done, Close or swiping away saves what's left.
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import type { Plan } from '../core/types';
import { DAY_NOTES_PLACEHOLDER, dayNotesOf } from '../core/dayNotes';
import { shortDayLabel } from '../core/challenges';
import { Button, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';

export default function DayNotes() {
  const p = useLocalSearchParams<{ date?: string }>();
  const { today } = useStore();
  const date = p.date ? String(p.date) : today;
  const [plan, setPlan] = useState<Plan | null | undefined>(undefined);
  const [text, setText] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const live = useRef<{ plan: Plan | null | undefined; text: string | null; savedText: string | null; timer: ReturnType<typeof setTimeout> | null }>({ plan: undefined, text: null, savedText: null, timer: null });

  useEffect(() => fb.watchPlan(date, (pl) => { setPlan(pl); live.current.plan = pl; }, () => setPlan(null)), [date]);
  const stored = dayNotesOf(plan);
  const v = text != null ? text : stored;

  // what was last written from here, so a save only goes when the text has moved on
  function flush(): Promise<void> {
    const L = live.current;
    if (L.timer) { clearTimeout(L.timer); L.timer = null; }
    if (L.text == null || L.plan === undefined) return Promise.resolve();
    const base = L.savedText != null ? L.savedText : dayNotesOf(L.plan);
    if (L.text === base) return Promise.resolve();
    L.savedText = L.text;
    return fb.setPlanField(date, L.plan || null, 'dayNotes', L.text).then(() => setSaved(true)).catch(() => {});
  }
  // leaving the sheet any way saves what's left
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => { flushRef.current(); }, []);

  function onChange(t: string) {
    setText(t); setSaved(false);
    live.current.text = t;
    if (live.current.timer) clearTimeout(live.current.timer);
    live.current.timer = setTimeout(() => { flush(); }, 600);
  }
  const close = () => { flush(); router.back(); };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Day notes" sub={shortDayLabel(date) + ' · thoughts and context'} onClose={close} />
        <TextInput
          style={s.input} value={v} onChangeText={onChange} multiline editable={plan !== undefined}
          placeholder={DAY_NOTES_PLACEHOLDER} placeholderTextColor={C.text3} accessibilityLabel="Day notes"
          autoFocus={plan !== undefined && !stored}
        />
        <Text style={[T.meta, { marginTop: S[2], minHeight: 18 }]} accessibilityLiveRegion="polite">{saved ? 'Saved' : ''}</Text>
        <Button title="Done" onPress={close} style={{ marginTop: S[5] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  input: { marginTop: S[5], backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, lineHeight: 22, paddingHorizontal: S[4], paddingVertical: 12, minHeight: 220, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, textAlignVertical: 'top' },
});
