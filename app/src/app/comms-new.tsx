// A new conversation or matter (index.html openNewCommsSheet): a name first, never an empty
// record. A conversation: the matter it's part of, Personal or Business, who has the ball.
// A matter: its area. Either then opens in its own sheet.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useList } from '../data/live';
import { getPref, setPref } from '../data/prefs';
import * as fb from '../data/firebase';
import { Button, SheetHead } from '../ui/parts';
import { choose } from '../ui/choose';
import { Chips, Line, s as cs } from '../ui/Comms';
import { C, R, S } from '../ui/theme';
import { ATTENTION_LABEL, Conv, MATTER_AREA_LABEL, MatterRec, logPatch, newConversation, newMatter } from '../core/commsCentre';

const CAT_KEY = 'commsLastCategory';

export default function CommsNew() {
  const p = useLocalSearchParams<{ kind?: string; matterId?: string; category?: string; sjId?: string; forConv?: string }>();
  const isConv = p.kind !== 'matter';
  const matters = useList<MatterRec>('ledger_matters') as MatterRec[];
  const convs = useList<Conv>('ledger_conversations') as Conv[];
  const [name, setName] = useState('');
  const [matterId, setMatterId] = useState<string>(String(p.matterId || ''));
  const [cat, setCat] = useState<string>(String(p.category || getPref<string>(CAT_KEY) || 'personal'));
  const [state, setState] = useState('needs_me');
  const [area, setArea] = useState('business');
  const open = matters.filter((m) => m.status !== 'closed');
  const matter = matterId ? matters.find((m) => m.id === matterId) : null;

  async function pickMatter() {
    const opts = ['No matter', ...open.map((m) => m.title || 'Untitled matter')];
    const i = await choose('Part of', opts, matterId ? open.findIndex((m) => m.id === matterId) + 1 : 0);
    if (i >= 0) setMatterId(i === 0 ? '' : open[i - 1].id);
  }
  function create() {
    const t = name.trim();
    if (!t) return;
    const now = new Date().toISOString();
    if (isConv) {
      const id = fb.newRecordId('ledger_conversations');
      setPref(CAT_KEY, cat);
      fb.setRecord('ledger_conversations', id, newConversation(id, t.slice(0, 120), { matterId: matterId || null, category: cat, state, sjId: p.sjId ? String(p.sjId) : null }, now) as never);
      if (matter) fb.patchRecord('ledger_matters', matter.id, logPatch(matter, 'note', 'Conversation added: ' + t, now, {}, false));
      router.replace({ pathname: '/conversation', params: { id } });
    } else {
      const id = fb.newRecordId('ledger_matters');
      fb.setRecord('ledger_matters', id, newMatter(id, t.slice(0, 120), area, now) as never);
      // made from a conversation's "Part of": it joins the new matter
      const v = p.forConv ? convs.find((x) => x.id === p.forConv) : null;
      if (v) {
        fb.patchRecord('ledger_conversations', v.id, { matterId: id, updatedAt: now });
        router.back();
      } else router.replace({ pathname: '/matter', params: { id } });
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead
          title={isConv ? 'New conversation' : 'New matter'} sub={isConv ? 'Anyone you’re talking to or waiting on.' : 'The wider thing that is happening.'}
          onClose={() => router.back()}
        />
        <Text style={cs.label}>{isConv ? 'Who is it with?' : 'What is happening?'}</Text>
        <TextInput
          style={s.input} value={name} onChangeText={setName} autoFocus returnKeyType="done" onSubmitEditing={create} maxLength={120}
          placeholder={isConv ? 'e.g. Yusuf, or Nursery office' : 'e.g. Pinewood sale, Nursery place'} placeholderTextColor={C.text3}
          accessibilityLabel={isConv ? 'Who is it with' : 'What is happening'}
        />
        {isConv ? (
          <>
            <Line label="Part of" value={matter ? matter.title || 'Untitled matter' : 'No matter'} onPress={pickMatter} />
            <Text style={[cs.label, { marginTop: S[5] }]}>Category</Text>
            <Chips options={[{ value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }]} value={cat} onChange={setCat} />
            <Text style={[cs.label, { marginTop: S[5] }]}>Who has the ball</Text>
            <Chips options={['needs_me', 'waiting_on_person', 'waiting_on_third_party'].map((k) => ({ value: k, label: ATTENTION_LABEL[k] }))} value={state} onChange={setState} />
          </>
        ) : (
          <>
            <Text style={[cs.label, { marginTop: S[5] }]}>Area</Text>
            <Chips options={Object.keys(MATTER_AREA_LABEL).map((k) => ({ value: k, label: MATTER_AREA_LABEL[k] }))} value={area} onChange={setArea} />
          </>
        )}
        <Button title={isConv ? 'Add conversation' : 'Add matter'} onPress={create} disabled={!name.trim()} style={{ marginTop: S[7] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  input: { minHeight: 52, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 17, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
});
