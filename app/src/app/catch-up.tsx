// Catch-up (index.html openCatchUpSheet and openCatchUpTrainingPicker): closing a past day by
// marking what actually happened. Every block is read from what Ledger already holds for that
// date (its Actions, training, nutrition, a possible exposure, life context); the sheet only adds
// the overall day and the journal, merged into ledger_day_status/<date>. ?date= opens that day;
// without it, the oldest day still waiting. An errand (an Action, the nutrition record, a training
// log, symptoms, life context) keeps the answers as a draft and opens over this sheet; coming back,
// the blocks re-read the live records.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { restoreDayRecord, saveDayStatus, watchDayRecords } from '../data/catchup';
import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { useDayPlan } from '../data/day';
import { Button, Check, SheetHead, Toast, ToastMsg } from '../ui/parts';
import { choose } from '../ui/choose';
import { useOpenAction } from '../ui/openAction';
import { C, R, S, T } from '../ui/theme';
import { addDays } from '../core/dates';
import { actionStateLabel, categoryOf, moveTargets } from '../core/actions';
import { completedDetails } from '../core/training';
import {
  DAY_RATING_LABEL, Sess, TRAINING_TYPES, TYPE_LABEL, lcAreasLabel, lcCategoryLabel, lcSpanLabel, lifeContextFor, sessionDetailText,
} from '../core/me';
import {
  Answers, COMMITMENT_STATUS_LABEL, CU_JOURNAL_PROMPTS, DayRec, actionsLine, addPrompt, catchUpSnapshot, closePatch, computeCatchUpDates, cuActionOpen,
  cuListActs, dayMisses, dayMissesSentence, exposureLabel, isWaiting, laterPatch, liveNutrition, liveTraining, plannedSeed, plural, reviewDayWord,
  reviewMoveTarget, shortDayLabel, skipPatch, timeLabel,
} from '../core/catchup';
import type { Action, Plan } from '../core/types';
import { DAY_STATUS_MINIMUM, DAY_STATUS_MINIMUM_LABEL, minimumPreselect } from '../core/minimum';

type Opt = { value: string; label: string };
const TRAINING_OPTS: Opt[] = [{ value: 'logged', label: 'Logged' }, { value: 'none', label: 'Didn\'t train' }, { value: 'unknown', label: 'Unknown' }];
const NUTRITION_OPTS: Opt[] = [{ value: 'in_progress', label: 'In progress' }, { value: 'closed', label: 'Closed' }, { value: 'unknown', label: 'Unknown' }];
const STATUS_OPTS: Opt[] = [
  { value: 'completed', label: 'Completed' }, { value: 'partial', label: 'Partially completed' }, { value: 'disrupted', label: 'Disrupted' },
  { value: DAY_STATUS_MINIMUM, label: DAY_STATUS_MINIMUM_LABEL }, { value: 'unknown', label: 'Unknown' },
];
const categoryLabel = (k: unknown) => (categoryOf(String(k || '')) || { label: 'Other' }).label;

export default function CatchUp() {
  const p = useLocalSearchParams<{ date?: string }>();
  const { today, toggle, moveTo, say, findAction } = useStore();
  const { sessions, actions, lifeContext, loaded } = useMe();
  const openAction = useOpenAction();
  const [picked, setPicked] = useState<string | null>(p.date ? String(p.date) : null);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const tell = useCallback((text: string) => setToast({ text, key: Date.now() }), []);

  // the last seven days' plans and records (what's still waiting), and the open day's
  const from = addDays(today, -7), yesterday = addDays(today, -1);
  const [plans, setPlans] = useState<Record<string, Plan> | null>(null);
  const [recs, setRecs] = useState<Record<string, DayRec> | null>(null);
  const lo = picked && picked < from ? picked : from;
  const hi = picked && picked > today ? picked : today;
  useEffect(() => fb.watchPlans(from, yesterday, setPlans, () => setPlans({})), [from, yesterday]);
  useEffect(() => watchDayRecords(lo, hi, setRecs, () => setRecs({})), [lo, hi]);
  const pending = useMemo(() => (plans && recs ? computeCatchUpDates(today, plans, actions, recs) : []), [today, plans, actions, recs]);
  const ready = loaded && plans != null && recs != null;
  const date = picked || (ready ? pending[0] || null : null);

  if (!ready) return <View style={s.wrap}><SheetHead title="Catch-up" onClose={() => router.back()} /></View>;
  if (!date) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Catch-up" sub="Nothing left to close." onClose={() => router.back()} />
        <Text style={s.empty}>All caught up</Text>
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <Day
        key={date} date={date} today={today} rec={recs![date] || null} recs={recs!} pending={pending}
        sessions={sessions} actions={actions} lifeContext={lifeContext} tell={tell}
        onNext={(d) => setPicked(d)} toggle={toggle} moveTo={moveTo} say={say} findAction={findAction} openAction={openAction}
      />
      <Toast msg={toast} onDone={() => setToast(null)} />
    </View>
  );
}

