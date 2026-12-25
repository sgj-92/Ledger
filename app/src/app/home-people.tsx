// People at Home (index.html openHomePeople and openHomeAdd). Only Shaun adds and removes
// people; everyone else sees who is at Home. ?add=1 is Add someone: an account that already
// has its role (set in the Firebase Console), with their name and an optional role at home.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hp from '../data/homePeople';
import { Button, SheetHead } from '../ui/parts';
import { Label, s as hs } from '../ui/Home';
import { C, R, S, T } from '../ui/theme';
import type { Account, PeopleMember } from '../core/homePeople';
import { accountMeta, accountTitle, candidates, canManage, newMember, peopleRows, personMeta, personTitle } from '../core/homePeople';

export default function HomePeopleSheet() {
  const { add } = useLocalSearchParams<{ add?: string }>();
  const h = useHome();
  const [people, setPeople] = useState<PeopleMember[] | null>(null);
  useEffect(() => (h.homeId ? hp.watchPeople(h.homeId, setPeople) : undefined), [h.homeId]);
  const owner = !!h.homeId && h.homeId === h.me;
  if (add && owner) return <AddSomeone people={people || []} />;
  const rows = peopleRows(people || [], owner);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="People at Home" sub={owner ? 'Only you add or remove people.' : undefined} onClose={() => router.back()} />
      {people === null ? <ActivityIndicator color={C.gold} style={{ marginTop: S[6] }} accessibilityLabel="Loading people" /> : (
        <View style={hs.card}>
          {rows.map((m) => {
            const manage = canManage(m, h.me, owner);
            return (
              <Pressable
                key={m.uid} disabled={!manage} accessibilityRole="button" accessibilityLabel={personTitle(m, h.me) + ', ' + personMeta(m)}
                onPress={() => router.push({ pathname: '/home-member', params: { id: m.uid } })}
                style={({ pressed }) => [hs.row, pressed && { backgroundColor: C.surface3 }]}
              >
                <View style={{ flex: 1, opacity: m.status === 'removed' ? 0.55 : 1 }}>
                  <Text style={T.body} numberOfLines={1}>{personTitle(m, h.me)}</Text>
                  <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={2}>{personMeta(m)}</Text>
                </View>
                {manage ? <Text style={s.chev}>›</Text> : null}
              </Pressable>
            );
          })}
        </View>
      )}
      {owner ? (
        <View style={[hs.card, { marginTop: S[4] }]}>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/home-people', params: { add: '1' } })}
            style={({ pressed }) => [hs.row, { borderBottomWidth: 0 }, pressed && { backgroundColor: C.surface3 }]}>
            <Text style={{ color: C.gold, fontSize: 20, width: 22 }}>+</Text>
            <Text style={[T.body, { flex: 1 }]}>Add someone</Text>
            <Text style={s.chev}>›</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

function AddSomeone({ people }: { people: PeopleMember[] }) {
  const { say } = useStore();
  const h = useHome();
  const [list, setList] = useState<Account[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [chosen, setChosen] = useState<Account | null>(null);
  const [name, setName] = useState('');
  const [label, setLabel] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { hp.accounts().then(setList, () => setLoadErr(true)); }, []);
  const cands = list ? candidates(list, people) : [];

  async function save() {
    const r = newMember(h.homeId, h.me, chosen, name, label, new Date().toISOString());
    if (!r.ok) { setErr(r.err); return; }
    setErr(''); setBusy(true);
    try {
      await hp.setMember(chosen!.uid, r.rec);
      router.back();
      say(String(r.rec.displayName) + ' is at Home');
    } catch {
      setBusy(false);
      setErr('Couldn’t add them — check their account has its role, then try again.');
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Add someone" sub="Their account needs its role first: Firebase Console → ledger_users → their Account ID, role: household." onClose={() => router.back()} closeLabel="Back" />
        {loadErr ? <Text style={T.sub}>Couldn’t load accounts — check your connection.</Text>
          : list === null ? <Text style={T.sub}>Looking…</Text>
          : !cands.length ? <Text style={T.sub}>Nobody to add yet. Give their account the household role first.</Text>
          : (
            <View style={hs.card} accessibilityRole="radiogroup">
              {cands.map((u) => {
                const on = !!chosen && chosen.uid === u.uid;
                return (
                  <Pressable
                    key={u.uid} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    onPress={() => { setChosen(u); setName(u.displayName || ''); setErr(''); }}
                    style={({ pressed }) => [hs.row, on && { backgroundColor: C.surface3 }, pressed && { opacity: 0.7 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={T.body} numberOfLines={1}>{accountTitle(u)}</Text>
                      <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>{accountMeta(u)}</Text>
                    </View>
                    {on ? <Text style={{ color: C.gold, fontSize: 18 }}>✓</Text> : null}
                  </Pressable>
                );
              })}
            </View>
          )}
        {chosen ? (
          <View>
            <Label t="Their name" />
            <TextInput style={s.input} value={name} onChangeText={(t) => { setName(t); setErr(''); }} maxLength={40} autoFocus accessibilityLabel="Their name" placeholderTextColor={C.text3} />
            <Label t="Role at home" opt />
            <TextInput style={s.input} value={label} onChangeText={setLabel} maxLength={40} placeholder="e.g. Nanny" accessibilityLabel="Role at home" placeholderTextColor={C.text3} />
            {err ? <Text style={s.err} accessibilityLiveRegion="assertive">{err}</Text> : null}
            <Button title={busy ? 'Adding…' : 'Add to Home'} onPress={save} disabled={busy} style={{ marginTop: S[5] }} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  chev: { color: C.text3, fontSize: 20 },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  err: { color: C.danger, marginTop: S[3] },
});
