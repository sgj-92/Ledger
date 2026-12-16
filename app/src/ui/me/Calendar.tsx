// Me → Calendar (index.html view-calendar): what actually happened. The month's grid (tinted by
// the day's activity, a dot per kind, a gold mark for Actions, a ring for life context, the
// day's Catch-up outcome as a thin ring), the two numbers above it (training days against the
// weekly target, or the chosen kind's counts), and the chosen day: its Actions, what was
// planned and recorded, life context, the outcome, and a session to log for it. The rules are
// core/calendar.ts. Review day opens Catch-up for that day.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import * as fb from '../../data/firebase';
import { useStore } from '../../data/store';
import { useMe } from '../../data/meStore';
import { choose } from '../choose';
import { ActionRow, useTick } from '../ActionRow';
import { C, R, S, T } from '../theme';
import type { MeGo } from './nav';
import { Card, Dot, MeHeader, SessionRow, ms } from './parts';
import type { Action, Plan } from '../../core/types';
import { MONTHS, Sess, TRAINING_TYPES, TYPE_COLOR, lcAreasLabel, lcCategoryLabel, lcSpanLabel, lifeContextFor, niceDate, trainingTarget, weekdayLetters } from '../../core/me';
import {
  CAL_FILTERS, DayStatus, LOG_TYPES, calFilterDot, calFilterLabel, calSummary, cellFor, monthGrid, needsReview, outcomeOf, plannedOf, tintOf,
} from '../../core/calendar';
import { uniqueActions } from '../../core/sj';

const STATUS_RING: Record<string, string> = { completed: C.good, partial: C.text3, disrupted: C.danger, minimum: C.gold2 };   // a minimum day is calm, never a failure

