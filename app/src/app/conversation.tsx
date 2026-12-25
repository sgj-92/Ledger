// One conversation (index.html renderConvDetail): who it's with, Personal or Business, who has
// the ball (one tap, recorded as movement), who it's waiting on, a follow-up day, the matter
// it's part of, S&J for business, where it stands, its Actions, its movement, and the rest
// (people, channel, notes, keep in touch with). Every change is saved as it's made.
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useList } from '../data/live';
import * as fb from '../data/firebase';
import { Button, Chip, SectionHead, SheetHead } from '../ui/parts';
import { DayPicker } from '../ui/Pickers';
import { choose } from '../ui/choose';
import { useOpenAction } from '../ui/openAction';
import { ActionList, Chips, Field, Line, LogAdder, Movement, cap, s as cs } from '../ui/Comms';
import { C, R, S, T } from '../ui/theme';
import type { Action } from '../core/types';
import { convStatePatch, followUpChoices } from '../core/comms';
import { SJRecord, sjList } from '../core/sheet';
import {
  ATTENTION_LABEL, ATTENTION_ORDER, CHANNEL_LABEL, CONV_CATEGORY_LABEL, Conv, MatterRec, Person, actionsInOrder, convEntries, convIsWaiting, convTitle,
  friendlyDay, logPatch, parseParticipants, participantsText,
} from '../core/commsCentre';
import { addDays } from '../core/dates';

