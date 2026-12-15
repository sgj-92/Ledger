// A Progress detail (index.html openStatDetailSheet, openWeightDetailSheet, openStepsDetailSheet):
// ?type=weight is the weight trend (weigh-ins and the 7-day average, the strip, recent weigh-ins);
// ?type=steps the steps bars and strip; any other type the last eight calendar weeks and every
// entry. Each shows the goals it supports and the way into its Calendar days.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { getPref, setPref } from '../data/prefs';
import { Button, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { meGo } from '../ui/me/nav';
import { Card, Dot, LinkText, Segments, SessionRow, openSession, ms } from '../ui/me/parts';
import { Bars, Col, Legend, LineChart } from '../ui/me/charts';
import { PERIODS, Signals } from '../ui/me/Progress';
import { relativeDayLabel } from '../core/dates';
import { Period, TYPE_COLOR, evidenceSupports, fmtSteps, plural, shortDate } from '../core/me';
import { activeGoals, prioritySignals } from '../core/goals';
import { calendarLinkText, detailEntries, detailTitle, signedNum, stepsDetail, weeklyBuckets, weightDetail } from '../core/progress';

const isPeriod = (v: unknown): v is Period => v === 'week' || v === 'month' || v === 'quarter' || v === 'year';
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const wd = (ds: string) => WEEKDAY[new Date(ds + 'T00:00:00').getDay()];

export default function StatDetail() {
  const p = useLocalSearchParams<{ type?: string }>();
  const type = String(p.type || 'training');
  const { today } = useStore();
  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <SheetHead title={detailTitle(type)} onClose={() => router.back()} />
      {type === 'weight' ? <Weight today={today} /> : type === 'steps' ? <Steps today={today} /> : <Generic type={type} today={today} />}
    </ScrollView>
  );
}

// the goals this counts towards, and its days in the Calendar
function Links({ type, today }: { type: string; today: string }) {
  const me = useMe();
  const goals = activeGoals(me.goals).filter((g) => evidenceSupports(g.evidenceType, type));
  const cal = calendarLinkText(type);
  return (
    <View style={{ marginTop: S[4], gap: S[2] }}>
      {goals.map((g) => (
        <Card key={g.id} onPress={() => router.push({ pathname: '/goal', params: { id: g.id } })} label={'Supports ' + String(g.title || '')}>
          <Text style={st.kicker}>Supports</Text>
          <Text style={[T.body, { fontWeight: '600' }]}>{String(g.title || '')}</Text>
          <Signals lines={prioritySignals(me.ctx, g).slice(0, 1)} />
        </Card>
      ))}
      {cal ? <LinkText title={cal} onPress={() => { router.back(); meGo({ sub: 'calendar', filter: type, date: today }); }} /> : null}
    </View>
  );
}

function Generic({ type, today }: { type: string; today: string }) {
  const me = useMe();
  const entries = useMemo(() => detailEntries(me.sessions, type), [me.sessions, type]);
  const buckets = useMemo(() => weeklyBuckets(entries, today, me.so), [entries, today, me.so]);
  const color = type === 'training' ? C.gold : TYPE_COLOR[type] || C.gold;
  return (
    <>
      {entries.length ? (
        <Card>
          <Bars height={130} cols={buckets.map((b) => ({ key: b.ws, label: b.label, top: b.count ? String(b.count) : undefined, segs: [{ v: b.count, color }] }))} />
        </Card>
      ) : null}
      <Links type={type} today={today} />
      <View style={{ marginTop: S[4] }}>
        {entries.length ? entries.map((x, i) => (
          <React.Fragment key={x.id}>
            {i === 0 || entries[i - 1].date !== x.date ? <Text style={[T.meta, st.dayHead]}>{relativeDayLabel(x.date, today)}</Text> : null}
            <SessionRow s={x} all={me.sessions} today={today} />
          </React.Fragment>
        )) : <Text style={ms.empty}>Nothing logged yet</Text>}
      </View>
    </>
  );
}

