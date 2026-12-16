// The challenge, opened (index.html openChallengeDetail): how far through it is, the day's tasks
// with the day before and after, how the last seven days have gone, the week's targets, and
// editing. A tap logs: a yes/no ticks, a count opens its day, steps open the day's Steps.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';

import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { ensureToday, logValue, useCzData } from '../data/challengeData';
import { Button, Check, SectionHead, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { addDays } from '../core/dates';
import {
  CzChallenge, CzTask, challengeState, challengeTaskMet, challengeTaskOn, challengeTasks, challengeTasksOn, clampDay, czDayWord,
  czDaysComplete, czOffOn, czTaskMeta, czWeekLabel, czWeekOf, czWeeklyListOn, czWeeklyOff, czWeeklyOn, czWeeklyProgress, czWeeklyStatus,
  czWeeklyTargetLabel, czWeeklyTargets, narrowDay, shortDayLabel,
} from '../core/challenges';

export default function Challenge() {
  const p = useLocalSearchParams<{ id?: string; date?: string }>();
  const { loaded, challenges } = useMe();
  const c = (challenges as CzChallenge[]).find((x) => x.id === String(p.id || '')) || null;
  if (!c || !c.startDate || !c.endDate) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Challenge" onClose={() => router.back()} />
        <Text style={T.sub}>{loaded ? 'This challenge has been removed.' : 'Loading…'}</Text>
      </View>
    );
  }
  return <Detail key={c.id} c={c} start={p.date ? String(p.date) : null} />;
}

