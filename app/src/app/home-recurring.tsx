// Recurring at Home (index.html homeRecurringInto with the Recurring filter, and
// openHomeTemplate): every responsibility that comes round by itself, soonest first; or, with
// ?id, one of them: what, when, who, its checklist each time, and Edit, Pause or Resume, End.
import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hf from '../data/homeForms';
import { Button, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import type { Template } from '../core/home';
import { templateMeta, templatePill, templateRows } from '../core/home';
import { canEditTemplate, endedCount, statusPatch, statusToast, templateDetail, templateKicker, templateState } from '../core/homeForms';

export default function HomeRecurringSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <One id={String(id)} /> : <All />;
}

function All() {
  const h = useHome(), c = h.ctx;
  const rows = templateRows(c, h.recurring), ended = endedCount(h.recurring);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Recurring" sub="Set up once; each comes round by itself." onClose={() => router.back()} />
      <View style={s.card}>
        {rows.map(({ t, next }) => (
          <Pressable key={t.id} onPress={() => router.push({ pathname: '/home-recurring', params: { id: t.id } })} accessibilityRole="button"
            accessibilityLabel={t.title + ', ' + templateMeta(c, t, t.status === 'active' ? next : null)} style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
            <Text style={[s.mark, t.status === 'paused' && { opacity: 0.5 }]}>↻</Text>
            <View style={{ flex: 1 }}>
              <Text style={[T.body, t.status === 'paused' && { color: C.text2 }]} numberOfLines={2}>{t.title}</Text>
              <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={2}>{templateMeta(c, t, t.status === 'active' ? next : null)}</Text>
            </View>
            {templatePill(t) ? <Text style={[s.pill, t.blocked === 'assignee_removed' && { color: C.gold }]}>{templatePill(t)}</Text> : null}
          </Pressable>
        ))}
        {!rows.length ? <Text style={[T.sub, { padding: S[4] }]}>Nothing repeats yet. Set one up once, and it comes round by itself.</Text> : null}
      </View>
      {ended ? <Text style={[T.meta, { marginTop: S[3] }]}>{ended + ' ended — kept with their history.'}</Text> : null}
      <Button title="Recurring responsibility" onPress={() => router.push('/home-template')} style={{ marginTop: S[5] }} />
    </ScrollView>
  );
}

function One({ id }: { id: string }) {
  const { say } = useStore();
  const h = useHome(), c = h.ctx;
  const t = h.recurring.find((x) => x.id === id) || null;
  if (!t) {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead title="Recurring" onClose={() => router.back()} />
        <Text style={T.sub}>{h.state === 'loading' ? 'Loading…' : 'This isn’t here any more.'}</Text>
      </ScrollView>
    );
  }
  async function setStatus(x: Template, st: 'active' | 'paused' | 'ended') {
    const ok = await hf.updateTemplate(x.id, statusPatch(c.me, st, new Date().toISOString()));
    if (!ok) return;
    say(statusToast(st));
    if (st === 'ended') router.back();
  }
  const end = () => Alert.alert('End “' + t.title + '”?', 'Nothing more is made from it; what was done stays in history.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'End it', style: 'destructive', onPress: () => setStatus(t, 'ended') },
  ]);
  const list = t.checklist || [];
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title={t.title} sub={templateKicker(c, t)} onClose={() => router.back()} />
      {t.why ? <Text style={[T.why, { marginTop: -S[2] }]}>{t.why}</Text> : null}
      <Text style={[s.state, t.blocked && { color: C.text2 }]}>{templateState(t, c.today)}</Text>
      <Text style={[T.meta, { marginTop: S[1] }]}>{templateDetail(c, t)}</Text>
      {list.length ? (
        <View>
          <Text style={[T.label, { marginTop: S[6], marginBottom: S[2] }]}>{'Checklist each time · ' + list.length}</Text>
          <View style={s.card}>{list.map((x, i) => <Text key={i} style={[T.body, s.item]}>{x}</Text>)}</View>
        </View>
      ) : null}
      {canEditTemplate(c, t) && t.status !== 'ended' ? (
        <View style={s.btns}>
          <Pressable accessibilityRole="button" style={[s.btn, { backgroundColor: C.gold }]} onPress={() => router.push({ pathname: '/home-template', params: { id: t.id } })}>
            <Text style={[s.btnT, { color: C.ink }]}>Edit</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={s.btn} onPress={() => setStatus(t, t.status === 'paused' ? 'active' : 'paused')}>
            <Text style={s.btnT}>{t.status === 'paused' ? 'Resume' : 'Pause'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={s.btn} onPress={end}><Text style={[s.btnT, { color: C.danger }]}>End</Text></Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  card: { backgroundColor: C.surface2, borderRadius: R.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 60, paddingHorizontal: S[3], paddingVertical: S[2], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  mark: { color: C.text3, fontSize: 16, width: 26, textAlign: 'center' },
  pill: { color: C.text2, fontSize: 12, fontWeight: '600', maxWidth: 110, textAlign: 'right' },
  state: { color: C.gold, fontSize: 15, fontWeight: '600', marginTop: S[3] },
  item: { paddingHorizontal: S[4], paddingVertical: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[5] },
  btn: { minHeight: 44, paddingHorizontal: S[4], borderRadius: R.md, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  btnT: { color: C.text, fontSize: 15, fontWeight: '600' },
});