function Strip({ items }: { items: { k: string; v: string; unit?: string; sub: string }[] }) {
  return (
    <View style={st.strip}>
      {items.map((x) => (
        <View key={x.k} style={st.stripItem}>
          <Text style={st.stripK}>{x.k}</Text>
          <Text style={st.stripV}>{x.v}{x.unit ? <Text style={st.stripU}>{x.unit}</Text> : null}</Text>
          <Text style={st.stripS}>{x.sub}</Text>
        </View>
      ))}
    </View>
  );
}

function usePeriod(key: string, fallback: Period): [Period, (p: Period) => void] {
  const [v, setV] = useState<Period>(() => { const x = getPref<string>(key); return isPeriod(x) ? x : fallback; });
  return [v, (p) => { setV(p); setPref(key, p); }];
}

function Weight({ today }: { today: string }) {
  const me = useMe();
  const [period, setPeriod] = usePeriod('weightPeriod', 'month');
  const [all, setAll] = useState(false);
  const w = useMemo(() => weightDetail(me.sessions, period, today), [me.sessions, period, today]);
  const recent = all ? w.recent : w.recent.slice(0, 6);
  return (
    <>
      <Segments items={PERIODS} value={period} onChange={setPeriod} />
      <Card style={{ marginTop: S[3] }}>
        <Text style={st.kicker}>{'Trend · ' + w.label}</Text>
        {w.trend != null
          ? <Text style={st.headline}><Text style={{ fontWeight: '700' }}>{signedNum(w.trend) + ' kg'}</Text> on the 7-day average</Text>
          : <Text style={st.headline}>{w.inWin.length ? 'Not enough weigh-ins yet to show a trend' : 'No weigh-ins in this period'}</Text>}
        {w.inWin.length ? (
          <>
            <LineChart
              points={w.inWin.map((x) => ({ date: x.date, value: x.kg }))} avg={w.avgPts} xFrom={w.start} xTo={w.end}
              fmt={(v) => String(Math.round(v * 10) / 10)} avgColor={TYPE_COLOR.weight}
              a11y={'Weight, ' + w.label + (w.trend != null ? ': ' + signedNum(w.trend) + ' kg on the 7-day average' : '')}
            />
            <Legend items={[{ color: C.text2, label: 'Weigh-in' }, { color: TYPE_COLOR.weight, label: '7-day average' }]} />
          </>
        ) : <Text style={ms.empty}>Log a weigh-in to start the chart.</Text>}
      </Card>
      <Strip items={[
        { k: 'Current weight', v: w.latest ? w.latest.kg.toFixed(1) : '—', unit: w.latest ? ' kg' : undefined, sub: w.latest ? relativeDayLabel(w.latest.date, today) + ', ' + shortDate(w.latest.date) : 'Nothing logged' },
        { k: '7-day average', v: w.avgNow != null ? w.avgNow.toFixed(1) : '—', unit: w.avgNow != null ? ' kg' : undefined, sub: w.avgNow != null ? 'from ' + plural(w.nInAvg, 'weigh-in') : 'No weigh-ins this week' },
        { k: 'Weekly check-in', v: w.checkIn != null ? signedNum(w.checkIn) : '—', unit: w.checkIn != null ? ' kg' : undefined, sub: w.checkIn != null ? 'average vs 7 days ago' : 'Needs a weigh-in in each of the last two weeks' },
      ]} />
      <Links type="weight" today={today} />
      <View style={st.listHead}>
        <Text style={[T.label, { flex: 1 }]}>Recent weigh-ins</Text>
        {w.recent.length > 6 ? <LinkText title={all ? 'Show fewer' : 'View all'} onPress={() => setAll(!all)} /> : null}
      </View>
      {recent.length ? recent.map((x) => (
        <Pressable key={x.date} accessibilityRole="button" onPress={() => openSession(x.session, today)} style={({ pressed }) => [st.row, pressed && { backgroundColor: C.surface2 }]}>
          <Dot color={TYPE_COLOR.weight} />
          <Text style={[T.body, { flex: 1 }]}>{shortDate(x.date)} <Text style={T.meta}>{wd(x.date)}</Text></Text>
          {x.rank === 1 ? <Text style={T.meta}>from Strength</Text> : null}
          <Text style={[T.body, st.val]}>{x.kg.toFixed(1) + ' kg'}</Text>
          <Text style={ms.chev}>›</Text>
        </Pressable>
      )) : <Text style={ms.empty}>No weigh-ins logged yet</Text>}
      <Button title="+ Log a weigh-in" kind="quiet" onPress={() => router.push('/weigh-in')} style={{ marginTop: S[5] }} />
    </>
  );
}

