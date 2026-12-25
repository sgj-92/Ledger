// After an Action in a conversation is done: the conversation logs it, then asks what happens
// next (index.html openNextStepSheet). Waiting on them, waiting on someone else (who?), no
// action, or the matter complete; with an optional follow-up day. "Leave as it is" changes
// nothing more.
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import * as fb from '../data/firebase';
import { Button, Chip, SheetHead } from '../ui/parts';
import { DayPicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import { Conversation, convName, Matter } from '../core/sheet';
import { convDonePatch, convStatePatch, followUpChoices, matterLogPatch, participantNames } from '../core/comms';
import { addDays } from '../core/dates';

export default function NextStep() {
  const { action, conv, title } = useLocalSearchParams<{ action: string; conv: string; title?: string }>();
  const { findAction, today, say } = useStore();
  const a = findAction(String(action));
  const doneTitle = (a && a.title) || String(title || '') || 'Done';
  const [v, setV] = useState<Conversation | null | undefined>(undefined);
  const [m, setM] = useState<Matter | null>(null);
  const [third, setThird] = useState(false);
  const [who, setWho] = useState('');
  const [follow, setFollow] = useState<string | null>(null);
  const logged = useRef(false);

  useEffect(() => fb.watchRecord<Conversation>('ledger_conversations', String(conv), setV, () => setV(null)), [conv]);
  const matterId = v && v.matterId ? String(v.matterId) : '';
  useEffect(() => (matterId ? fb.watchRecord<Matter>('ledger_matters', matterId, setM, () => setM(null)) : undefined), [matterId]);

  // the Action done, on the conversation's movement: once, as soon as it is known
  useEffect(() => {
    if (!v || logged.current) return;
    logged.current = true;
    fb.patchRecord('ledger_conversations', v.id, convDonePatch(v, doneTitle, new Date().toISOString()));
  }, [v, doneTitle]);
  // gone (or never there): nothing to ask
  useEffect(() => { if (v === null) router.back(); }, [v]);

  if (!v) return <View style={s.wrap}><SheetHead title="Done" onClose={() => router.back()} /></View>;
  const name = convName(v);
  const them = participantNames(v).join(' + ') || name;

  function finish() { router.back(); say('Updated ' + name); }
  function setState(next: string, waitingOn: string | null = null) {
    if (!v) return;
    fb.patchRecord('ledger_conversations', v.id, convStatePatch(v, next, waitingOn, follow, new Date().toISOString(), today));
    finish();
  }
  function matterComplete() {
    if (!v || !m) return;
    const nowIso = new Date().toISOString();
    fb.patchRecord('ledger_conversations', v.id, convStatePatch(v, 'closed', null, null, nowIso, today));
    fb.patchRecord('ledger_matters', m.id, matterLogPatch(m, 'state', 'Closed', nowIso, { status: 'closed', closedAt: nowIso }));
    finish();
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Done" sub={doneTitle} onClose={() => router.back()} />
        <Text style={[T.body, { marginBottom: S[4] }]}>What happens next with <Text style={{ fontWeight: '700' }}>{name}</Text>?</Text>

        <Opt title="Waiting on them" sub={them} onPress={() => setState('waiting_on_person')} />
        <Opt title="Waiting on third party" sub="Someone else has to move first" on={third} onPress={() => setThird(true)} />
        {third ? (
          <View style={s.third}>
            <TextInput
              style={s.input} value={who} onChangeText={setWho} placeholder="Who? e.g. Solicitor" placeholderTextColor={C.text3} autoFocus
              accessibilityLabel="Waiting on" returnKeyType="done" onSubmitEditing={() => who.trim() && setState('waiting_on_third_party', who.trim())}
            />
            <Button title="Set" onPress={() => who.trim() && setState('waiting_on_third_party', who.trim())} disabled={!who.trim()} style={{ marginTop: S[3] }} />
          </View>
        ) : null}
        <Opt title="No action" sub="Nothing outstanding either way" onPress={() => setState('no_action')} />
        {m && m.status !== 'closed' ? <Opt title="Matter complete" sub={'Close ' + String(m.title || 'the matter')} onPress={matterComplete} /> : null}

        <Text style={s.label}>Follow up (optional)</Text>
        <View style={s.chips}>
          {followUpChoices(today).map((f) => <Chip key={f.date} title={f.label} on={follow === f.date} onPress={() => setFollow(follow === f.date ? null : f.date)} />)}
        </View>
        <View style={s.pickRow}>
          <Text style={T.sub}>{follow && !followUpChoices(today).some((f) => f.date === follow) ? 'On' : 'Another day'}</Text>
          <DayPicker label="Follow up" value={follow || addDays(today, 1)} onChange={setFollow} />
        </View>

        <Button title="Leave as it is" kind="quiet" onPress={() => router.back()} style={{ marginTop: S[6] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Opt({ title, sub, onPress, on }: { title: string; sub: string; onPress: () => void; on?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.opt, on && { borderColor: C.gold }, pressed && { backgroundColor: C.surface3 }]}>
      <Text style={T.body}>{title}</Text>
      <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>{sub}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  opt: { backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, paddingHorizontal: S[4], paddingVertical: 13, marginBottom: S[2] },
  third: { marginBottom: S[3] },
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: 13, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  pickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S[3], minHeight: 44 },
});
