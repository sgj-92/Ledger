// "Let people know" on a standing list (2026-12-16, Shaun): after their checks, whoever has the
// list open tells the people they tick that it's updated, with what's left by shop and an
// optional note. Nothing goes out unless they send it. Their last choice is kept on this phone.
// The server sends it, to those still at Home who can see the list (functions/push.js).
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import { notifyList } from '../data/homeShops';
import { getPref, setPref } from '../data/prefs';
import type { HomeItem } from '../core/home';
import { joinNames, listSummary, NOTIFY_PICK_KEY, notifyPeople, startPick } from '../core/homeShops';
import { Button, SheetHead } from '../ui/parts';
import { Opt } from '../ui/Home';
import { C, R, S, T } from '../ui/theme';

export default function HomeListNotify() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { say } = useStore();
  const h = useHome();
  const r = h.find(String(id));
  const [items, setItems] = useState<HomeItem[]>([]);
  useEffect(() => hd.watchItems(String(id), setItems), [id]);
  const people = useMemo(() => (r ? notifyPeople(h.ctx.members, r, h.me) : []), [r, h.ctx.members, h.me]);
  const [pick, setPick] = useState<string[] | null>(null);
  useEffect(() => {
    if (pick === null && people.length) setPick(startPick(people.map((p) => p.uid), getPref<string[]>(NOTIFY_PICK_KEY)));
  }, [people, pick]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (!r || r.deletedAt) {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead title="Let people know" onClose={() => router.back()} />
        <Text style={T.sub}>This list isn’t here any more.</Text>
      </ScrollView>
    );
  }
  const chosen = (pick || []).filter((u) => people.some((p) => p.uid === u));
  const toggle = (u: string) => setPick(chosen.includes(u) ? chosen.filter((x) => x !== u) : [...chosen, u]);

  async function send() {
    if (!r || !chosen.length || busy) return;
    setBusy(true);
    try {
      await notifyList(r.id, h.me, chosen, note);
      setPref(NOTIFY_PICK_KEY, chosen);
      say('Sent to ' + joinNames(people.filter((p) => chosen.includes(p.uid)).map((p) => p.name)));
      router.back();
    } catch {
      setBusy(false);
      say('Couldn’t send — check your connection.');
    }
  }

  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <SheetHead title="Let people know" sub={r.text + ' · ' + listSummary(items).text} onClose={() => router.back()} closeLabel="Cancel" />
      {people.length ? (
        <>
          <Text style={T.label}>Tell</Text>
          {people.map((p) => <Opt key={p.uid} title={p.name} on={chosen.includes(p.uid)} onPress={() => toggle(p.uid)} />)}
          <TextInput
            style={s.input} value={note} onChangeText={setNote} maxLength={200} placeholder="Add a note (optional)" placeholderTextColor={C.text3}
            returnKeyType="send" onSubmitEditing={send} accessibilityLabel="Add a note (optional)"
          />
          <Button title="Send" onPress={send} disabled={!chosen.length || busy} style={{ marginTop: S[4] }} />
          <Text style={[T.meta, { marginTop: S[3] }]}>They get a notification with what’s left to buy, by shop.</Text>
        </>
      ) : <Text style={T.sub}>Nobody else at Home can see this list.</Text>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  input: { minHeight: 48, marginTop: S[4], backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
});
