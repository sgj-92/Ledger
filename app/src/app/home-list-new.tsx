// A new list for everyone at Home (index.html openListNew): its name (or one of the ideas),
// what goes on it, and whether it's pinned to the top of Home. An admin makes it; making one
// tells nobody.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hl from '../data/homeLists';
import { Button, Chip, SheetHead } from '../ui/parts';
import { Label, Opt } from '../ui/Home';
import { C, R, S, T } from '../ui/theme';
import { listLines } from '../core/home';
import { listIdeas, newListDoc } from '../core/homeLists';

export default function HomeListNewSheet() {
  const { say } = useStore();
  const h = useHome();
  const [name, setName] = useState('');
  const [lines, setLines] = useState('');
  const [pinned, setPinned] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ideas = listIdeas(h.lists);
  if (!h.ctx.admin) {
    return (
      <View style={s.wrap}>
        <SheetHead title="New list" onClose={() => router.back()} />
        <Text style={T.sub}>Only an admin at Home makes lists.</Text>
      </View>
    );
  }
  function save() {
    const t = name.replace(/\s+/g, ' ').trim();
    if (!t) { setErr('Give it a name.'); return; }
    setBusy(true); setErr('');
    const id = hl.newListId();
    hl.createList(id, newListDoc(h.homeId, h.me, t, pinned, new Date().toISOString()), h.me, listLines(lines).map((x) => x.slice(0, 200)));
    say(pinned ? 'Pinned to the top of Home' : 'Made — it’s under Lists');
    router.replace({ pathname: '/home-list', params: { id } });
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="New list" sub="For everyone at Home — anyone can tick and add" onClose={() => router.back()} />
        <Label t="Name" />
        <TextInput
          style={s.input} value={name} onChangeText={setName} maxLength={80} placeholder="Food shopping" placeholderTextColor={C.text3}
          autoFocus returnKeyType="next" accessibilityLabel="Name"
        />
        {ideas.length ? (
          <View style={s.chips}>
            {ideas.map((t) => <Chip key={t} title={t} on={name === t} onPress={() => setName(t)} />)}
          </View>
        ) : null}
        <Label t="On it" opt />
        <Text style={[T.meta, { marginTop: -S[1], marginBottom: S[2] }]}>One per line</Text>
        <TextInput
          style={[s.input, s.multi]} value={lines} onChangeText={setLines} multiline maxLength={4000} placeholder={'Milk\nEggs'} placeholderTextColor={C.text3}
          accessibilityLabel="On it, one per line"
        />
        <Opt title="Pin to the top of Home" sub="Pinned lists show first, with what’s on them." on={pinned} onPress={() => setPinned(!pinned)} />
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityRole="alert">{err}</Text> : null}
        <Button title="Make the list" onPress={save} disabled={busy} style={{ marginTop: S[5] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[3] },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  multi: { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' },
});