function Steps({ today }: { today: string }) {
  const me = useMe();
  const [period, setPeriod] = usePeriod('stepsPeriod', 'week');
  const d = useMemo(() => stepsDetail(me.sessions, period, today, me.so), [me.sessions, period, today, me.so]);
  const every = d.bars.length > 14 ? (period === 'month' ? 5 : 3) : 1;
  const cols: Col[] = d.bars.map((b, i) => ({
    key: b.key, a11y: b.title, label: i % every === 0 || i === d.bars.length - 1 ? b.label : '',
    segs: [{ v: b.value || 0, color: TYPE_COLOR.steps }],
  }));
  return (
    <>
      <Segments items={PERIODS} value={period} onChange={setPeriod} />
      <Card style={{ marginTop: S[3] }}>
        <Text style={st.kicker}>{d.kicker}</Text>
        <Bars height={150} cols={cols} />
      </Card>
      <Strip items={[
        { k: 'Average', v: fmtSteps(d.avg), sub: 'on logged days' },
        { k: 'Total', v: d.logged ? fmtSteps(d.total) : '—', sub: d.label.toLowerCase() },
        { k: 'Days logged', v: String(d.logged), unit: ' of ' + d.days, sub: 'unlogged days are left out' },
      ]} />
      <Links type="steps" today={today} />
      <View style={st.listHead}><Text style={T.label}>Recent days</Text></View>
      {d.recent.length ? d.recent.map((x) => (
        <Pressable key={x.date} accessibilityRole="button" onPress={() => router.push({ pathname: '/steps', params: { date: x.date } })}
          style={({ pressed }) => [st.row, pressed && { backgroundColor: C.surface2 }]}>
          <Dot color={TYPE_COLOR.steps} />
          <Text style={[T.body, { flex: 1 }]}>{shortDate(x.date)} <Text style={T.meta}>{wd(x.date)}</Text></Text>
          <Text style={[T.body, st.val]}>{fmtSteps(x.steps)}</Text>
          <Text style={ms.chev}>›</Text>
        </Pressable>
      )) : <Text style={ms.empty}>No steps logged in this period</Text>}
      <Button title="+ Log steps" kind="quiet" onPress={() => router.push('/steps')} style={{ marginTop: S[5] }} />
    </>
  );
}

const st = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  kicker: { fontSize: 11, fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase', color: C.text3, marginBottom: 4 },
  headline: { ...T.body, marginBottom: S[3] } as object,
  strip: { flexDirection: 'row', gap: S[2], marginTop: S[3] },
  stripItem: { flex: 1, backgroundColor: C.surface2, borderRadius: R.md, padding: S[3], gap: 2 },
  stripK: { fontSize: 11, color: C.text3 },
  stripV: { fontSize: 20, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] },
  stripU: { fontSize: 12, fontWeight: '400', color: C.text2 },
  stripS: { fontSize: 11, color: C.text3, lineHeight: 14 },
  listHead: { flexDirection: 'row', alignItems: 'center', marginTop: S[6], marginBottom: S[1], minHeight: 36 },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  dayHead: { marginTop: S[3], fontWeight: '600' },
  val: { fontVariant: ['tabular-nums'], fontWeight: '600' },
});
