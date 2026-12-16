// Plan (index.html renderPlan): the week, one row a day. A week switcher (step, pick a nearby
// week, back to this week), the week's Outcomes, the seven days (readiness, what's planned, the
// calendar's first event, a constraint mark; today's row with its strip), and Meal ideas.
// A day opens the Day Plan; an outcome or a meal idea opens its own sheet. ?week= opens on a week.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../../data/firebase';
import { useStore } from '../../data/store';
import { useList } from '../../data/live';
import { Check, SectionHead, Toast } from '../../ui/parts';
import { choose } from '../../ui/choose';
import { C, R, S, T } from '../../ui/theme';
import { addDays } from '../../core/dates';
import type { Action, Plan } from '../../core/types';
import { weekOf } from '../../core/sheet';
import { TYPE_LABEL } from '../../core/flow';
import { planMeals } from '../../core/meals';
import { nutritionShown, planReadiness } from '../../core/training';
import { calShownEvents } from '../../core/hiddenEvents';
import {
  AreaGoal, calLine, daySummary, dayNumLabel, dowLabel, outcomeGroups, outcomeMeta, relativeWeekLabel, startsOnOf, weekDays,
  weekOutcomes, WeekOutcome, weekRangeLabel,
} from '../../core/plan';

const READY = { planned: 'Planned', draft: 'Draft', unplanned: 'Unplanned' } as const;

