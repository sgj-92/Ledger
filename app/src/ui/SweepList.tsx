// The Comms sweep's names, by channel (index.html sweepListInto): a tick for replied, who
// (★ when starred) and from when; tapped, what can be done with it. Used by the sweep sheet
// and by the Replies Action's sheet.
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useStore } from '../data/store';
import { useList } from '../data/live';
import * as fb from '../data/firebase';
import { Chip, Tick } from './parts';
import { C, R, S, T } from './theme';
import {
  addEntries, removeItem, replyActionTitle, sweepParse, starItem, sweepCategoryOf, sweepChannels, sweepConversation, sweepCounts, sweepFromLabel, sweepGroups, SweepRow, tickItem,
} from '../core/sweep';

// folded channels, for as long as the app is open (Ledger keeps them per device)
const folds: Record<string, boolean> = {};

export function SweepList({ dateStr, empty }: { dateStr: string; empty?: string }) {
  const { plans, presets, today, sweepEdit, addAction, say } = useStore();
  const people = useList<{ name?: string }>('ledger_people');
  const [open, setOpen] = useState<string | null>(null);
  const [, bump] = useState(0);
  const c = sweepCounts(plans, dateStr);
  if (!c.list.length) return empty ? <Text style={[T.sub, { marginTop: S[3] }]}>{empty}</Text> : null;
  const groups = sweepGroups(c.list, sweepChannels(presets));
  const now = () => new Date().toISOString();

  const tools = (x: SweepRow) => [
    { t: x.item.starred ? 'Unstar' : 'Star', f: () => sweepEdit(x.date, starItem(x.item.id)) },
    { t: 'Make an Action', f: async () => {
      await addAction(replyActionTitle(x.item), { category: 'communicate', date: today, originalDate: today });
      await sweepEdit(x.date, removeItem(x.item.id));
      say('Now an Action today');
    } },
    { t: 'Move to Comms', f: async () => {
      await fb.createRecord('ledger_conversations', sweepConversation(x.item, now()));
      await sweepEdit(x.date, removeItem(x.item.id));
      say('In Comms · Needs me');
    } },
    { t: 'Keep in touch', f: async () => {
      const low = x.item.name.toLowerCase();
      if (people.some((p) => String(p.name || '').toLowerCase() === low)) { say(x.item.name + ' is already in People'); return; }
      const t = now();
      await fb.createRecord('ledger_people', { name: x.item.name.slice(0, 80), everyDays: 14, category: sweepCategoryOf(x.item.channel), note: '', spoke: [], createdAt: t, updatedAt: t });
      say('Added to People · every 2 weeks');
    } },
    { t: 'Remove', warn: true, f: () => sweepEdit(x.date, removeItem(x.item.id)) },
  ];

  return (
    <View>
      {groups.map((g) => {
        const k = g.channel || '';
        const folded = k in folds ? folds[k] : g.open === 0;
        return (
          <View key={k} style={s.group}>
            <Pressable
              style={s.head} accessibilityRole="button" accessibilityState={{ expanded: !folded }}
              onPress={() => { folds[k] = !folded; bump((n) => n + 1); }}
            >
              <Text style={[T.label, { flex: 1 }]}>{g.channel || 'No channel'}</Text>
              <Text style={[T.meta, g.open ? { color: C.gold2 } : null]}>{g.open ? String(g.open) : 'replied'}</Text>
              <Text style={[T.meta, { marginLeft: S[2], transform: [{ rotate: folded ? '0deg' : '90deg' }] }]}>›</Text>
            </Pressable>
            {!folded ? g.rows.map((x) => (
              <View key={x.item.id}>
                <View style={s.row}>
                  <Tick done={x.item.done} label={(x.item.done ? 'Not replied: ' : 'Replied: ') + x.item.name} onPress={() => sweepEdit(x.date, tickItem(x.item.id, now()))} />
                  <Pressable style={s.body} onPress={() => setOpen(open === x.item.id ? null : x.item.id)} accessibilityRole="button" accessibilityState={{ expanded: open === x.item.id }}>
                    <Text style={[T.body, x.item.done && { color: C.text3, textDecorationLine: 'line-through' }]}>
                      {x.item.starred ? <Text style={{ color: C.gold }}>★ </Text> : null}{x.item.name}
                    </Text>
                    {x.carried ? <Text style={T.meta}>{sweepFromLabel(x.date, today)}</Text> : null}
                  </Pressable>
                </View>
                {open === x.item.id ? (
                  <View style={s.tools}>
                    {tools(x).map((t) => (
                      <Pressable key={t.t} onPress={() => { setOpen(null); t.f(); }} accessibilityRole="button" style={({ pressed }) => [s.tool, pressed && { opacity: 0.7 }]}>
                        <Text style={[s.toolText, t.warn && { color: C.danger }]}>{t.t}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            )) : null}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  group: { marginTop: S[3], backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: S[4] },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: S[4], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  body: { flex: 1, marginLeft: S[3], paddingVertical: 10 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], paddingHorizontal: S[4], paddingBottom: S[3], paddingLeft: 54 },
  tool: { minHeight: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: C.surface3, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, justifyContent: 'center' },
  toolText: { color: C.text, fontSize: 13, fontWeight: '500' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  add: { flexDirection: 'row', alignItems: 'center', marginTop: S[3], paddingHorizontal: S[4], borderRadius: R.md, backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
});

// A name added straight from the Replies Action (Shaun, 2026-12-21: "allow me to add a name to
// the channel if there's new people who have messaged me"), as Ledger's Replies card does: a
// channel (the last one used stays chosen while the app is open) and a name, onto today's sweep.
let lastChannel: string | null = null;
export function AddReplyName() {
  const { presets, today, sweepEdit } = useStore();
  const chans = sweepChannels(presets);
  const [channel, setChannel] = useState<string | null>(lastChannel && chans.includes(lastChannel) ? lastChannel : chans[0] || null);
  const [text, setText] = useState('');
  function add() {
    const entries = sweepParse(text, channel, chans);
    if (!entries.length) return;
    setText('');
    sweepEdit(today, addEntries(entries, new Date().toISOString()));
  }
  return (
    <View style={{ marginTop: S[4] }}>
      <Text style={[T.label, { marginBottom: S[2] }]}>Add a name</Text>
      <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel="Channel">
        {chans.map((ch) => (
          <Chip key={ch} title={ch} on={channel === ch} onPress={() => { setChannel(ch); lastChannel = ch; }} />
        ))}
      </View>
      <View style={s.add}>
        <TextInput
          style={[T.body, { flex: 1, paddingVertical: 12 }]} value={text} onChangeText={setText}
          placeholder={channel ? 'Who messaged on ' + channel : 'Name — channel'} placeholderTextColor={C.text3}
          accessibilityLabel={'Who needs a reply' + (channel ? ' on ' + channel : '')}
          returnKeyType="done" blurOnSubmit={false} onSubmitEditing={add} maxLength={2000}
        />
        <Pressable onPress={add} disabled={!text.trim()} hitSlop={8} accessibilityRole="button" style={{ opacity: text.trim() ? 1 : 0.4, paddingLeft: S[3] }}>
          <Text style={{ color: C.gold, fontWeight: '700', fontSize: 16 }}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}
