// A standing list at Home (index.html openListSheet): Food shopping and the like. Anyone at
// Home ticks and adds; an admin pins it to the top of Home.
import React, { useEffect } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import { SheetHead } from '../ui/parts';
import { Checklist, Opt } from '../ui/Home';
import { S, T } from '../ui/theme';

export default function HomeListSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { say } = useStore();
  const h = useHome();
  const { watchExtra } = h;
  useEffect(() => { watchExtra(String(id)); return () => watchExtra(null); }, [id, watchExtra]);
  const r = h.find(String(id));
  if (!r) {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead title="List" onClose={() => router.back()} />
        <Text style={T.sub}>{h.state === 'loading' ? 'Loading…' : 'This list isn’t here any more.'}</Text>
      </ScrollView>
    );
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={r.text} sub={r.pinned ? 'Pinned list' : 'List'} onClose={() => router.back()} />
        <Checklist rid={r.id} r={r} title="On the list" addPlaceholder="Add an item — or paste a list" empty="Nothing on it yet." />
        {h.ctx.admin ? (
          <Opt
            title="Pin to the top of Home" sub="Pinned lists show first, with what’s on them." on={!!r.pinned}
            onPress={() => { hd.setPinned(r.id, !r.pinned); say(r.pinned ? 'Unpinned — it’s under Lists' : 'Pinned to the top of Home'); }}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({ wrap: { padding: S[5], paddingBottom: S[8] } });