interface DayProps {
  date: string; today: string; rec: DayRec | null; recs: Record<string, DayRec>; pending: string[]; sessions: Sess[]; actions: Action[];
  lifeContext: ReturnType<typeof useMe>['lifeContext']; onNext: (d: string) => void; tell: (t: string) => void;
  toggle: (c: Action) => Promise<void>; moveTo: (c: Action, d: string) => Promise<void>; say: (t: string, undo?: () => void) => void;
  findAction: (id: string) => Action | null; openAction: (c: Action) => void;
}
// the day's plan first, so the answers start from the whole record
function Day(props: DayProps) {
  const { plan, have } = useDayPlan(props.date);
  if (!have) return <View style={s.wrap}><SheetHead title={props.date === props.today ? 'Review today' : 'Catch-up'} onClose={() => router.back()} /></View>;
  return <Review {...props} plan={plan} />;
}

function Review({ date, today, rec, recs, pending, sessions, actions, lifeContext, onNext, tell, toggle, moveTo, say, findAction, openAction, plan }: DayProps & { plan: Plan | null }) {
  const snap = catchUpSnapshot(date, rec, plan, actions, sessions);
  // local answers, committed on save; seeded from the day record as it is when the day opens
  const [ans, setAns] = useState<Answers>(() => ({ status: minimumPreselect(snap.status, plan) as Answers['status'], notes: snap.notes, trainingState: snap.trainingState, nutritionState: snap.nutritionState }));
  const answers: Answers = { ...ans, trainingState: liveTraining(snap, ans.trainingState), nutritionState: liveNutrition(snap, ans.nutritionState) };
  const [picking, setPicking] = useState(false);

  const isToday = date === today;
  const others = pending.filter((x) => x !== date);
  const target = reviewMoveTarget(date, today), targetWord = reviewDayWord(target, today);
  const openActs = cuListActs(snap.actions);
  const movable = openActs.filter((c) => c.status !== 'completed').length;
  const fresh = (c: Action) => findAction(c.id) || actions.find((x) => x.id === c.id) || c;
  const toggleSeg = (k: keyof Answers, v: string) => setAns((a) => ({ ...a, ...answers, [k]: answers[k] === v ? null : v }));

  // every errand keeps the review's answers as a draft, then opens over this sheet
  function leave(go: () => void) { saveDayStatus(date, laterPatch(answers, snap)); go(); }

  function done(c: Action) {
    const f = fresh(c);
    // a conversation's Action asks what happens next (its sheet opens over this one)
    if (f.conversationId) { leave(() => { if (f.status !== 'completed') toggle(f); }); return; }
    if (f.status !== 'completed') toggle(f);
    tell('Done');
  }
  function move(c: Action) { moveTo(fresh(c), target); tell('Moved to ' + targetWord); }
  function keep(c: Action) {
    const f = fresh(c);
    moveTo(f, target);
    tell('Moved to ' + targetWord + ' · ' + actionStateLabel(f).toLowerCase());
  }
  function moveAll() {
    let n = 0;
    openActs.forEach((c) => { const f = fresh(c); if (f.status !== 'completed' && f.date === date) { moveTo(f, target); n++; } });
    tell(plural(n, 'action') + ' moved to ' + targetWord);
  }
  async function anotherDay(c: Action) {
    const days = moveTargets(today);
    const i = await choose('Move to', [...days.map((d) => d.label), 'Another date…']);
    if (i < 0) return;
    if (i < days.length) { moveTo(fresh(c), days[i].date); tell('Moved to ' + reviewDayWord(days[i].date, today)); }
    else leave(() => openAction(fresh(c)));
  }
  async function plannedDone(t: string) {
    if (!(t in TYPE_LABEL)) return;
    setPicking(false);
    const now = new Date().toISOString();
    saveDayStatus(date, laterPatch(answers, snap));
    const id = await fb.saveSession(null, { ...plannedSeed(snap.plannedDetails, t, date), createdAt: now });
    fb.setPlanFields(date, plan, { trainingDetails: completedDetails(plan, t, id, now) });
    tell(TYPE_LABEL[t] + ' logged');
  }
  const answer = (patch: DayRec) => saveDayStatus(date, { ...laterPatch(answers, snap), ...patch });

  function later() { saveDayStatus(date, laterPatch(answers, snap)); router.back(); }
  function skipAll() {
    const dates = pending.includes(date) ? pending.slice() : [...pending, date];
    const now = new Date().toISOString(), before: Record<string, DayRec | null> = {};
    dates.forEach((d) => {
      const r = recs[d] || null;
      before[d] = r ? { ...r } : null;
      saveDayStatus(d, skipPatch(r, d === date ? laterPatch(answers, snap) : {}, now));
    });
    router.back();
    say(plural(dates.length, 'day') + ' skipped', () => { dates.forEach((d) => restoreDayRecord(d, before[d])); });
  }
  function close() {
    saveDayStatus(date, closePatch(answers, snap, new Date().toISOString()));
    // closed, said once; then the next day still open, oldest first, or back
    const closedLabel = date === addDays(today, -1) ? 'Yesterday' : shortDayLabel(date);
    if (others.length) {
      tell(closedLabel + ' is closed · next, ' + shortDayLabel(others[0]));
      onNext(others[0]);
    } else {
      router.back();
      say(closedLabel + ' is closed');
    }
  }

  const waiting = pending.includes(date) ? pending : [...pending, date];
  const lcList = lifeContextFor(lifeContext, date, today);
  const misses = dayMisses(date, plan, sessions, actions);
  const nutritionClosed = !!(snap.nutrition && snap.nutrition.closed);
  const line = actionsLine(snap);

  const plannedRows = snap.plannedOpen.map((t) => {
    const detail = sessionDetailText({ id: '', date, ...(snap.plannedDetails[t] || {}), type: t } as Sess);
    return (
      <View key={t}>
        <View style={s.row}>
          <View style={s.ring} />
          <View style={{ flex: 1 }}>
            <Text style={s.rowT}>{TYPE_LABEL[t]}</Text>
            <Text style={T.meta}>{'Planned' + (detail && detail !== 'Session logged' ? ' · ' + detail : '')}</Text>
          </View>
        </View>
        <View style={s.links}>
          <Link title="Done as planned" tick onPress={() => plannedDone(t)} />
          <Link title="Edit first" onPress={() => leave(() => router.push({ pathname: '/training', params: { type: t, date } }))} />
        </View>
      </View>
    );
  });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead
          title={isToday ? 'Review today' : 'Catch-up'}
          sub={snap.windDownAt ? 'This day is already reviewed. Nothing here needs answering again.'
            : isToday ? 'Tick off or move what’s open, and say how the day went.'
              : 'Missing data isn\'t the same as failure — close the day by marking what actually happened.'}
          onClose={() => router.back()}
        />
        <View style={s.dayRow}>
          <Text style={s.day}>{shortDayLabel(date)}</Text>
          {others.length ? <Text style={s.more}>{others.length + ' more to close'}</Text> : null}
        </View>
        {snap.windDownAt ? <Resolved text={'Reviewed at ' + timeLabel(snap.windDownAt) + '.'} /> : null}

        {/* ---- Actions: that day's own records, each ticked, moved or opened ---- */}
        <Block title="Actions">
          {line.resolved ? <Resolved text={line.text} /> : <Text style={s.sub}>{line.text}</Text>}
          {openActs.map((c) => {
            const w = isWaiting(c);
            const sub = c.status === 'completed' ? 'Done' : w ? actionStateLabel(c) : cuActionOpen(c) ? categoryLabel(c.category)
              : [COMMITMENT_STATUS_LABEL[String(c.status)], categoryLabel(c.category)].filter(Boolean).join(' · ');
            return (
              <View key={c.id}>
                <Pressable accessibilityRole="button" accessibilityLabel={c.title + ', ' + sub} onPress={() => leave(() => openAction(fresh(c)))} style={({ pressed }) => [s.row, pressed && s.pressed]}>
                  {c.status === 'completed' ? <View style={s.tick}><Check size={12} /></View> : <View style={[s.ring, w && s.ringWait]} />}
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowT} numberOfLines={2}>{c.title}</Text>
                    {sub ? <Text style={T.meta}>{sub}</Text> : null}
                  </View>
                  <Text style={s.chev}>›</Text>
                </Pressable>
                {c.status === 'completed' ? null : w ? (
                  <View style={s.links}>
                    <Link title={'Keep waiting · ' + targetWord} onPress={() => keep(c)} />
                    <Link title="Another day" onPress={() => anotherDay(c)} />
                  </View>
                ) : (
                  <View style={s.links}>
                    <Link title="Done" tick onPress={() => done(c)} />
                    <Link title={targetWord.charAt(0).toUpperCase() + targetWord.slice(1)} label={'Move to ' + targetWord} onPress={() => move(c)} />
                    <Link title="Another day" onPress={() => anotherDay(c)} />
                  </View>
                )}
              </View>
            );
          })}
          {movable > 1 ? <Link title={'Move all ' + movable + ' unfinished to ' + targetWord + ' ›'} onPress={moveAll} block /> : null}
        </Block>

        {/* ---- Training: a log is the answer, not a question ---- */}
        <Block title="Training">
          {snap.trainingLogged ? (
            <>
              {snap.trainingSessions.map((t) => (
                <Pressable key={t.id} accessibilityRole="button" onPress={() => leave(() => router.push({ pathname: '/training', params: { type: t.type, date, id: t.id } }))} style={({ pressed }) => [s.row, pressed && s.pressed]}>
                  <View style={s.tick}><Check size={12} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowT}>{TYPE_LABEL[t.type] || t.type}</Text>
                    <Text style={T.meta} numberOfLines={2}>{sessionDetailText(t, sessions)}</Text>
                  </View>
                  <Text style={s.chev}>›</Text>
                </Pressable>
              ))}
              {plannedRows}
              {snap.plannedOpen.length ? null : <Resolved text="Training logged." />}
            </>
          ) : (
            <>
              <Seg opts={TRAINING_OPTS} value={answers.trainingState} onPick={(v) => toggleSeg('trainingState', v)} />
              {plannedRows}
              {answers.trainingState === 'logged' && !picking
                ? <Link title={(snap.plannedOpen.length ? 'Another session' : 'Add the session') + ' ›'} onPress={() => setPicking(true)} block /> : null}
            </>
          )}
          {picking ? (
            // Catch-up never logs training itself: it hands over to the activity form for that date
            <View style={s.picker}>
              <Text style={s.rowT}>Log training</Text>
              <Text style={T.meta}>{'For ' + shortDayLabel(date)}</Text>
              <View style={s.grid}>
                {TRAINING_TYPES.map((t) => (
                  <Pressable key={t} accessibilityRole="button" onPress={() => { setPicking(false); leave(() => router.push({ pathname: '/training', params: { type: t, date } })); }} style={({ pressed }) => [s.gridBtn, pressed && s.pressed]}>
                    <Text style={s.gridT}>{TYPE_LABEL[t]}</Text>
                  </Pressable>
                ))}
              </View>
              <Button title="Back to catch-up" kind="quiet" onPress={() => setPicking(false)} style={{ marginTop: S[3] }} />
            </View>
          ) : null}
        </Block>

        {/* ---- Nutrition: the real lifecycle state, and the way into that day's record ---- */}
        <Block title="Nutrition">
          {nutritionClosed
            ? <Resolved text={'Closed for the day' + (snap.nutrition!.dayRating ? ' · ' + DAY_RATING_LABEL[String(snap.nutrition!.dayRating)] : '') + '.'} />
            : <Seg opts={NUTRITION_OPTS} value={answers.nutritionState} onPick={(v) => toggleSeg('nutritionState', v)} />}
          <Link title={(snap.nutrition ? 'Open nutrition' : 'Start nutrition') + ' ›'} onPress={() => leave(() => router.push({ pathname: '/nutrition', params: { date } }))} block />
        </Block>

        {/* ---- a possible exposure: asked, never assumed; the answer is dated the next day ---- */}
        {snap.exposure ? (
          <Block title="Possible gluten exposure">
            <Text style={s.sub}>{exposureLabel(snap.exposure)}</Text>
            {snap.symptomsNextDay.length ? snap.symptomsNextDay.map((ep) => (
              <Pressable key={ep.id} accessibilityRole="button" onPress={() => leave(() => router.push({ pathname: '/symptom', params: { id: ep.id } }))} style={({ pressed }) => [s.row, pressed && s.pressed]}>
                <View style={s.tick}><Check size={12} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowT}>{'Symptoms on ' + shortDayLabel(ep.date)}</Text>
                  <Text style={T.meta} numberOfLines={2}>{sessionDetailText(ep, sessions)}</Text>
                </View>
                <Text style={s.chev}>›</Text>
              </Pressable>
            )) : snap.rec.symptomsChecked ? (
              <Text style={s.quiet}>{snap.rec.symptomsUnknown ? 'Marked not sure.' : 'No symptoms recorded.'}</Text>
            ) : (
              <>
                <Text style={s.quiet}>How did you feel afterwards?</Text>
                <View style={s.seg}>
                  <SegBtn title="No symptoms" on={false} onPress={() => answer({ symptomsChecked: true })} />
                  <SegBtn title="Log symptoms" on={false} onPress={() => {
                    answer({ symptomsChecked: true });
                    // symptoms after an exposure are usually noticed the following morning
                    router.push({ pathname: '/symptom', params: { date: addDays(date, 1), exposureId: snap.exposure!.id } });
                  }} />
                  <SegBtn title="Not sure" on={false} onPress={() => answer({ symptomsChecked: true, symptomsUnknown: true })} />
                </View>
              </>
            )}
          </Block>
        ) : null}

        {/* ---- what affected the day: optional, never a gate ---- */}
        <Block title="Life context">
          {misses.length ? <Text style={s.sub}>{dayMissesSentence(misses)}</Text> : null}
          <Text style={s.quiet}>{misses.length && !lcList.length ? 'Was there anything that affected your day?' : 'Anything that affected your day?'}</Text>
          {lcList.length ? (
            <>
              {lcList.map((r) => (
                <Pressable key={r.id} accessibilityRole="button" onPress={() => leave(() => router.push({ pathname: '/life-context', params: { id: r.id } }))} style={({ pressed }) => [s.row, pressed && s.pressed]}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowT}>{lcCategoryLabel(r)}</Text>
                    <Text style={T.meta}>{lcSpanLabel(r, today) + ' · ' + lcAreasLabel(r)}</Text>
                  </View>
                  <Text style={{ color: C.gold, fontWeight: '600' }}>Edit</Text>
                </Pressable>
              ))}
              <Link title="Add another" onPress={() => leave(() => router.push({ pathname: '/life-context', params: { date } }))} />
            </>
          ) : snap.rec.lifeContextNone ? (
            <View style={s.links}>
              <Text style={[s.sub, { marginTop: 0 }]}>Nothing added.</Text>
              <Link title="Add context" onPress={() => leave(() => router.push({ pathname: '/life-context', params: { date } }))} />
            </View>
          ) : (
            <View style={s.links}>
              <Link title="Add context" onPress={() => leave(() => router.push({ pathname: '/life-context', params: { date } }))} />
              <Text style={T.meta}>·</Text>
              <Link title="Nothing to add" onPress={() => answer({ lifeContextNone: true })} />
            </View>
          )}
        </Block>

        {/* ---- the one judgement no record can make, and a few lines in his own words ---- */}
        <Block title="Overall day">
          <Seg opts={STATUS_OPTS} value={answers.status} onPick={(v) => toggleSeg('status', v)} twoUp />
          <View style={s.journalHead}>
            <Text style={s.rowT}>Journal</Text>
            <Text style={T.meta}>A few lines on how it went</Text>
          </View>
          <View style={s.prompts} accessibilityLabel="Start a line">
            {CU_JOURNAL_PROMPTS.map((q) => (
              <Pressable key={q.label} accessibilityRole="button" onPress={() => setAns((a) => ({ ...a, notes: addPrompt(a.notes, q.starter) }))} style={({ pressed }) => [s.prompt, pressed && s.pressed]}>
                <Text style={s.promptT}>{q.label}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={s.notes} value={ans.notes} onChangeText={(t) => setAns((a) => ({ ...a, notes: t }))} multiline accessibilityLabel="Journal"
            placeholder="What went well, what got in the way, what you’d keep for tomorrow…" placeholderTextColor={C.text3}
          />
        </Block>

        <Text style={s.foot}>Saves onto this day's record: action tally, training and nutrition state, overall status and journal.</Text>
        {waiting.length > 1 ? <Button title={'Skip all ' + waiting.length + ' days'} kind="quiet" onPress={skipAll} style={{ marginTop: S[4] }} /> : null}
        <Button
          title={snap.windDownAt ? 'Done' : 'Close ' + (isToday ? 'today' : date === addDays(today, -1) ? 'previous day' : 'this day')}
          onPress={close} style={{ marginTop: S[4] }}
        />
        <Button title="Save and finish later" kind="quiet" onPress={later} style={{ marginTop: S[2] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.block}>
      <Text style={s.blockT} accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}
// something Ledger already knows is reported, not asked
function Resolved({ text }: { text: string }) {
  return (
    <View style={s.resolved}>
      <View style={s.tick}><Check size={12} /></View>
      <Text style={[s.sub, { marginTop: 0, flex: 1 }]}>{text}</Text>
    </View>
  );
}
function Link({ title, onPress, tick, block, label }: { title: string; onPress: () => void; tick?: boolean; block?: boolean; label?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => [s.link, block && { alignSelf: 'flex-start', marginTop: S[2] }, pressed && { opacity: 0.6 }]}>
      {tick ? <Check size={13} color={C.gold} /> : null}
      <Text style={s.linkT}>{title}</Text>
    </Pressable>
  );
}
function SegBtn({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress} style={({ pressed }) => [s.segBtn, on && s.segOn, pressed && { opacity: 0.7 }]}>
      <Text style={[s.segT, on && { color: C.ink }]}>{title}</Text>
    </Pressable>
  );
}
// a choice that comes off again when tapped twice
function Seg({ opts, value, onPick, twoUp }: { opts: Opt[]; value: string | null; onPick: (v: string) => void; twoUp?: boolean }) {
  return (
    <View style={[s.seg, twoUp && { flexWrap: 'wrap' }]} accessibilityRole="radiogroup">
      {opts.map((o) => (
        <View key={o.value} style={twoUp ? { width: '48.5%' } : { flex: 1 }}>
          <SegBtn title={o.label} on={value === o.value} onPress={() => onPick(o.value)} />
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  empty: { ...T.sub, textAlign: 'center', marginTop: S[7] } as object,
  dayRow: { flexDirection: 'row', alignItems: 'baseline', gap: S[3], marginTop: S[4] },
  day: { fontSize: 17, fontWeight: '600', color: C.text },
  more: { ...T.meta, color: C.gold } as object,
  block: { marginTop: S[4], padding: S[4], borderRadius: R.md, backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  blockT: { fontSize: 16, fontWeight: '700', color: C.text, marginBottom: S[1] },
  sub: { ...T.sub, marginTop: S[1] } as object,
  quiet: { ...T.meta, marginTop: S[2] } as object,
  resolved: { flexDirection: 'row', alignItems: 'center', gap: S[2], marginTop: S[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48, paddingVertical: S[2], marginTop: S[1] },
  pressed: { opacity: 0.7 },
  rowT: { fontSize: 15, fontWeight: '600', color: C.text },
  chev: { color: C.text3, fontSize: 20 },
  tick: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.6, borderColor: C.text3 },
  ringWait: { borderStyle: 'dashed', borderColor: C.gold2 },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S[4], paddingLeft: 32, marginBottom: S[1] },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 },
  linkT: { color: C.gold, fontSize: 14, fontWeight: '600' },
  seg: { flexDirection: 'row', gap: S[2], marginTop: S[3] },
  segBtn: { minHeight: 40, borderRadius: R.sm, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S[2], marginBottom: S[2] },
  segOn: { backgroundColor: C.gold },
  segT: { color: C.text2, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  picker: { marginTop: S[3], paddingTop: S[3], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[3] },
  gridBtn: { width: '31.5%', minHeight: 56, borderRadius: R.sm, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  gridT: { color: C.text, fontSize: 14, fontWeight: '600' },
  journalHead: { flexDirection: 'row', alignItems: 'baseline', gap: S[2], marginTop: S[4] },
  prompts: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[2] },
  prompt: { borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, paddingHorizontal: S[3], minHeight: 32, justifyContent: 'center' },
  promptT: { color: C.text2, fontSize: 13 },
  notes: { marginTop: S[3], minHeight: 110, borderRadius: R.sm, backgroundColor: C.surface, color: C.text, fontSize: 15, padding: S[3], textAlignVertical: 'top' },
  foot: { ...T.meta, marginTop: S[5] } as object,
});