export default function ConversationSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { today, say } = useStore();
  const openAction = useOpenAction();
  const [v, setV] = useState<Conv | null | undefined>(undefined);
  const [acts, setActs] = useState<Action[]>([]);
  const matters = useList<MatterRec>('ledger_matters') as MatterRec[];
  const people = useList<Person>('ledger_people') as Person[];
  const sj = useList<SJRecord>('ledger_sj') as SJRecord[];
  const [more, setMore] = useState(false);

  useEffect(() => fb.watchRecord<Conv>('ledger_conversations', String(id), setV, () => setV(null)), [id]);
  useEffect(() => fb.watchLinkedActions('conversationId', String(id), setActs, () => {}), [id]);
  const vid = v ? v.id : null;
  useEffect(() => { if (v && (v.notes || participantsText(v))) setMore(true); }, [vid]);

  if (v === null) {
    return <View style={s.wrap}><SheetHead title="Conversation" onClose={() => router.back()} /><Text style={T.sub}>This conversation isn’t here any more.</Text></View>;
  }
  if (!v) return <View style={s.wrap}><SheetHead title="Conversation" onClose={() => router.back()} /></View>;
  const cur = v;
  const st = cur.attentionState || 'needs_me';
  const m = cur.matterId ? matters.find((x) => x.id === cur.matterId) : null;
  const now = () => new Date().toISOString();
  const patch = (p: Record<string, unknown>) => fb.patchRecord('ledger_conversations', cur.id, { ...p, updatedAt: now() });

  function setState(next: string) {
    if (next === st) return;
    fb.patchRecord('ledger_conversations', cur.id, convStatePatch(cur, next, null, null, now(), today));
    if (next === 'closed') say('Conversation closed · under All → Closed');
  }
  function setCategory(next: string) {
    if (cur.category === next) return;
    fb.patchRecord('ledger_conversations', cur.id, logPatch(cur, 'note', 'Category: ' + CONV_CATEGORY_LABEL[next], now(), { category: next }, false));
  }
  async function pickMatter() {
    const open = matters.filter((x) => x.status !== 'closed' || x.id === cur.matterId);
    const opts = ['No matter', ...open.map((x) => x.title || 'Untitled matter'), 'New matter…'];
    const i = await choose('Part of', opts, cur.matterId ? open.findIndex((x) => x.id === cur.matterId) + 1 : 0);
    if (i < 0) return;
    if (i === opts.length - 1) { router.push({ pathname: '/comms-new', params: { kind: 'matter', forConv: cur.id } }); return; }
    const next = i === 0 ? null : open[i - 1].id;
    if (next === (cur.matterId || null)) return;
    patch({ matterId: next });
    const mm = next ? matters.find((x) => x.id === next) : null;
    if (mm) fb.patchRecord('ledger_matters', mm.id, logPatch(mm, 'note', 'Conversation added: ' + convTitle(cur), now(), {}, false));
  }
  async function pickSJ() {
    const list = [...sjList(sj, 'client', cur.sjId || null), ...sjList(sj, 'team', cur.sjId || null)];
    const opts = ['Not linked', ...list.map((r) => (r.name || 'Unnamed') + (r.kind === 'team' ? ' · Team' : ' · Client'))];
    const i = await choose('Client or team', opts, cur.sjId ? list.findIndex((r) => r.id === cur.sjId) + 1 : 0);
    if (i < 0) return;
    patch({ sjId: i === 0 ? null : list[i - 1].id });
  }
  async function pickPerson() {
    const list = [...people].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    const opts = ['Nobody', ...list.map((p) => p.name || 'Unnamed')];
    const i = await choose('Keep in touch with', opts, cur.personId ? list.findIndex((p) => p.id === cur.personId) + 1 : 0);
    if (i < 0) return;
    patch({ personId: i === 0 ? null : list[i - 1].id });
  }
  async function pickChannel() {
    const keys = Object.keys(CHANNEL_LABEL);
    const i = await choose('Channel', keys.map((k) => CHANNEL_LABEL[k]), keys.indexOf(cur.channel || 'other'));
    if (i >= 0) patch({ channel: keys[i] });
  }
  function addAction() {
    const r = cur.sjId ? sj.find((x) => x.id === cur.sjId) : null;
    router.push({ pathname: '/add', params: {
      pick: '1', category: 'communicate', conversationId: cur.id, matterId: cur.matterId || '',
      ...(r ? (r.kind === 'client' ? { clientId: r.id } : { teamId: r.id }) : {}),
    } });
  }
  const sjRec = cur.sjId ? sj.find((x) => x.id === cur.sjId) : null;
  const person = cur.personId ? people.find((p) => p.id === cur.personId) : null;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={convTitle(cur)} sub={'Conversation' + (m ? ' · ' + (m.title || 'Matter') : '')} onClose={() => router.back()} />
        {m ? (
          <Pressable onPress={() => router.push({ pathname: '/matter', params: { id: m.id } })} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center', marginTop: -S[3] }}>
            <Text style={cs.link}>Open {m.title || 'the matter'} ›</Text>
          </Pressable>
        ) : null}

        <Field value={String(cur.title || '')} onSave={(t) => patch({ title: t.trim() })} placeholder="Who is this with? e.g. Yusuf" label="Conversation" maxLength={120} />

        <Text style={[cs.label, { marginTop: S[5] }]}>{'Category' + (cur.category ? '' : ' · not set')}</Text>
        <Chips options={[{ value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }]} value={(cur.category as 'personal' | 'business') || ''} onChange={setCategory} />

        <Text style={[cs.label, { marginTop: S[5] }]}>Who has the ball</Text>
        <Chips options={ATTENTION_ORDER.map((k) => ({ value: k, label: ATTENTION_LABEL[k] }))} value={st} onChange={setState} />
        {convIsWaiting(cur) ? (
          <Field value={String(cur.waitingOn || '')} onSave={(t) => patch({ waitingOn: t.trim() })} placeholder={st === 'waiting_on_third_party' ? 'Who? e.g. Solicitor' : 'Who? e.g. Yusuf'} accessibilityLabel="Waiting on" maxLength={80} />
        ) : null}

        <View style={[s.line, { borderBottomWidth: 0 }]}>
          <Text style={T.body}>Follow up</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[4] }}>
            <Text style={T.sub}>{cur.nextFollowUpAt ? cap(friendlyDay(cur.nextFollowUpAt, today)) : 'Not set'}</Text>
            {cur.nextFollowUpAt ? (
              <Pressable onPress={() => patch({ nextFollowUpAt: null })} accessibilityRole="button" accessibilityLabel="Clear the follow-up" hitSlop={8}>
                <Text style={cs.link}>Clear</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S[2], alignItems: 'center' }}>
          {followUpChoices(today).map((f) => (
            <Chip key={f.date} title={f.label} on={cur.nextFollowUpAt === f.date} onPress={() => patch({ nextFollowUpAt: cur.nextFollowUpAt === f.date ? null : f.date })} />
          ))}
          <DayPicker label="Follow up" value={cur.nextFollowUpAt || addDays(today, 1)} onChange={(d) => patch({ nextFollowUpAt: d })} />
        </View>
        <Line label="Part of" value={m ? m.title || 'Untitled matter' : 'No matter'} onPress={pickMatter} />
        {cur.category === 'business' || cur.sjId ? <Line label="Smith & Johnson" value={sjRec ? sjRec.name || 'Unnamed' : 'Not linked'} onPress={pickSJ} /> : null}

        <Field value={String(cur.summary || '')} onSave={(t) => patch({ summary: t })} label="Current position" placeholder="Where things stand, in a line or two" multiline maxLength={1000} />

        <SectionHead label="Actions" right={<Pressable onPress={addAction} hitSlop={10} accessibilityRole="button" accessibilityLabel="Add action"><Text style={cs.link}>+ Add action</Text></Pressable>} />
        <ActionList list={actionsInOrder(acts)} today={today} empty="No actions. Add one when you need to do something — waiting needs none." onOpen={openAction} />

        <SectionHead label="Movement" />
        <LogAdder onAdd={(kind, text) => fb.patchRecord('ledger_conversations', cur.id, logPatch(cur, kind, text, now()))} />
        <Movement entries={convEntries(cur, acts)} today={today} empty="Nothing logged yet." />

        <Pressable onPress={() => setMore(!more)} accessibilityRole="button" accessibilityState={{ expanded: more }} style={s.more}>
          <Text style={[T.body, { flex: 1 }]}>People, channel and notes</Text>
          <Text style={[cs.chev, { transform: [{ rotate: more ? '90deg' : '0deg' }] }]}>›</Text>
        </Pressable>
        {more ? (
          <View>
            <Field value={participantsText(cur)} onSave={(t) => patch({ participants: parseParticipants(t) })} label="People" placeholder="Yusuf (Client), Abi" maxLength={400} />
            <Line label="Channel" value={CHANNEL_LABEL[cur.channel || 'other'] || 'Other'} onPress={pickChannel} />
            <Field value={String(cur.notes || '')} onSave={(t) => patch({ notes: t })} label="Notes" placeholder="Anything worth keeping" multiline maxLength={4000} />
            <Line label="Keep in touch with" value={person ? person.name || 'Unnamed' : people.length ? 'Nobody' : 'Nobody yet (Comms → People)'} onPress={pickPerson} />
          </View>
        ) : null}

        <Button
          title={st === 'closed' ? 'Reopen conversation' : 'Mark conversation closed'} kind="quiet" style={{ marginTop: S[7] }}
          onPress={() => setState(st === 'closed' ? 'needs_me' : 'closed')}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  line: cs.line,
  more: { flexDirection: 'row', alignItems: 'center', minHeight: 52, marginTop: S[6], paddingHorizontal: S[4], borderRadius: R.md, backgroundColor: C.surface2 },
});