export default function PlanTab() {
  const { today, presets, notice, clearNotice } = useStore();
  const startsOn = startsOnOf(presets as never);
  const thisWeek = weekOf(today, startsOn);
  const [ws, setWs] = useState(thisWeek);
  // a link to a week (the Sunday review's "Plan next week": ?week=<a date in it>) opens on it
  const { week: linkWeek } = useLocalSearchParams<{ week?: string }>();
  useEffect(() => {
    if (linkWeek && /^\d{4}-\d{2}-\d{2}$/.test(String(linkWeek))) { setWs(weekOf(String(linkWeek), startsOn)); router.setParams({ week: undefined }); }
  }, [linkWeek, startsOn]);
  const days = useMemo(() => weekDays(ws), [ws]);
  const end = days[6];

  // the week's records, live while it's shown
  const [plans, setPlans] = useState<Record<string, Plan>>({});
  const [acts, setActs] = useState<Action[]>([]);
  const [cal, setCal] = useState<Record<string, unknown[]>>({});
  useEffect(() => {
    const err = () => {};
    const stops = [
      fb.watchPlans(ws, end, setPlans, err),
      fb.watchRangeActions(ws, end, setActs, err),
      fb.watchCalendarDays(ws, end, setCal, err),
    ];
    return () => stops.forEach((f) => f());
  }, [ws, end]);
  const weeks = useList<{ outcomes?: WeekOutcome[] }>('ledger_weeks');
  const goals = useList<AreaGoal>('ledger_priorities');
  const ideas = useList<{ text?: string; createdAt?: string }>('ledger_meals');

  const week = (weeks || []).find((w) => w.id === ws) || null;
  const outs = weekOutcomes(week);
  const doneN = outs.filter((o) => o.result === 'done').length;
  const past = end < today;
  const activeGoals = (goals || []).filter((g) => (g.status || 'active') === 'active');
  const isThis = ws === thisWeek;

  async function pickWeek() {
    const opts: string[] = [], starts: string[] = [];
    for (let i = -4; i <= 8; i++) { const st = addDays(thisWeek, i * 7); starts.push(st); opts.push(relativeWeekLabel(st, today, startsOn) + ' · ' + weekRangeLabel(st)); }
    const i = await choose('Go to week', opts, starts.indexOf(ws));
    if (i >= 0) setWs(starts[i]);
  }

  return (
    <SafeAreaView style={s.fill} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Text style={[T.title, { marginTop: S[2] }]} accessibilityRole="header">Plan</Text>

        <View style={s.switch}>
          <Pressable onPress={() => setWs(addDays(ws, -7))} hitSlop={8} style={s.step} accessibilityRole="button" accessibilityLabel="Previous week">
            <Text style={s.stepText}>‹</Text>
          </Pressable>
          <Pressable onPress={pickWeek} style={s.pick} accessibilityRole="button" accessibilityLabel={relativeWeekLabel(ws, today, startsOn) + ', ' + weekRangeLabel(ws) + '. Choose a week'}>
            <Text style={[T.body, { fontWeight: '600' }]}>{relativeWeekLabel(ws, today, startsOn)}</Text>
            <Text style={T.meta}>{weekRangeLabel(ws) + '  ⌄'}</Text>
          </Pressable>
          <Pressable onPress={() => setWs(addDays(ws, 7))} hitSlop={8} style={s.step} accessibilityRole="button" accessibilityLabel="Next week">
            <Text style={s.stepText}>›</Text>
          </Pressable>
        </View>
        {!isThis ? (
          <Pressable onPress={() => setWs(thisWeek)} style={s.back} accessibilityRole="button"><Text style={s.link}>Back to this week</Text></Pressable>
        ) : null}

        <SectionHead
          label="Outcomes"
          value={outs.length ? (doneN ? doneN + ' of ' + outs.length + ' done' : String(outs.length)) : ''}
          right={(
            <Pressable onPress={() => router.push({ pathname: '/outcome', params: { ws } })} hitSlop={10} accessibilityRole="button" accessibilityLabel="Add an outcome">
              <Text style={s.link}>+ Outcome</Text>
            </Pressable>
          )}
        />
        {!outs.length ? (
          <Text style={[T.meta, { marginBottom: S[3] }]}>
            {past ? 'No outcomes were set for this week.'
              : activeGoals.length ? 'What will this week move? Name an outcome or two for each goal you’re working on.'
              : 'Set your goals in Ledger (Me → Goals), then name what this week moves.'}
          </Text>
        ) : outcomeGroups(outs, goals || []).map((g, gi) => (
          <View key={gi}>
            {g.label ? <Text style={[T.label, { marginTop: gi ? S[3] : 0, marginBottom: S[1] }]}>{g.label}</Text> : null}
            {g.items.map((o) => (
              <Pressable
                key={o.id} onPress={() => router.push({ pathname: '/outcome', params: { ws, id: o.id } })}
                style={({ pressed }) => [s.outRow, pressed && { opacity: 0.6 }]} accessibilityRole="button"
              >
                <View style={[s.mark, o.result === 'done' && s.markDone, o.result === 'partly' && s.markPartly]}>
                  {o.result === 'done' ? <Check size={12} /> : <Text style={{ color: o.result ? C.text2 : C.text3, fontSize: 12 }}>{o.result === 'partly' ? '◐' : o.result === 'not' ? '–' : ''}</Text>}
                </View>
                <View style={{ flex: 1, paddingVertical: S[3] }}>
                  <Text style={[T.body, o.result === 'not' && { color: C.text3 }]}>{o.text}</Text>
                  {outcomeMeta(o, goals || [], acts) ? <Text style={T.meta} numberOfLines={1}>{outcomeMeta(o, goals || [], acts)}</Text> : null}
                </View>
                <Text style={s.chev}>›</Text>
              </Pressable>
            ))}
          </View>
        ))}

        <View style={{ marginTop: S[6] }}>
          {days.map((d) => (
            <DayRow key={d} date={d} today={today} plan={plans[d] || null} acts={acts.filter((c) => c.date === d)} events={calShownEvents(cal[d] || [], plans[d] || null)} />
          ))}
        </View>

        <SectionHead
          label="Meal ideas"
          right={(
            <Pressable onPress={() => router.push('/meal-idea')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Add a meal idea">
              <Text style={s.link}>+ Idea</Text>
            </Pressable>
          )}
        />
        {!(ideas || []).length ? <Text style={T.meta}>No meal ideas yet.</Text> : null}
        {(ideas || []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).map((m) => {
          const ls = String(m.text || '').trim().split('\n');
          return (
            <Pressable key={m.id} onPress={() => router.push({ pathname: '/meal-idea', params: { id: m.id } })} style={({ pressed }) => [s.ideaRow, pressed && { opacity: 0.6 }]} accessibilityRole="button">
              <View style={{ flex: 1, paddingVertical: S[3] }}>
                <Text style={T.body}>{ls[0]}</Text>
                {ls[1] ? <Text style={T.meta} numberOfLines={2}>{ls.slice(1).join(' · ')}</Text> : null}
              </View>
              <Text style={s.chev}>›</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Toast msg={notice} onDone={clearNotice} aboveTabs />
    </SafeAreaView>
  );
}

function DayRow({ date, today, plan, acts, events }: { date: string; today: string; plan: Plan | null; acts: Action[]; events: unknown[] }) {
  const isToday = date === today;
  const sum = daySummary(plan, acts, date);
  const ready = planReadiness(plan, acts.length > 0);
  const cl = calLine(events as never);
  const sub = isToday && sum.cats ? sum.cats : sum.sub;
  const title = isToday && sum.empty ? 'An open day' : sum.title;
  const types = (plan && !plan.restDay ? plan.trainingTypes || [] : []).filter((t) => TYPE_LABEL[t]);
  const det = ((plan && plan.trainingDetails) || {}) as Record<string, { completed?: boolean }>;
  const meals = planMeals(plan, date);
  const nut = nutritionShown(plan as never);
  const doneActs = acts.filter((c) => c.status === 'completed').length;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/plan-day', params: { date } })}
      style={({ pressed }) => [s.day, isToday && s.dayToday, pressed && { opacity: 0.7 }]}
      accessibilityRole="button" accessibilityLabel={dowLabel(date) + ' ' + dayNumLabel(date) + ', ' + READY[ready] + ', ' + title}
    >
      <View style={s.dayTop}>
        <View style={s.dateCol}>
          <Text style={[s.dow, isToday && { color: C.gold }]}>{dowLabel(date)}</Text>
          <Text style={T.meta}>{dayNumLabel(date)}</Text>
          <View style={[s.badge, ready === 'planned' && s.badgeOn, ready === 'unplanned' && { borderColor: 'transparent' }]}>
            <Text style={[s.badgeText, ready === 'planned' && { color: C.ink }]}>{(ready === 'planned' ? '✓ ' : '') + READY[ready]}</Text>
          </View>
        </View>
        <View style={s.sep} />
        <View style={{ flex: 1 }}>
          <Text style={[T.body, sum.empty && { color: C.text3 }]}>{title}</Text>
          {sub ? <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={2}>{sub}</Text> : null}
          {cl ? <Text style={[T.meta, { marginTop: 4, color: C.text2 }]} numberOfLines={1}>{'▦ ' + cl}</Text> : null}
        </View>
        {sum.constraint ? <Text style={s.rb} accessibilityLabel="Constraint noted">⛰</Text> : null}
        <Text style={s.chev}>›</Text>
      </View>
      {isToday && (acts.length || types.length || nut || meals.length || (plan && plan.roadblocks)) ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.strip}>
          {acts.length ? (
            <Pressable onPress={() => router.navigate('/')} style={s.chip} accessibilityRole="button" accessibilityLabel={acts.length + ' actions, open Today'}>
              <Text style={[s.chipText, doneActs === acts.length && { color: C.gold }]}>{(doneActs === acts.length ? '✓ ' : '') + acts.length + (acts.length === 1 ? ' action' : ' actions')}</Text>
            </Pressable>
          ) : null}
          {types.map((t) => (
            <Pressable key={t} onPress={() => router.push({ pathname: '/training', params: { type: t, date } })} style={s.chip} accessibilityRole="button" accessibilityLabel={(det[t] && det[t].completed ? 'Logged: ' : 'Log ') + TYPE_LABEL[t]}>
              <Text style={[s.chipText, det[t] && det[t].completed && { color: C.gold }]}>{(det[t] && det[t].completed ? '✓ ' : '') + TYPE_LABEL[t]}</Text>
            </Pressable>
          ))}
          {nut ? <View style={s.chip}><Text style={s.chipText}>{nut}</Text></View> : null}
          {meals.length ? (
            <Pressable onPress={() => router.push('/meals')} style={s.chip} accessibilityRole="button"><Text style={s.chipText}>{meals.length + (meals.length === 1 ? ' meal' : ' meals')}</Text></Pressable>
          ) : null}
          {plan && plan.roadblocks ? <View style={[s.chip, { maxWidth: 220 }]}><Text style={[s.chipText, { color: C.danger }]} numberOfLines={1}>{'⛰ ' + String(plan.roadblocks)}</Text></View> : null}
        </ScrollView>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  scroll: { paddingHorizontal: S[4], paddingBottom: 120 },
  switch: { flexDirection: 'row', alignItems: 'center', marginTop: S[4], marginBottom: S[2], backgroundColor: C.surface, borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  step: { width: 48, height: 56, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: C.text2, fontSize: 26, lineHeight: 28 },
  pick: { flex: 1, alignItems: 'center', paddingVertical: S[2] },
  back: { alignSelf: 'center', minHeight: 36, justifyContent: 'center', marginBottom: S[2] },
  link: { color: C.gold, fontSize: 14, fontWeight: '600' },
  chev: { color: C.text3, fontSize: 20 },
  outRow: { flexDirection: 'row', alignItems: 'center', gap: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  mark: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.4, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  markDone: { backgroundColor: C.gold, borderColor: C.gold },
  markPartly: { borderColor: C.gold2 },
  day: { backgroundColor: C.surface, borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, padding: S[4], marginBottom: S[2] },
  dayToday: { borderColor: C.gold2 },
  dayTop: { flexDirection: 'row', alignItems: 'center', gap: S[3] },
  dateCol: { width: 74 },
  dow: { color: C.text, fontSize: 15, fontWeight: '600' },
  sep: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: C.line2 },
  badge: { alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 9, borderWidth: 1, borderColor: C.line2 },
  badgeOn: { backgroundColor: C.gold, borderColor: C.gold },
  badgeText: { color: C.text2, fontSize: 11, fontWeight: '600' },
  rb: { color: C.danger, fontSize: 13 },
  strip: { gap: S[2], marginTop: S[3], paddingLeft: 74 + S[3] * 2 },
  chip: { minHeight: 32, paddingHorizontal: 11, borderRadius: 16, backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, justifyContent: 'center' },
  chipText: { color: C.text2, fontSize: 13, fontWeight: '500' },
  ideaRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