export function MeCalendar({ switcher, jump }: { switcher: React.ReactNode; jump?: MeGo | null; onGo: (g: MeGo) => void }) {
  const { today, presets, actions: todays } = useStore();
  const me = useMe();
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');

  // a dated link from Progress or a sheet: that month, that day, that filter
  useEffect(() => {
    if (!jump) return;
    const d = jump.date || today;
    setYm({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 });
    if (jump.date) setSelected(jump.date);
    setFilter(jump.filter || 'all');
  }, [jump, today]);

  const grid = useMemo(() => monthGrid(ym.y, ym.m, me.so), [ym, me.so]);
  const [photos, setPhotos] = useState<Sess[]>([]);
  const [monthActions, setMonthActions] = useState<Action[]>([]);
  const [plans, setPlans] = useState<Record<string, Plan>>({});
  const [status, setStatus] = useState<Record<string, DayStatus>>({});
  useEffect(() => {
    const stops = [
      fb.watchRangeSessions(grid.from, grid.to, (l) => setPhotos(l.filter((x) => x.type === 'photo') as Sess[]), () => setPhotos([])),
      fb.watchRangeActions(grid.from, grid.to, setMonthActions, () => setMonthActions([])),
      fb.watchPlans(grid.from, grid.to, setPlans, () => setPlans({})),
      fb.watchDayStatus(grid.from, grid.to, (d) => setStatus(d as Record<string, DayStatus>), () => setStatus({})),
    ];
    return () => stops.forEach((f) => f());
  }, [grid.from, grid.to]);

  const sessions = useMemo(() => [...me.sessions, ...photos], [me.sessions, photos]);
  // today's from the store first: they're the freshest after a tick
  const actions = useMemo(() => uniqueActions(todays, monthActions), [todays, monthActions]);
  const target = useMemo(() => trainingTarget(presets as Record<string, unknown> | null), [presets]);
  const summary = calSummary(filter, ym.y, ym.m, { sessions, target, selected, today, so: me.so });
  const cellIn = { sessions, actions, status, lifeContext: me.lifeContext, filter, today, selected };

  // the chosen day belongs to the month it was chosen in
  const step = (n: number) => { setSelected(null); setYm((x) => { const d = new Date(x.y, x.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; }); };
  const pickFilter = async () => {
    const i = await choose('Show in Calendar', CAL_FILTERS.map((f) => f.label), CAL_FILTERS.findIndex((f) => f.key === filter));
    if (i >= 0) setFilter(CAL_FILTERS[i].key);
  };
  const dot = calFilterDot(filter);
  const letters = weekdayLetters(me.so);

  return (
    <ScrollView contentContainerStyle={ms.scroll}>
      <MeHeader
        kicker="Calendar" title={MONTHS[ym.m]} line={String(ym.y)} switcher={switcher}
        onPrev={() => step(-1)} onNext={() => step(1)} prevLabel="Previous month" nextLabel="Next month"
      />

      <Card style={{ marginTop: S[4] }}>
        <View style={{ flexDirection: 'row', gap: S[4] }}>
          {summary.blocks.map((b, i) => (
            <View key={i} style={ms.stat}>
              <Text style={[ms.statN, b.met && { color: C.gold }]}>
                {b.value}{b.of ? <Text style={{ color: C.text3, fontSize: 18 }}>{b.of}</Text> : null}
              </Text>
              <Text style={[T.meta, { marginTop: 2 }]}>
                {b.label}{b.status ? <Text style={{ color: b.met ? C.gold : C.text2 }}>{' · ' + b.status}</Text> : null}
              </Text>
            </View>
          ))}
        </View>
        {summary.setTarget ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/training-target')} hitSlop={6} style={{ marginTop: S[3], minHeight: 32, justifyContent: 'center' }}>
            <Text style={{ color: C.gold, fontSize: 15, fontWeight: '600' }}>Set a weekly target ›</Text>
          </Pressable>
        ) : null}
      </Card>

      <Pressable
        accessibilityRole="button" accessibilityLabel={'Show in Calendar: ' + calFilterLabel(filter)} onPress={pickFilter}
        style={({ pressed }) => [s.show, filter !== 'all' && s.showOn, pressed && { opacity: 0.7 }]}
      >
        <Text style={T.meta}>Show</Text>
        {dot ? <Dot color={dot} /> : null}
        <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>{calFilterLabel(filter)}</Text>
        <Text style={{ color: C.text3, fontSize: 13 }}>▾</Text>
      </Pressable>

      <View style={s.grid}>
        {letters.map((l, i) => <View key={'d' + i} style={s.cellWrap}><Text style={s.dow}>{l}</Text></View>)}
        {Array.from({ length: grid.blanks }).map((_, i) => <View key={'b' + i} style={s.cellWrap} />)}
        {grid.days.map((ds) => {
          const c = cellFor(ds, cellIn);
          const ring = c.status ? STATUS_RING[c.status] : null;
          return (
            <View key={ds} style={s.cellWrap}>
              <Pressable
                accessibilityRole="button" accessibilityState={{ selected: c.selected || (c.today && selected === ds) }}
                accessibilityLabel={niceDate(ds) + (c.dots.length ? ', ' + c.dots.length + ' kind' + (c.dots.length === 1 ? '' : 's') + ' recorded' : '') + (c.actionMark ? ', Actions' : '') + (c.lc ? ', life context' : '')}
                onPress={() => setSelected(ds)}
                style={({ pressed }) => [
                  s.cell, c.tint ? { backgroundColor: tintOf(c.tint) } : null, ring ? { borderColor: ring, borderWidth: 1 } : null,
                  c.today && s.today, c.selected && s.selected, pressed && { opacity: 0.7 },
                ]}
              >
                <Text style={[s.num, c.selected && { color: C.ink, fontWeight: '700' }, c.today && { color: C.gold, fontWeight: '700' }]}>{c.day}</Text>
                <View style={s.dots}>
                  {c.dots.map((t) => <Dot key={t} color={TYPE_COLOR[t] || C.text3} size={5} />)}
                  {c.lc ? <View style={[s.lc, c.selected && { borderColor: C.ink }]} /> : null}
                </View>
                {c.actionMark ? <View style={[s.mark, c.selected && { backgroundColor: C.ink }]} /> : null}
              </Pressable>
            </View>
          );
        })}
      </View>

      {selected ? (
        <DayDetail
          ds={selected} today={today} sessions={sessions} actions={actions.filter((c) => c.date === selected)}
          plan={plans[selected] || null} status={status[selected]} lifeContext={lifeContextFor(me.lifeContext, selected, today)}
        />
      ) : null}
    </ScrollView>
  );
}

