// The Comms sweep's names, by channel (index.html sweepListInto): a tick for replied, who
// (★ when starred) and from when; tapped, what can be done with it. Used by the sweep sheet
// and by the Replies Action's sheet.
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStore } from '../data/store';
import { useList } from '../data/live';
import * as fb from '../data/firebase';
import { Tick } from './parts';
import { C, R, S, T } from './theme';
import {
  removeItem, replyActionTitle, starItem, sweepCategoryOf, sweepChannels, sweepConversation, sweepCounts, sweepFromLabel, sweepGroups, SweepRow, tickItem,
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
});
