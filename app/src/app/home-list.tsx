// A standing list at Home (index.html openListSheet): Food shopping and the like. Anyone at
// Home ticks and adds; an admin pins it to the top of Home and renames it, and whoever made it
// removes it.
import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import { Button, SheetHead, Toast } from '../ui/parts';
import { notifyPeople } from '../core/homeShops';
import { Checklist, Opt } from '../ui/Home';
import { C, R, S, T } from '../ui/theme';

export default function HomeListSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { say, notice, clearNotice } = useStore();
  const h = useHome();
  const { watchExtra } = h;
  const [naming, setNaming] = useState<string | null>(null);
  // while a row is dragged, the list and the sheet hold still
  const [dragging, setDragging] = useState(false);
  const nav = useNavigation();
  useEffect(() => { nav.setOptions({ gestureEnabled: !dragging }); }, [nav, dragging]);
  useEffect(() => { watchExtra(String(id)); return () => watchExtra(null); }, [id, watchExtra]);
  const r = h.find(String(id));
  if (!r || r.deletedAt) {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead title="List" onClose={() => router.back()} />
        <Text style={T.sub}>{h.state === 'loading' ? 'Loading…' : 'This list isn’t here any more.'}</Text>
      </ScrollView>
    );
  }
  const mine = r.createdByUid === h.me;
  function rename() {
    const v = String(naming || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    setNaming(null);
    if (r && v && v !== r.text) hd.write(r.id, h.me, { text: v }, 'edited', null, { fromText: String(r.text).slice(0, 280) });
  }
  function remove() {
    if (!r) return;
    Alert.alert('Remove “' + r.text + '”?', 'Everything on it goes too.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { hd.softDelete(r.id, h.me, false); router.back(); say('List removed'); } },
    ]);
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets scrollEnabled={!dragging} contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={r.text} sub={r.pinned ? 'Pinned list' : 'List'} onClose={() => router.back()} />
        {naming !== null ? (
          <TextInput
            style={s.input} value={naming} onChangeText={setNaming} autoFocus selectTextOnFocus maxLength={80} returnKeyType="done"
            onSubmitEditing={rename} onBlur={rename} accessibilityLabel="Name of the list"
          />
        ) : null}
        <Checklist rid={r.id} r={r} title="On the list" addPlaceholder="Add an item — or paste a list" empty="Nothing on it yet." onDragging={setDragging} />
        {r.kind === 'list' && notifyPeople(h.ctx.members, r, h.me).length ? (
          <Button kind="quiet" title="Let people know" style={{ marginTop: S[4] }}
            onPress={() => router.push({ pathname: '/home-list-notify', params: { id: r.id } })} />
        ) : null}
        {h.ctx.admin ? (
          <View style={{ marginTop: S[4] }}>
            <Opt
              title="Pinned to the top of Home" sub="Pinned lists show first, with what’s on them." on={!!r.pinned}
              onPress={() => { hd.setPinned(r.id, !r.pinned); say(r.pinned ? 'Unpinned — it’s under Lists' : 'Pinned to the top of Home'); }}
            />
            <View style={s.card}>
              <Pressable onPress={() => setNaming(r.text)} accessibilityRole="button" style={[s.row, mine && s.line]}>
                <Text style={T.body}>Rename</Text>
              </Pressable>
              {mine ? (
                <Pressable onPress={remove} accessibilityRole="button" style={s.row}>
                  <Text style={[T.body, { color: C.danger }]}>Remove the list</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
      </ScrollView>
      {/* what this sheet's own actions say ("Sent to Abi"), shown here rather than behind it */}
      <Toast msg={notice} onDone={clearNotice} />
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 17, fontWeight: '600', paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  card: { backgroundColor: C.surface2, borderRadius: R.md, marginTop: S[4], overflow: 'hidden' },
  row: { minHeight: 52, justifyContent: 'center', paddingHorizontal: S[4] },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