function Detail({ c, start }: { c: CzChallenge; start: string | null }) {
  const { today, editAction } = useStore();
  const { challenges } = useMe();
  const { d, ready } = useCzData(c);
  const [pick, setPick] = useState(start || today);
  const day = clampDay(c, pick, today);
  const st = challengeState(c, today), started = String(c.startDate) <= today;
  const all = challengeTasks(c), weekly = czWeeklyTargets(c);

  // the day's Actions are made when the day is opened (today's, for the challenge running today)
  const ensured = useRef(false);
  useEffect(() => {
    if (!ready || ensured.current) return;
    ensured.current = true;
    ensureToday(d, challenges as CzChallenge[]);
  }, [ready, d, challenges]);

  const tasks = challengeTasksOn(d, c, day);
  const off = czOffOn(d, c, day);
  const wk = czWeekOf(c, day < String(c.startDate) ? String(c.startDate) : day);
  const wTargets = czWeeklyListOn(c, wk), wOff = czWeeklyOff(c, wk);
  const go = (pathname: string, params: Record<string, string>) => router.push({ pathname: pathname as never, params });

  function log(t: CzTask) {
    if (!started) return;
    if (t.fromWeekly) {
      // a weekly target's daily goal logs as the weekly target does — one figure for both
      const w = czWeeklyListOn(c, czWeekOf(c, day)).find((x) => x.id === t.weeklyId);
      if (!w) return;
      if (w.kind === 'steps') go('/steps', { date: day });
      else go('/challenge-task', { mode: 'weekly-count', cid: c.id, wid: w.id, date: day });
      return;
    }
    if (t.kind === 'check') {
      Haptics.selectionAsync();
      const on = !challengeTaskMet(d, c, t, day);
      logValue(d, c, t, day, on ? true : null, editAction, on);
    } else if (t.kind === 'steps') go('/steps', { date: day });
    else go('/challenge-task', { mode: 'count', cid: c.id, tid: t.id, date: day });
  }
  function editTask(t: CzTask) {
    // a weekly target's daily goal is edited with its weekly target
    if (t.fromWeekly && t.weeklyId) go('/challenge-task', { mode: 'weekly', cid: c.id, wid: t.weeklyId, date: day });
    else go('/challenge-task', { mode: 'task', cid: c.id, tid: t.id, date: day });
  }
  const titleOf = (t: CzTask) => {
    const def = all.find((x) => x.id === t.id);
    return def ? (challengeTaskOn(d, c, def, day, true) || def).title : t.title;
  };
  const nav = started && (all.length || weekly.length);
  const prevOff = day <= String(c.startDate), nextOff = day >= today || day >= String(c.endDate);
  const dayLabel = day === today ? 'Today' : shortDayLabel(day);
  const hist = all.length && started ? czDaysComplete(d, c) : null;

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title={String(c.title || 'Challenge')} sub={st.range} onClose={() => router.back()} />
      <View style={s.head}>
        {st.phase === 'during'
          ? <Text style={s.dayLine}>Day <Text style={{ color: C.text, fontWeight: '700' }}>{st.day}</Text> of {st.total}</Text>
          : <Text style={s.dayLine}>{st.label}</Text>}
        <View style={s.barRow}>
          <View style={s.bar}><View style={[s.fill, { width: st.pct + '%' }]} /></View>
          <Text style={T.meta}>{st.pct + '%'}</Text>
        </View>
      </View>

      <SectionHead label="Daily tasks" right={nav ? (
        <View style={s.dayNav}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous day" disabled={prevOff} hitSlop={6} onPress={() => setPick(addDays(day, -1))} style={[s.navBtn, prevOff && { opacity: 0.3 }]}>
            <Text style={s.navArrow}>‹</Text>
          </Pressable>
          <Text style={s.navLbl}>{dayLabel}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Next day" disabled={nextOff} hitSlop={6} onPress={() => setPick(addDays(day, 1))} style={[s.navBtn, nextOff && { opacity: 0.3 }]}>
            <Text style={s.navArrow}>›</Text>
          </Pressable>
        </View>
      ) : undefined} />
      {!tasks.length && !off.length ? (
        <Text style={s.empty}>{all.length ? 'No daily tasks on this day.' : 'Add what the challenge asks of every day — 10,000 steps, 50 press ups — and log each day against it.'}</Text>
      ) : null}
      {tasks.map((t) => {
        const met = started && challengeTaskMet(d, c, t, day);
        return (
          <TaskRow key={t.id} title={titleOf(t)} meta={czTaskMeta(d, c, t, day, started)} met={met} disabled={!started}
            onPress={() => log(t)} onMore={() => editTask(t)} moreLabel="Edit task" />
        );
      })}
      {off.map((t) => (
        <TaskRow key={t.id} title={titleOf(t)} meta={'Off ' + czDayWord(day, today)} off onMore={() => editTask(t)} moreLabel="Edit task" />
      ))}
      <Button title="+ Add daily task" kind="link" onPress={() => go('/challenge-task', { mode: 'task', cid: c.id, date: day })} style={s.add} />

      {hist ? (
        <>
          <SectionHead label="Days complete" value={hist.complete + ' of ' + hist.n} />
          <View style={s.days}>
            {hist.days.map((x) => (
              <Pressable key={x.date} accessibilityRole="button" accessibilityLabel={shortDayLabel(x.date) + ': ' + x.met + ' of ' + x.total + ' done'}
                onPress={() => setPick(x.date)} style={s.dayC}>
                <View style={[s.dayDot, x.cls === 'all' && s.dotAll, x.cls === 'some' && s.dotSome]}>{x.cls === 'all' ? <Check size={12} /> : null}</View>
                <Text style={[s.dayCl, x.date === day && { color: C.text, fontWeight: '700' }]}>{narrowDay(x.date)}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      <SectionHead label="Weekly targets" value={czWeekLabel(c, wk).replace(/ of \d+/, '')} />
      {wTargets.map((t) => {
        const ws = czWeeklyStatus(d, c, t, wk);
        const met = started && ws.met;
        const pct = started && Number(t.target) > 0 ? Math.min(100, Math.round((ws.total / Number(t.target)) * 100)) : null;
        const meta = (started ? czWeeklyProgress(d, c, t, wk) : czWeeklyTargetLabel(t)) + (t.kind === 'steps' ? ' · from Steps' : '');
        return (
          <TaskRow key={t.id} title={t.title} meta={meta} met={met} disabled={!started} pct={pct} moreLabel="Edit weekly target"
            onPress={() => { if (t.kind === 'steps') go('/steps', { date: day }); else go('/challenge-task', { mode: 'weekly-count', cid: c.id, wid: t.id, date: day }); }}
            onMore={() => go('/challenge-task', { mode: 'weekly', cid: c.id, wid: t.id, date: day })} />
        );
      })}
      {wOff.map((t) => (
        <TaskRow key={t.id} title={(czWeeklyOn(c, t, wk, true) || t).title} meta={'Off in week ' + wk} off moreLabel="Edit weekly target"
          onMore={() => go('/challenge-task', { mode: 'weekly', cid: c.id, wid: t.id, date: day })} />
      ))}
      {!wTargets.length && !wOff.length && !weekly.length ? (
        <Text style={s.empty}>Totals for the week — 350 press ups, 70,000 steps — built up across its days.</Text>
      ) : null}
      <Button title="+ Add weekly target" kind="link" onPress={() => go('/challenge-task', { mode: 'weekly', cid: c.id, date: day })} style={s.add} />

      {c.notes ? <Text style={s.notes}>{String(c.notes)}</Text> : null}
      <Button title="Edit challenge" kind="link" onPress={() => go('/challenge-form', { id: c.id })} style={{ marginTop: S[5] }} />
    </ScrollView>
  );
}

function TaskRow({ title, meta, met, off, disabled, pct, onPress, onMore, moreLabel }: {
  title: string; meta: string; met?: boolean; off?: boolean; disabled?: boolean; pct?: number | null;
  onPress?: () => void; onMore: () => void; moreLabel: string;
}) {
  return (
    <View style={[s.row, off && { opacity: 0.55 }]}>
      <Pressable accessibilityRole={off ? undefined : 'checkbox'} accessibilityState={{ checked: !!met, disabled: !!(disabled || off) }} accessibilityLabel={title + ', ' + meta}
        disabled={disabled || off || !onPress} onPress={onPress} style={({ pressed }) => [s.hit, pressed && { opacity: 0.7 }]}>
        <View style={[s.mark, met && s.markOn, off && { borderStyle: 'dashed' }]}>{met ? <Check /> : null}</View>
        <View style={{ flex: 1 }}>
          <Text style={[T.body, met && { color: C.text2 }]} numberOfLines={2}>{title}</Text>
          <Text style={[T.meta, { marginTop: 2, lineHeight: 17 }]}>{meta}</Text>
          {pct != null ? <View style={s.wbar}><View style={[s.wfill, { width: pct + '%' }]} /></View> : null}
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={moreLabel} hitSlop={8} onPress={onMore} style={s.more}>
        <Text style={s.moreTxt}>•••</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  head: { backgroundColor: C.surface2, borderRadius: R.md, padding: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  dayLine: { ...T.sub, fontSize: 16 } as object,
  barRow: { flexDirection: 'row', alignItems: 'center', gap: S[3], marginTop: S[3] },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.surface3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: C.gold },
  dayNav: { flexDirection: 'row', alignItems: 'center', gap: S[1] },
  navBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  navArrow: { color: C.gold, fontSize: 22, fontWeight: '600', marginTop: -2 },
  navLbl: { ...T.meta, color: C.text2, minWidth: 74, textAlign: 'center' } as object,
  empty: { ...T.sub, paddingVertical: S[2] } as object,
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  hit: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, paddingVertical: S[2] },
  mark: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.6, borderColor: C.text3, alignItems: 'center', justifyContent: 'center' },
  markOn: { backgroundColor: C.gold, borderColor: C.gold },
  more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  moreTxt: { color: C.text3, fontSize: 12, letterSpacing: 1 },
  wbar: { height: 4, borderRadius: 2, backgroundColor: C.surface3, overflow: 'hidden', marginTop: S[2] },
  wfill: { height: 4, borderRadius: 2, backgroundColor: C.gold },
  add: { alignSelf: 'flex-start', paddingHorizontal: 0, marginTop: S[1] },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  dayC: { alignItems: 'center', gap: 6, minWidth: 40, minHeight: 52, justifyContent: 'center' },
  dayDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.6, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  dotAll: { backgroundColor: C.gold, borderColor: C.gold },
  dotSome: { borderColor: C.gold },
  dayCl: { ...T.meta, fontSize: 12 } as object,
  notes: { ...T.why, marginTop: S[6] } as object,
});