function DayDetail({ ds, today, sessions, actions, plan, status, lifeContext }: {
  ds: string; today: string; sessions: Sess[]; actions: Action[]; plan: Plan | null; status: DayStatus | undefined; lifeContext: ReturnType<typeof lifeContextFor>;
}) {
  const onTick = useTick();
  const day = sessions.filter((x) => x.date === ds);
  const acts = actions.filter((c) => c.category !== 'roadblock'), rbs = actions.filter((c) => c.category === 'roadblock');
  const planned = plannedOf(plan, day);
  const outcome = outcomeOf(status);
  const review = needsReview(ds, today, actions, status);
  const head = (t: string) => <Text style={s.secTitle}>{t}</Text>;
  const log = (type: string) => {
    if (type === 'weight') router.push({ pathname: '/weigh-in', params: { date: ds } });
    else if (type === 'steps') router.push({ pathname: '/steps', params: { date: ds } });
    else if (TRAINING_TYPES.includes(type)) router.push({ pathname: '/training', params: { type, date: ds } });
    else if (type === 'photo') router.push(ds === today ? '/body-photo' : { pathname: '/body-photo', params: { date: ds } });
    else router.push({ pathname: '/nutrition', params: { date: ds } });
  };

  return (
    <View style={{ marginTop: S[6] }}>
      <Text style={T.h2} accessibilityRole="header">{niceDate(ds)}</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/plan-day', params: { date: ds } })} style={({ pressed }) => [s.viewDay, pressed && { opacity: 0.7 }]}>
        <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>View day →</Text>
      </Pressable>

      {acts.length ? <>{head('Actions')}{acts.map((c) => <ActionRow key={c.id} c={c} onTick={onTick} full today={today} />)}</> : null}
      {rbs.length ? <>{head('Roadblocks')}{rbs.map((c) => <ActionRow key={c.id} c={c} onTick={onTick} full today={today} />)}</> : null}

      {planned ? (
        <>
          {head('Planned')}
          <View style={s.chips}>
            {planned.chips.map((c) => (
              <View key={c.key} style={[s.chip, c.outline && s.chipOutline, c.done && c.color ? { backgroundColor: tintOf(c.color, 0.22), borderColor: c.color } : null]}>
                {c.color ? <Dot color={c.color} size={7} /> : null}
                <Text style={{ color: c.done ? C.text : C.text2, fontSize: 13, fontWeight: '500' }}>{c.label}</Text>
                {c.done ? <Text style={{ color: C.text, fontSize: 12 }}>✓</Text> : null}
              </View>
            ))}
          </View>
          {planned.roadblocks ? <Text style={[T.sub, { marginTop: S[2] }]}>{'⛰ ' + planned.roadblocks}</Text> : null}
        </>
      ) : null}

      {head('Recorded')}
      <Card style={{ paddingVertical: S[1] }}>
        {day.length ? day.map((x) => <SessionRow key={x.id} s={x} all={sessions} today={today} />) : <Text style={ms.empty}>Nothing recorded this day</Text>}
      </Card>

      {lifeContext.length ? (
        <>
          {head('Life context')}
          <Card style={{ paddingVertical: S[1] }}>
            {lifeContext.map((r) => (
              <Pressable
                key={r.id} accessibilityRole="button" accessibilityLabel={'Edit life context: ' + lcCategoryLabel(r) + ', ' + lcSpanLabel(r, today)}
                onPress={() => router.push({ pathname: '/life-context', params: { id: r.id } })}
                style={({ pressed }) => [ms.row, pressed && { backgroundColor: C.surface2 }]}
              >
                <View style={[ms.icon, { backgroundColor: C.surface2 }]}><Text style={{ color: C.text2, fontSize: 14, fontWeight: '700' }}>i</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={T.body}>{lcCategoryLabel(r)}</Text>
                  <Text style={T.meta}>{lcSpanLabel(r, today) + ' · ' + lcAreasLabel(r) + (r.status === 'resolved' ? ' · resolved' : '')}</Text>
                  {String(r.note || '').trim() ? <Text style={[T.sub, { marginTop: 2 }]}>{String(r.note).trim()}</Text> : null}
                </View>
                <Text style={ms.chev}>›</Text>
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}

      {outcome ? (
        <>
          {head('Outcome')}
          <Text style={T.sub}>{outcome.lead}{outcome.strong ? <Text style={{ color: C.text, fontWeight: '600' }}>{outcome.strong}</Text> : null}</Text>
        </>
      ) : null}

      {review ? (
        <Pressable accessibilityRole="button" accessibilityHint="Opens Catch-up for this day" onPress={() => router.push({ pathname: '/catch-up', params: { date: ds } })} style={({ pressed }) => [s.review, pressed && { opacity: 0.75 }]}>
          <Text style={{ color: C.gold, fontSize: 15, fontWeight: '600' }}>Review day</Text>
        </Pressable>
      ) : null}

      <Text style={[s.secTitle, { marginTop: S[6] }]}>Log a session for this day</Text>
      <View style={s.logGrid}>
        {LOG_TYPES.map((m) => (
          <Pressable key={m.type} accessibilityRole="button" accessibilityLabel={'Log ' + m.label + ' for ' + niceDate(ds)} onPress={() => log(m.type)} style={({ pressed }) => [s.logBtn, pressed && { opacity: 0.7 }]}>
            <Dot color={TYPE_COLOR[m.type] || C.text3} />
            <Text style={{ color: C.text, fontSize: 14 }}>{m.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  show: {
    flexDirection: 'row', alignItems: 'center', gap: S[2], alignSelf: 'flex-start', marginTop: S[4], minHeight: 40, paddingHorizontal: 14,
    borderRadius: 20, backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
  },
  showOn: { borderColor: C.gold2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: S[4] },
  cellWrap: { width: '14.2857%', padding: 2 },
  dow: { textAlign: 'center', color: C.text3, fontSize: 12, fontWeight: '600', paddingVertical: S[1] },
  cell: { aspectRatio: 0.92, borderRadius: R.sm, alignItems: 'center', paddingTop: 6, borderWidth: 1, borderColor: 'transparent' },
  today: { borderColor: C.gold, borderWidth: 1.5 },
  selected: { backgroundColor: C.gold, borderColor: C.gold },
  num: { color: C.text, fontSize: 15, fontVariant: ['tabular-nums'] },
  dots: { flexDirection: 'row', gap: 2, marginTop: 4, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 2 },
  lc: { width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: C.text2 },
  mark: { position: 'absolute', top: 4, right: 4, width: 4, height: 4, borderRadius: 2, backgroundColor: C.gold },
  secTitle: { ...T.label, marginTop: S[5], marginBottom: S[2] } as object,
  viewDay: {
    alignSelf: 'flex-start', marginTop: S[3], minHeight: 40, paddingHorizontal: S[4], borderRadius: R.md, justifyContent: 'center',
    backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 12, borderRadius: 16,
    backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
  },
  chipOutline: { backgroundColor: 'transparent', borderColor: C.text3 },
  review: {
    marginTop: S[4], minHeight: 48, borderRadius: R.md, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: C.gold2, backgroundColor: C.goldSoft,
  },
  logGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  logBtn: {
    width: '31.5%', flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 48, paddingHorizontal: S[3], borderRadius: R.md,
    backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
  },
});
