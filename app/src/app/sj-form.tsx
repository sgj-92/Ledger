// Add a client, add someone to the team, or edit one's details (index.html openSJForm). Add or
// Save opens their page; Archive or Restore happens at once and goes back to the tab.
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useList } from '../data/live';
import * as fb from '../data/firebase';
import { Button, SheetHead } from '../ui/parts';
import { s as cs } from '../ui/Comms';
import { C, R, S } from '../ui/theme';
import type { SJRecord } from '../core/sheet';
import { SJ_DETAIL_MAX, SJ_KIND, SJ_NAME_MAX, SJKind, newSJ, sjDetailsPatch } from '../core/sj';

export default function SJFormSheet() {
  const p = useLocalSearchParams<{ kind?: string; id?: string }>();
  const { say } = useStore();
  const recs = useList<SJRecord>('ledger_sj');
  const existing = p.id ? recs.find((r) => r.id === p.id) || null : null;
  const kind: SJKind = (existing ? existing.kind : p.kind) === 'team' ? 'team' : 'client';
  const k = SJ_KIND[kind];
  const [name, setName] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const nameRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const nameV = name ?? String((existing && existing.name) || '');
  const detailV = detail ?? String((existing && existing.detail) || '');

  function save() {
    if (p.id && !existing) return;
    if (!nameV.trim()) { nameRef.current?.focus(); return; }
    const now = new Date().toISOString();
    if (existing) {
      fb.patchRecord('ledger_sj', existing.id, sjDetailsPatch(nameV, detailV, now));
      router.back();
      return;
    }
    const id = fb.newRecordId('ledger_sj');
    fb.setRecord('ledger_sj', id, newSJ(kind, nameV, detailV, now) as Record<string, unknown>);
    router.replace({ pathname: '/sj-record', params: { id } });
  }
  function archive() {
    if (!existing) return;
    const was = existing.status === 'archived';
    fb.patchRecord('ledger_sj', existing.id, { status: was ? 'active' : 'archived', updatedAt: new Date().toISOString() });
    say(was ? 'Restored' : 'Archived — its actions and conversations stay');
    router.dismissAll();
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead
          title={existing ? 'Edit details' : kind === 'client' ? 'Add a client' : 'Add to the team'}
          sub={existing ? undefined : kind === 'client' ? 'Their actions, conversations and notes, together.' : 'Someone you work with — they don’t sign in.'}
          onClose={() => router.back()}
        />
        <Text style={cs.label}>Name</Text>
        <TextInput
          ref={nameRef} style={s.input} value={nameV} onChangeText={setName} maxLength={SJ_NAME_MAX} placeholder={k.namePh} placeholderTextColor={C.text3}
          autoFocus={!existing} returnKeyType="done" onSubmitEditing={save} accessibilityLabel="Name"
        />
        <Text style={[cs.label, { marginTop: S[5] }]}>{k.detail + ' (optional)'}</Text>
        <TextInput
          style={s.input} value={detailV} onChangeText={setDetail} maxLength={SJ_DETAIL_MAX} placeholder={k.detailPh} placeholderTextColor={C.text3}
          returnKeyType="done" onSubmitEditing={save} accessibilityLabel={k.detail}
        />
        <Button title={existing ? 'Save' : 'Add'} onPress={save} style={{ marginTop: S[6] }} />
        {existing ? <Button title={existing.status === 'archived' ? 'Restore' : 'Archive'} kind="danger" onPress={archive} style={{ marginTop: S[4] }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  input: { minHeight: 50, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
});
