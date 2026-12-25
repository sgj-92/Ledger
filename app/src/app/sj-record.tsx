// A client or team member (index.html openSJRecord): their open Actions, the conversations
// linked to them, notes, and Edit details. Live: it follows the record, its Actions and the
// conversations as they change.
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useList } from '../data/live';
import * as fb from '../data/firebase';
import { SectionHead, SheetHead } from '../ui/parts';
import { ActionRow, useTick } from '../ui/ActionRow';
import { choose } from '../ui/choose';
import { Field, Row, s as cs, stateColor } from '../ui/Comms';
import { C, S, T } from '../ui/theme';
import type { Action } from '../core/types';
import type { SJRecord } from '../core/sheet';
import { Conv, MatterRec, convFollowUpDue, convRowSub, convStateLine, convTitle, openFirst, plural, sinceLabel } from '../core/commsCentre';
import { SJ_KIND, SJ_NOTES_MAX, SJKind, sjBits, sjConvsOf, sjDoneRecent, sjLinkCandidates, sjOpenOf } from '../core/sj';

export default function SJRecordSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { today } = useStore();
  const recs = useList<SJRecord>('ledger_sj');
  const convs = useList<Conv>('ledger_conversations') as Conv[];
  const matters = useList<MatterRec>('ledger_matters') as MatterRec[];
  const r = recs.find((x) => x.id === id) || null;
  const kind: SJKind = r && r.kind === 'team' ? 'team' : 'client';
  const [acts, setActs] = useState<Action[]>([]);
  // its Actions, done ones too (for the 30-day count), once the record says which kind it is
  const field = r ? (kind === 'team' ? 'teamId' : 'clientId') : null;
  useEffect(() => {
    if (!field) return;
    return fb.watchLinkedActions(field, String(id), setActs, () => {});
  }, [id, field]);
  const onTick = useTick();

  const open = useMemo(() => (r ? sjOpenOf(r, acts) : []), [r, acts]);
  const linked = useMemo(() => (r ? sjConvsOf(r, convs) : []), [r, convs]);
  const byConv = useMemo(() => {
    const m: Record<string, Action[]> = {};
    acts.forEach((c) => { if (c.conversationId) (m[c.conversationId as string] = m[c.conversationId as string] || []).push(c); });
    return m;
  }, [acts]);

  if (!r) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Smith & Johnson" onClose={() => router.back()} />
        <Text style={T.sub}>{recs.length ? 'This isn’t here any more.' : 'Loading…'}</Text>
      </View>
    );
  }
  const name = r.name || 'Unnamed';
  const who = r.name || 'them';
  const done = sjDoneRecent(r, acts, today);
  const detail = [r.detail || '', done ? plural(done, 'action') + ' done in the last 30 days' : ''].filter(Boolean).join(' · ');

  async function link() {
    if (!r) return;
    const cands = sjLinkCandidates(r, convs, matters);
    const opts = [...cands.map(convTitle), 'New conversation…'];
    const i = await choose(cands.length ? 'Link a conversation' : 'No conversations to link', opts);
    if (i < 0) return;
    if (i === cands.length) { router.push({ pathname: '/comms-new', params: { kind: 'conv', category: 'business', sjId: r.id } }); return; }
    const v = cands[i];
    fb.patchRecord('ledger_conversations', v.id, { sjId: r.id, category: v.category || 'business', updatedAt: new Date().toISOString() });
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={name} sub={[SJ_KIND[kind].one + (r.status === 'archived' ? ' · archived' : ''), detail].filter(Boolean).join(' · ')} onClose={() => router.back()} />

        <SectionHead label="Open actions" value={open.length ? String(open.length) : ''} />
        {open.map((c) => <ActionRow key={c.id} c={c} onTick={onTick} sj={sjBits(c, recs)} full today={today} />)}
        {!open.length ? <Text style={[T.sub, { marginBottom: S[2] }]}>{kind === 'client' ? 'Nothing open for ' + who + '.' : 'Nothing open with ' + who + '.'}</Text> : null}
        <Pressable
          onPress={() => router.push({ pathname: '/add', params: { pick: '1', category: 'work', [kind === 'team' ? 'teamId' : 'clientId']: r.id } })}
          accessibilityRole="button" style={s.link}
        >
          <Text style={cs.link}>{'+ ' + (kind === 'client' ? 'Action for ' : 'Action with ') + who}</Text>
        </Pressable>

        <SectionHead label="Conversations" value={linked.length ? String(linked.length) : ''} />
        <View style={s.card}>
          {linked.map((v) => {
            const due = convFollowUpDue(v, matters, today);
            return (
              <Row
                key={v.id} title={convTitle(v)} sub={convRowSub(v, matters, openFirst(byConv[v.id] || []), false)} mark={stateColor(v.attentionState)}
                aside={convStateLine(v, today)} when={due ? 'Follow-up due' : sinceLabel(v.lastActivityAt, today)} dim={v.attentionState === 'closed'}
                onPress={() => router.push({ pathname: '/conversation', params: { id: v.id } })}
              />
            );
          })}
          {!linked.length ? <Text style={[T.sub, { padding: S[4] }]}>None linked yet.</Text> : null}
        </View>
        <Pressable onPress={link} accessibilityRole="button" style={s.link}><Text style={cs.link}>+ Link a conversation</Text></Pressable>

        <SectionHead label="Notes" />
        <Field
          value={String(r.notes || '')} multiline maxLength={SJ_NOTES_MAX} accessibilityLabel="Notes"
          placeholder={kind === 'client' ? 'Anything worth keeping: how they like to work, key dates…' : 'To raise at your next catch-up…'}
          onSave={(t) => fb.patchRecord('ledger_sj', r.id, { notes: t, updatedAt: new Date().toISOString() })}
        />

        <Pressable
          onPress={() => router.push({ pathname: '/sj-form', params: { kind, id: r.id } })}
          accessibilityRole="button" style={({ pressed }) => [s.edit, pressed && { opacity: 0.6 }]}
        >
          <Text style={[T.body, { flex: 1 }]}>Edit details</Text>
          <Text style={cs.chev}>›</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  card: { backgroundColor: C.surface, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  link: { minHeight: 44, justifyContent: 'center' },
  edit: { flexDirection: 'row', alignItems: 'center', minHeight: 52, marginTop: S[5], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
});
