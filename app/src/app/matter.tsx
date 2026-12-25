// One matter (index.html renderMatterDetail): what is happening, its status, where it stands,
// the people and conversations in it, its Actions, one timeline (its own movement, its
// conversations' and its Actions'), and its area and goal.
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useList } from '../data/live';
import * as fb from '../data/firebase';
import { SectionHead, SheetHead } from '../ui/parts';
import { choose } from '../ui/choose';
import { useOpenAction } from '../ui/openAction';
import { ActionList, Chips, Field, Line, LogAdder, Movement, Row, s as cs, stateColor } from '../ui/Comms';
import { C, R, S, T } from '../ui/theme';
import type { Action } from '../core/types';
import type { Goal } from '../core/sheet';
import {
  Conv, MATTER_AREA_LABEL, MATTER_STATUS_LABEL, MatterRec, actionsInOrder, byTimeDesc, convStateLine, convTitle, logPatch, matterEntries, matterStatusPatch,
} from '../core/commsCentre';

export default function MatterSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { today } = useStore();
  const openAction = useOpenAction();
  const [m, setM] = useState<MatterRec | null | undefined>(undefined);
  const [acts, setActs] = useState<Action[]>([]);
  const convs = useList<Conv>('ledger_conversations') as Conv[];
  const goals = useList<Goal>('ledger_priorities') as Goal[];
  const [more, setMore] = useState(false);

  useEffect(() => fb.watchRecord<MatterRec>('ledger_matters', String(id), setM, () => setM(null)), [id]);
  useEffect(() => fb.watchLinkedActions('matterId', String(id), setActs, () => {}), [id]);

  if (m === null) {
    return <View style={s.wrap}><SheetHead title="Matter" onClose={() => router.back()} /><Text style={T.sub}>This matter isn’t here any more.</Text></View>;
  }
  if (!m) return <View style={s.wrap}><SheetHead title="Matter" onClose={() => router.back()} /></View>;
  const cur = m;
  const mine = convs.filter((v) => v.matterId === cur.id).sort(byTimeDesc);
  const now = () => new Date().toISOString();
  const patch = (p: Record<string, unknown>) => fb.patchRecord('ledger_matters', cur.id, { ...p, updatedAt: now() });
  const goal = cur.priorityId ? goals.find((g) => g.id === cur.priorityId) : null;

  async function pickGoal() {
    const list = goals.filter((g) => (g.status || 'active') === 'active' || g.id === cur.priorityId);
    const opts = ['None', ...list.map((g) => g.title || 'Untitled goal')];
    const i = await choose('Supports goal', opts, cur.priorityId ? list.findIndex((g) => g.id === cur.priorityId) + 1 : 0);
    if (i >= 0) patch({ priorityId: i === 0 ? null : list[i - 1].id });
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={cur.title || 'Untitled matter'} sub="Matter" onClose={() => router.back()} />
        <Field value={String(cur.title || '')} onSave={(t) => patch({ title: t.trim() })} label="Matter" placeholder="What is happening? e.g. Pinewood sale" maxLength={120} />
        <View style={{ marginTop: S[4] }}>
          <Chips
            options={Object.keys(MATTER_STATUS_LABEL).map((k) => ({ value: k, label: MATTER_STATUS_LABEL[k] }))} value={cur.status || 'active'}
            onChange={(next) => { if (next !== (cur.status || 'active')) fb.patchRecord('ledger_matters', cur.id, matterStatusPatch(cur, next, now())); }}
          />
        </View>
        <Field value={String(cur.summary || '')} onSave={(t) => patch({ summary: t })} label="Current position" placeholder="Where things stand, in a line or two" multiline maxLength={1000} />

        <SectionHead
          label="People & conversations"
          right={<Pressable onPress={() => router.push({ pathname: '/comms-new', params: { kind: 'conv', matterId: cur.id } })} hitSlop={10} accessibilityRole="button" accessibilityLabel="Add a conversation"><Text style={cs.link}>+ Conversation</Text></Pressable>}
        />
        {mine.length ? (
          <View style={s.box}>
            {mine.map((v) => (
              <Row key={v.id} title={convTitle(v)} aside={convStateLine(v, today)} mark={stateColor(v.attentionState)} dim={v.attentionState === 'closed'}
                onPress={() => router.push({ pathname: '/conversation', params: { id: v.id } })} />
            ))}
          </View>
        ) : <Text style={T.meta}>No conversations yet. Add the people this involves.</Text>}

        <SectionHead
          label="Actions"
          right={<Pressable onPress={() => router.push({ pathname: '/add', params: { pick: '1', matterId: cur.id } })} hitSlop={10} accessibilityRole="button" accessibilityLabel="Add action"><Text style={cs.link}>+ Add action</Text></Pressable>}
        />
        <ActionList list={actionsInOrder(acts)} today={today} empty="No actions yet." onOpen={openAction} />

        <SectionHead label="Recent movement" />
        <LogAdder onAdd={(kind, text) => fb.patchRecord('ledger_matters', cur.id, logPatch(cur, kind, text, now(), {}, false))} />
        <Movement entries={matterEntries(cur, mine, acts)} today={today} empty="Nothing logged yet." />

        <Pressable onPress={() => setMore(!more)} accessibilityRole="button" accessibilityState={{ expanded: more }} style={s.more}>
          <Text style={[T.body, { flex: 1 }]}>Area and goal</Text>
          <Text style={[cs.chev, { transform: [{ rotate: more ? '90deg' : '0deg' }] }]}>›</Text>
        </Pressable>
        {more ? (
          <View style={{ marginTop: S[4] }}>
            <Chips options={Object.keys(MATTER_AREA_LABEL).map((k) => ({ value: k, label: MATTER_AREA_LABEL[k] }))} value={cur.area || 'other'} onChange={(a) => patch({ area: a })} />
            <Line label="Supports goal" value={goal ? goal.title || 'Untitled goal' : 'None'} onPress={pickGoal} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  box: { backgroundColor: C.surface2, borderRadius: R.md, overflow: 'hidden' },
  more: { flexDirection: 'row', alignItems: 'center', minHeight: 52, marginTop: S[6], paddingHorizontal: S[4], borderRadius: R.md, backgroundColor: C.surface2 },
});
