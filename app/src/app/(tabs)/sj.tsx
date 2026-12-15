// S&J (index.html renderSJ): Smith & Johnson's work in one place. It is not a second task list:
// an S&J Action is an ordinary Action marked S&J, with an optional client and team member.
// Three counts, then Today, Overdue, Waiting on others and Coming up, the business
// conversations, and the clients and the team. The rules are core/sj.ts.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useStore } from '../../data/store';
import { useList } from '../../data/live';
import { setPref } from '../../data/prefs';
import { SectionHead, Toast } from '../../ui/parts';
import { ActionRow, useTick } from '../../ui/ActionRow';
import { Row, s as cs, stateColor } from '../../ui/Comms';
import { C, R, S, T } from '../../ui/theme';
import type { Action } from '../../core/types';
import type { SJRecord } from '../../core/sheet';
import { Conv, MatterRec, convFollowUpDue, convRowSub, convStateLine, convTitle, openFirst, sinceLabel } from '../../core/commsCentre';
import { SJ_KIND, SJKind, sjArchived, sjBits, sjBuckets, sjComms, sjCountsLine, uniqueActions } from '../../core/sj';
import { sjList } from '../../core/sheet';

export default function SJTab() {
  const { today, actions, unfinished, notice, clearNotice } = useStore();
  const recs = useList<SJRecord>('ledger_sj');
  const convs = useList<Conv>('ledger_conversations') as Conv[];
  const matters = useList<MatterRec>('ledger_matters') as MatterRec[];
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const toggleShown = (k: string) => setShown((m) => ({ ...m, [k]: !m[k] }));
  const onTick = useTick();

  // today's (done or not) and every open one, once each
  const all = useMemo(() => uniqueActions(actions, unfinished), [actions, unfinished]);
  const b = useMemo(() => sjBuckets(all, today), [all, today]);
  const comms = useMemo(() => sjComms(convs, matters), [convs, matters]);
  const byConv = useMemo(() => {
    const m: Record<string, Action[]> = {};
    all.forEach((c) => { if (c.conversationId) (m[c.conversationId as string] = m[c.conversationId as string] || []).push(c); });
    return m;
  }, [all]);

  const more = (key: string, n: number, limit: number) => (n > limit ? (
    <Pressable onPress={() => toggleShown(key)} accessibilityRole="button" accessibilityState={{ expanded: !!shown[key] }} style={s.more}>
      <Text style={cs.link}>{shown[key] ? 'Show fewer' : 'Show all ' + n}</Text>
    </Pressable>
  ) : null);
  const rows = (key: string, list: Action[], limit: number) => (
    <>
      {(shown[key] ? list : list.slice(0, limit)).map((c) => <ActionRow key={c.id} c={c} onTick={onTick} sj={sjBits(c, recs)} full today={today} />)}
      {more(key, list.length, limit)}
    </>
  );
  const plus = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={10} style={s.plus}>
      <Text style={{ color: C.gold, fontSize: 24, lineHeight: 26 }}>+</Text>
    </Pressable>
  );
  const newAction = () => router.push({ pathname: '/add', params: { pick: '1', category: 'work', sj: '1' } });

  const commsList = shown.comms ? comms.list : comms.list.slice(0, 6);

  return (
    <SafeAreaView style={s.fill} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Text style={[T.label, { color: C.gold, marginTop: S[3] }]}>Smith & Johnson</Text>
        <Text style={[T.title, { marginTop: 2 }]} accessibilityRole="header">The business</Text>

        <View style={s.tiles}>
          <Tile n={b.todays.length} label="today" />
          <Tile n={b.overdue.length} label="overdue" warn={b.overdue.length > 0} />
          <Tile n={b.waiting.length} label="waiting" />
        </View>

        <SectionHead label="Today" value={b.doneToday ? b.doneToday + ' done' : ''} right={plus('Add an S&J action', newAction)} />
        {b.todays.length ? rows('today', b.todays, 12) : (
          <View style={s.emptyCard}>
            <Text style={T.sub}>{b.all.length ? 'Nothing for S&J today.' : 'Mark an Action as S&J — or add one here — and it shows on this tab and on Today.'}</Text>
          </View>
        )}

        {b.overdue.length ? <><SectionHead label="Overdue" value={String(b.overdue.length)} />{rows('overdue', b.overdue, 5)}</> : null}
        {b.waiting.length ? <><SectionHead label="Waiting on others" value={String(b.waiting.length)} />{rows('waiting', b.waiting, 6)}</> : null}
        {b.later.length ? <><SectionHead label="Coming up" value={String(b.later.length)} />{rows('later', b.later, 5)}</> : null}

        <SectionHead
          label="Comms" value={comms.needs ? comms.needs + ' need you' : ''}
          right={plus('Add a business conversation', () => router.push({ pathname: '/comms-new', params: { kind: 'conv', category: 'business' } }))}
        />
        <View style={s.card}>
          {commsList.map((v) => {
            const due = convFollowUpDue(v, matters, today);
            return (
              <Row
                key={v.id} title={convTitle(v)} sub={convRowSub(v, matters, openFirst(byConv[v.id] || []), false)} mark={stateColor(v.attentionState)}
                aside={convStateLine(v, today)} when={due ? 'Follow-up due' : sinceLabel(v.lastActivityAt, today)}
                onPress={() => router.push({ pathname: '/conversation', params: { id: v.id } })}
              />
            );
          })}
          {!comms.list.length ? <Text style={s.empty}>No business conversations open.</Text> : null}
          {more('comms', comms.list.length, 6)}
          <Pressable
            onPress={() => { setPref('commsCat', 'business'); router.navigate('/comms'); }}
            accessibilityRole="button" style={s.more}
          >
            <Text style={cs.link}>Business in Comms  →</Text>
          </Pressable>
        </View>

        {(['client', 'team'] as SJKind[]).map((kind) => (
          <People key={kind} kind={kind} recs={recs} actions={all} convs={convs} matters={matters} open={!!shown['arch-' + kind]} onArchived={() => toggleShown('arch-' + kind)} plus={plus} />
        ))}
      </ScrollView>
      <Toast msg={notice} onDone={clearNotice} aboveTabs />
    </SafeAreaView>
  );
}

