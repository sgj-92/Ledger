// Keep in touch (index.html openPersonSheet): a name, how often, Personal or Business, a note,
// and the conversations that count as speaking to them (the link lives on the conversation).
// For someone already here: Spoke today, Pause, and Stop keeping in touch.
import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useList } from '../data/live';
import * as fb from '../data/firebase';
import { Button, SheetHead } from '../ui/parts';
import { choose } from '../ui/choose';
import { Chips, s as cs } from '../ui/Comms';
import { C, R, S, T } from '../ui/theme';
import { Conv, PEOPLE_RHYTHMS, Person, byTimeDesc, convTitle, participantsText, personConvs, personRhythm, personState, personWhen, plural, spokeToday } from '../core/commsCentre';

export default function PersonSheet() {
  const { id, category } = useLocalSearchParams<{ id?: string; category?: string }>();
  const { today, say } = useStore();
  const people = useList<Person>('ledger_people') as Person[];
  const convs = useList<Conv>('ledger_conversations') as Conv[];
  const existing = id ? people.find((p) => p.id === id) || null : null;
  const p: Person = existing || { id: '' };
  const [name, setName] = useState<string | null>(null);
  const [every, setEvery] = useState<number | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [linked, setLinked] = useState<string[] | null>(null);
  // what's shown: what's been changed here, else the record as it is
  const nameV = name ?? String(p.name || '');
  const everyV = every ?? personRhythm(p);
  const catV = cat ?? (p.category || String(category || '') || 'personal');
  const noteV = note ?? String(p.note || '');
  const linkedV = useMemo(() => linked ?? (existing ? personConvs(existing, convs).map((v) => v.id) : []), [linked, existing, convs]);
  const st = existing ? personState(existing, convs, today) : null;

  if (id && !existing && people.length) {
    return <View style={s.wrap}><SheetHead title="Keep in touch" onClose={() => router.back()} /><Text style={T.sub}>This person isn’t here any more.</Text></View>;
  }

  async function link() {
    const n = nameV.trim().toLowerCase();
    const cands = convs.filter((v) => !linkedV.includes(v.id) && (!v.personId || v.personId === p.id)).sort((a, b) => {
      const ma = n && (convTitle(a) + ' ' + participantsText(a)).toLowerCase().includes(n) ? 0 : 1;
      const mb = n && (convTitle(b) + ' ' + participantsText(b)).toLowerCase().includes(n) ? 0 : 1;
      return (ma - mb) || byTimeDesc(a, b);
    }).slice(0, 30);
    if (!cands.length) { say('No other conversations to link'); return; }
    const i = await choose('Link a conversation', cands.map(convTitle));
    if (i >= 0) setLinked([...linkedV, cands[i].id]);
  }
  function save() {
    const nm = nameV.trim();
    if (!nm) return;
    const now = new Date().toISOString();
    const pid = existing ? existing.id : fb.newRecordId('ledger_people');
    const fields = { name: nm.slice(0, 80), everyDays: everyV, category: catV, note: noteV.trim() || null, updatedAt: now };
    if (existing) fb.patchRecord('ledger_people', pid, fields);
    else fb.setRecord('ledger_people', pid, { ...fields, spoke: [], createdAt: now });
    // the links live on the conversations
    convs.forEach((v) => {
      const want = linkedV.includes(v.id);
      if (want && v.personId !== pid) fb.patchRecord('ledger_conversations', v.id, { personId: pid, updatedAt: now });
      else if (!want && v.personId === pid) fb.patchRecord('ledger_conversations', v.id, { personId: null, updatedAt: now });
    });
    router.back();
  }
  function spoke() {
    if (!existing) return;
    fb.patchRecord('ledger_people', existing.id, { spoke: spokeToday(existing, today), updatedAt: new Date().toISOString() });
    router.back();
    say('Spoke to ' + (existing.name || 'them') + ' today');
  }
  function pause() {
    if (!existing) return;
    fb.patchRecord('ledger_people', existing.id, { paused: !existing.paused, updatedAt: new Date().toISOString() });
    router.back();
  }
  function remove() {
    if (!existing) return;
    Alert.alert('Stop keeping in touch with ' + (existing.name || 'them') + '?', 'Their conversations stay; only the reminder goes.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Stop keeping in touch', style: 'destructive', onPress: () => { fb.deleteRecord('ledger_people', existing.id); router.back(); } },
    ]);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead
          title={existing ? 'Keep in touch' : 'Add a person'}
          sub={st && existing ? personWhen(st) + (existing.paused ? ' · paused' : st.due ? ' · time to check in' : ' · next in ' + plural(st.left, 'day')) : 'Someone to check in with, and how often.'}
          onClose={() => router.back()}
        />
        <Text style={cs.label}>Name</Text>
        <TextInput
          style={s.input} value={nameV} onChangeText={setName} maxLength={80} placeholder="e.g. Clem" placeholderTextColor={C.text3}
          autoFocus={!existing} accessibilityLabel="Name"
        />
        <Text style={[cs.label, { marginTop: S[5] }]}>Check in</Text>
        <Chips options={PEOPLE_RHYTHMS.map((r) => ({ value: String(r.d), label: r.label }))} value={String(everyV)} onChange={(v) => setEvery(Number(v))} />
        <Text style={[cs.label, { marginTop: S[5] }]}>Category</Text>
        <Chips options={[{ value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }]} value={catV} onChange={setCat} />
        <Text style={[cs.label, { marginTop: S[5] }]}>Note (optional)</Text>
        <TextInput
          style={[s.input, { minHeight: 72, paddingTop: 12, textAlignVertical: 'top' }]} value={noteV} onChangeText={setNote} multiline maxLength={500}
          placeholder="Kids’ names, what you last talked about…" placeholderTextColor={C.text3} accessibilityLabel="Note"
        />

        <Text style={[cs.label, { marginTop: S[5] }]}>Conversations</Text>
        {!linkedV.length ? <Text style={T.meta}>Link a conversation and its calls and messages count as speaking to them.</Text> : null}
        {linkedV.map((cid) => {
          const v = convs.find((x) => x.id === cid);
          if (!v) return null;
          return (
            <View key={cid} style={s.conv}>
              <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>{convTitle(v) + (v.attentionState === 'closed' ? ' · closed' : '')}</Text>
              <Pressable onPress={() => setLinked(linkedV.filter((x) => x !== cid))} accessibilityRole="button" accessibilityLabel={'Unlink ' + convTitle(v)} hitSlop={8}>
                <Text style={cs.link}>Unlink</Text>
              </Pressable>
            </View>
          );
        })}
        <Pressable onPress={link} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}><Text style={cs.link}>+ Link a conversation</Text></Pressable>

        <Button title={existing ? 'Save' : 'Add'} onPress={save} disabled={!nameV.trim()} style={{ marginTop: S[6] }} />
        {existing ? (
          <>
            {!existing.paused ? <Button title="Spoke today" kind="quiet" onPress={spoke} style={{ marginTop: S[3] }} /> : null}
            <Button title={existing.paused ? 'Start checking in again' : 'Pause'} kind="quiet" onPress={pause} style={{ marginTop: S[3] }} />
            <Button title="Stop keeping in touch" kind="danger" onPress={remove} style={{ marginTop: S[4] }} />
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  input: { minHeight: 50, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  conv: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