function Tile({ n, label, warn }: { n: number; label: string; warn?: boolean }) {
  return (
    <View style={s.tile} accessible accessibilityLabel={n + ' ' + label}>
      <Text style={[s.tileN, warn && { color: C.danger }]}>{n}</Text>
      <Text style={T.meta}>{label}</Text>
    </View>
  );
}

// Clients, or the team: who's active, what each has open, and the archived ones on request
function People({ kind, recs, actions, convs, matters, open, onArchived, plus }: {
  kind: SJKind; recs: SJRecord[]; actions: Action[]; convs: Conv[]; matters: MatterRec[]; open: boolean; onArchived: () => void;
  plus: (label: string, onPress: () => void) => React.ReactNode;
}) {
  const list = sjList(recs, kind, null);
  const archived = sjArchived(recs, kind);
  const row = (r: SJRecord, dim?: boolean) => (
    <View key={r.id} style={dim ? { opacity: 0.6 } : null}>
      <Row
        title={r.name || 'Unnamed'} sub={(r.detail ? r.detail + ' · ' : '') + sjCountsLine(r, actions, convs, matters)} mark={null}
        onPress={() => router.push({ pathname: '/sj-record', params: { id: r.id } })}
      />
    </View>
  );
  return (
    <>
      <SectionHead
        label={SJ_KIND[kind].many} value={list.length ? String(list.length) : ''}
        right={plus(kind === 'client' ? 'Add a client' : 'Add someone to the team', () => router.push({ pathname: '/sj-form', params: { kind } }))}
      />
      <View style={s.card}>
        {list.map((r) => row(r))}
        {!list.length ? (
          <Text style={s.empty}>{kind === 'client' ? 'Add a client to keep their actions, conversations and notes together.' : 'Add the people you work with, to track what’s with them.'}</Text>
        ) : null}
        {archived.length ? (
          <Pressable onPress={onArchived} accessibilityRole="button" accessibilityState={{ expanded: open }} style={s.more}>
            <Text style={cs.link}>{open ? 'Hide archived' : 'Archived · ' + archived.length}</Text>
          </Pressable>
        ) : null}
        {open ? archived.map((r) => row(r, true)) : null}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  scroll: { paddingHorizontal: S[4], paddingBottom: 120 },
  tiles: { flexDirection: 'row', gap: S[2], marginTop: S[4], marginBottom: S[2] },
  tile: { flex: 1, backgroundColor: C.surface, borderRadius: R.md, paddingVertical: S[3], paddingHorizontal: S[3], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  tileN: { fontFamily: T.title.fontFamily, fontSize: 28, color: C.text },
  plus: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  card: { backgroundColor: C.surface, borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  emptyCard: { backgroundColor: C.surface, borderRadius: R.md, padding: S[4] },
  empty: { ...T.sub, padding: S[4] } as object,
  more: { minHeight: 44, justifyContent: 'center', paddingHorizontal: S[3] },
});
