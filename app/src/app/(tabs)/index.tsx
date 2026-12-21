// Today: the focus now, the focus block, Morning Prime and the day's Actions.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../../data/store';
import { SectionHead, Toast, ToastMsg } from '../../ui/parts';
import { ActionRow } from '../../ui/ActionRow';
import { useList } from '../../data/live';
import { C, R, S, T } from '../../ui/theme';
import { todayActions } from '../../core/actions';
import { sjBits } from '../../core/sj';
import type { SJRecord } from '../../core/sheet';
import { Action } from '../../core/types';
import { fmtDuration, longDayLabel, timeRangeLabel } from '../../core/dates';
import { focusActive, focusBlockLeft, focusBlockOf, focusBlockPhase, focusLeftMs, fmtClock } from '../../core/focus';
import { primeState, progressLabel } from '../../core/prime';
import { buildFlow } from '../../core/flow';
import { DonePastFold, FlowView, HideDoneToggle } from '../../ui/Flow';
import { FLOW_HIDE_DONE_PREF } from '../../core/flowDone';
import { getPref, setPref } from '../../data/prefs';
import { HiddenEvents } from '../../ui/HiddenEvents';
import { calHiddenEvents, calShownEvents } from '../../core/hiddenEvents';
import { Health } from '../../ui/Health';
import { WindDownCard } from '../../ui/WindDownCard';
import { DayUtils, ShareFoot } from '../../ui/DayUtils';
import { SprintHistory, SprintPanel, useSprints } from '../../ui/Sprint';
import { EverythingElse, MinimumBar, useMinimumToggle } from '../../ui/Minimum';
import { choose } from '../../ui/choose';
import { isMinimumAction, minimumDayOn } from '../../core/minimum';
import { primeSignatureOf, sigSignedLabel } from '../../core/signature';
import { SignatureMark } from '../../ui/Signature';

function useNow(ms: number): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

// the sign-in gate is the tabs' layout's; Today renders only for the owner
export default function Today() {
  const store = useStore();
  const { today, actions, plan, presets, focus, sessionTypes, events, backlog, loaded, error, toggle, notice, clearNotice } = store;
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [mode, setMode] = useState<'overview' | 'flow'>('overview');
  // the Flow widget opens Today on the Flow (ledgernative://?mode=flow)
  const { mode: modeParam } = useLocalSearchParams<{ mode?: string }>();
  useEffect(() => { if (modeParam === 'flow') setMode('flow'); }, [modeParam]);
  const now = useNow(1000);
  const minute = Math.floor(now / 60000);
  const sjRecs = useList<SJRecord>('ledger_sj');
  const live = useRef(actions);
  live.current = actions;

  const list = useMemo(() => todayActions(actions, today, plan), [actions, today, plan]);
  // a minimum day: the minimums' Actions lead; everything else folds away, untouched
  const minDay = minimumDayOn(plan);
  const [elseOpen, setElseOpen] = useState(false);
  const [dragging, setDragging] = useState(false);   // a Flow row is held: the page stays still
  const minOpen = minDay ? list.open.filter(isMinimumAction) : [];
  const minDone = minDay ? list.done.filter(isMinimumAction) : [];
  const rest = minDay
    ? { ...list, open: list.open.filter((c) => !isMinimumAction(c)), done: list.done.filter((c) => !isMinimumAction(c)), outstanding: Math.max(0, list.outstanding - minOpen.length) }
    : list;
  // the day's other Actions, any state (as index.html counts them)
  const restCount = rest.open.length + rest.done.length + rest.roadblocks.length;
  const primeSig = primeSignatureOf(plan);
  const prime = useMemo(() => primeState(presets, {
    plan, actions, dateStr: today, weighedIn: sessionTypes.includes('weight'), bodyPhoto: sessionTypes.includes('photo'),
  }), [presets, plan, actions, today, sessionTypes]);
  // the line moves on with the minute, not the second
  // Hide done and past: this phone's choice, as the web keeps it in localStorage
  const [hideDone, setHideDone] = useState(() => getPref<boolean>(FLOW_HIDE_DONE_PREF) === true);
  const toggleHideDone = () => { const next = !hideDone; setHideDone(next); setPref(FLOW_HIDE_DONE_PREF, next); };
  const flow = useMemo(() => buildFlow(actions, plan, calShownEvents(events, plan), today, today, new Date(minute * 60000), { hideDone }),
    [actions, plan, events, today, minute, hideDone]);
  const hiddenEvs = useMemo(() => calHiddenEvents(events, plan), [events, plan]);
  const fb = focusBlockOf(plan);
  const fbPhase = fb ? focusBlockPhase(fb, today, today, new Date(now)) : null;
  const fbAction = fb && fb.actionId ? actions.find((c) => c.id === fb.actionId) || null : null;
  const cur = focusActive(focus);
  const left = focusLeftMs(cur, now);
  const focusId = cur && cur.type === 'action' ? cur.sourceId || null : null;
  const sp = useSprints(today);
  // in Overview a sprint's thing already shows as the running sprint's Next, just below
  const sprintNow = !!cur && cur.type === 'sprint_item' && mode === 'overview' && !!sp.active && sp.active.id === cur.sourceId;
  // Minimum day and Reset sprint live in the ⋯ menu (Shaun, 2026-12-21: "This is taking up too much
  // of the screen real estate once it's finished and I'm onto getting through my day")
  const minToggle = useMinimumToggle();
  const openMenu = async () => {
    const canSprint = sp.loaded && !sp.active;
    const opts = ['Minimum day', ...(canSprint ? ['Reset sprint'] : []), 'Settings'];
    const i = await choose('Today', opts, minToggle.on ? 0 : -1);
    const pick = i < 0 ? '' : opts[i];
    if (pick === 'Minimum day') minToggle.flip();
    else if (pick === 'Reset sprint') router.push('/sprint');
    else if (pick === 'Settings') router.push('/settings');
  };
  // once Prime is done (or skipped) for the day, it and the focus block fold into one slim row
  const primeDone = !!prime.completedAt;
  const fbShown = !!fb && fbPhase !== 'after';
  const primeAt = (() => {
    const d = new Date(String((primeSig && primeSig.signedAt) || prime.completedAt || ''));
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => (n < 10 ? '0' : '') + n;
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  })();

  const onTick = useCallback((c: Action) => {
    const wasDone = c.status === 'completed';
    toggle(c).catch(() => setToast({ text: 'Couldn’t save that. Try again.', key: Date.now() }));
    setToast({
      text: (wasDone ? 'Reopened · ' : 'Done · ') + c.title,
      // undo toggles the Action as it now stands (the listener has the write already)
      undo: () => { const a = live.current.find((x) => x.id === c.id); if (a && (a.status === 'completed') !== wasDone) toggle(a); },
      key: Date.now(),
    });
  }, [toggle]);

  return (
    <SafeAreaView style={s.fill} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll} scrollEnabled={!dragging}>
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            <Text style={T.title} accessibilityRole="header">Today</Text>
            <Text style={[T.sub, { marginTop: 2 }]}>{longDayLabel(today)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Focus timer" onPress={() => router.push('/focus-timer')} hitSlop={8} style={s.iconBtn}>
            <Text style={{ color: C.gold, fontSize: 20, lineHeight: 22 }}>◷</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Ask Claude" onPress={() => router.push('/ask')} hitSlop={8} style={s.iconBtn}>
            <Text style={{ color: C.gold, fontSize: 20, lineHeight: 22 }}>✦</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="More: Minimum day, Reset sprint, Settings" onPress={openMenu} hitSlop={8} style={s.iconBtn}>
            <Text style={{ color: C.text2, fontSize: 22, lineHeight: 22 }}>•••</Text>
          </Pressable>
        </View>

        {error ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]}>{'Can’t reach Ledger right now. ' + error}</Text> : null}

        <View style={s.seg} accessibilityRole="tablist">
          {(['overview', 'flow'] as const).map((m) => (
            <Pressable
              key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
              onPress={() => setMode(m)} style={[s.segBtn, mode === m && s.segOn]}
            >
              <Text style={[s.segText, mode === m && { color: C.text }]}>{m === 'overview' ? 'Overview' : 'Flow'}</Text>
            </Pressable>
          ))}
        </View>

        {cur && !sprintNow ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'Focus now: ' + (cur.title || '')} onPress={() => router.push('/focus')} style={({ pressed }) => [s.card, s.nowCard, pressed && s.pressed]}>
            <Text style={[T.label, { color: C.gold }]}>Now</Text>
            <Text style={[T.body, { fontSize: 18, marginTop: 6 }]} numberOfLines={2}>{cur.title}</Text>
            <Text style={[T.meta, { marginTop: 6 }]}>{left > 0 ? fmtClock(left) + ' left' : cur.endsAt ? 'Time’s up' : 'No timer'}</Text>
          </Pressable>
        ) : null}

        {mode === 'flow' ? (
          !loaded ? <Text style={[T.meta, { marginTop: S[5] }]}>Loading…</Text> : (
            <>
            <FlowView flow={flow} intention={prime.intention.trim()} actions={actions} onTick={onTick} onDragChange={setDragging}
              focusId={cur && cur.type === 'action' ? cur.sourceId || null : null} />
            <WindDownCard flow now={now} />
            <DonePastFold key={hideDone ? 'on' : 'off'} rows={flow.gone} actions={actions} onTick={onTick}
              focusId={cur && cur.type === 'action' ? cur.sourceId || null : null} />
            <HiddenEvents events={hiddenEvs} />
            {flow.total || flow.allDay.length || flow.gone.length || flow.rows.some((r) => r.kind === 'event') ? <HideDoneToggle on={hideDone} onPress={toggleHideDone} /> : null}
            </>
          )
        ) : (
          <>
        <MinimumBar />
        {sp.active ? <SprintPanel s={sp.active} /> : null}
{!minDay && !primeDone ? (
          <>
        {fb && fbPhase !== 'after' ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/focus-block')} style={({ pressed }) => [s.card, fbPhase === 'now' && s.nowCard, pressed && s.pressed]}>
            <Text style={T.label}>{'Focus block · ' + timeRangeLabel(fb.time, fb.durationMin)}</Text>
            <Text style={[T.body, { marginTop: 6 }]} numberOfLines={2}>{fbAction ? fbAction.title : 'Deep work, nothing else'}</Text>
            <Text style={[T.meta, { marginTop: 4 }]}>{fbPhase === 'now' ? 'Now · ' + fmtDuration(focusBlockLeft(fb, new Date(now))) + ' left' : 'Protected'}</Text>
          </Pressable>
        ) : null}

          </>
        ) : null}
        {primeDone ? (
          fbShown && !minDay ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'Focus block ' + timeRangeLabel(fb!.time, fb!.durationMin) + ', ' + (fbAction ? fbAction.title : 'deep work') + (fbPhase === 'now' ? ', now' : '')}
              onPress={() => router.push('/focus-block')}
              style={({ pressed }) => [s.card, s.slim, pressed && s.pressed]}
            >
              <Text style={[T.meta, { color: fbPhase === 'now' ? C.gold : C.text2 }]}>◎</Text>
              <Text style={[T.meta, { color: C.text, flex: 1, marginLeft: S[2] }]} numberOfLines={1}>
                {(fbPhase === 'now' ? 'Focus now · ' + fmtDuration(focusBlockLeft(fb!, new Date(now))) + ' left' : 'Focus ' + fb!.time) + ' ' + (fbAction ? fbAction.title : 'Deep work')}
              </Text>
            </Pressable>
          ) : null
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'Morning Prime, ' + (prime.completedAt ? 'complete' : progressLabel(prime)) + (primeSig ? ', ' + sigSignedLabel(primeSig).toLowerCase() : '')}
            onPress={() => router.push('/prime')}
            style={({ pressed }) => [s.card, s.primeCard, pressed && s.pressed]}
          >
            <View style={[s.primeMark, prime.completedAt && !prime.skippedDay ? { backgroundColor: C.gold } : null]}>
              <Text style={{ color: prime.completedAt && !prime.skippedDay ? C.ink : C.gold, fontSize: 15 }}>{prime.completedAt ? (prime.skippedDay ? '–' : '✓') : '☀︎'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[T.body, { fontWeight: '600' }]}>Morning Prime</Text>
              <Text style={T.meta}>{prime.skippedDay ? 'Skipped today' : prime.completedAt ? 'Complete' : minDay ? 'Minimum day · just the intention' : progressLabel(prime)}</Text>
              {primeSig ? (
                <View style={s.sigRow}>
                  <SignatureMark sig={primeSig} height={28} />
                  <Text style={T.meta}>{sigSignedLabel(primeSig)}</Text>
                </View>
              ) : null}
            </View>
            <Text style={{ color: C.text3, fontSize: 20 }}>›</Text>
          </Pressable>
        )}
        {/* the intention, and once Prime is done, that it's signed, on the same line (Shaun, 2026-12-21) */}
        {prime.intention.trim() || primeDone ? (
          <View style={s.intentRow}>
            <Text style={[T.why, { fontSize: 16, flex: 1 }]}>{prime.intention.trim() ? '“' + prime.intention.trim() + '”' : ''}</Text>
            {primeDone ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={prime.skippedDay ? 'Morning Prime, skipped today. Open it' : 'Morning Prime, complete' + (primeSig ? ', signed' : '') + (primeAt ? ' at ' + primeAt : '') + '. Open it'}
                onPress={() => router.push('/prime')} hitSlop={8}
                style={({ pressed }) => [s.signedTag, pressed && s.pressed]}
              >
                <Text style={[T.meta, { color: prime.skippedDay ? C.text3 : C.gold, fontWeight: '700' }]}>{prime.skippedDay ? '–' : '✓'}</Text>
                <Text style={[T.meta, { color: C.text2 }]} numberOfLines={1}>
                  {prime.skippedDay ? 'Prime skipped' : (primeSig ? 'Signed' : 'Prime') + (primeAt ? ' ' + primeAt : '')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {minDay ? (
          <>
            <SectionHead label="Minimum" value="One is enough."
              right={(
                <Pressable accessibilityRole="button" accessibilityLabel="Add an Action" onPress={() => router.push('/add')} hitSlop={10} style={s.addBtn}>
                  <Text style={{ color: C.gold, fontSize: 24, lineHeight: 26 }}>+</Text>
                </Pressable>
              )}
            />
            {loaded && !minOpen.length && !minDone.length ? <Text style={[T.sub, { marginTop: S[2] }]}>Nothing committed for today yet.</Text> : null}
            {minOpen.map((c) => <ActionRow key={c.id} c={c} onTick={onTick} focused={focusId === c.id} sj={sjBits(c, sjRecs)} />)}
            {minDone.map((c) => <ActionRow key={c.id} c={c} onTick={onTick} sj={sjBits(c, sjRecs)} />)}
            <Pressable accessibilityRole="button" onPress={() => router.push('/minimum?by=today')} hitSlop={8} style={s.change}>
              <Text style={{ color: C.gold, fontWeight: '600' }}>Change today’s minimum</Text>
            </Pressable>
            <EverythingElse count={restCount} open={elseOpen} onToggle={() => setElseOpen(!elseOpen)}>
        {fb && fbPhase !== 'after' ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/focus-block')} style={({ pressed }) => [s.card, fbPhase === 'now' && s.nowCard, pressed && s.pressed]}>
            <Text style={T.label}>{'Focus block · ' + timeRangeLabel(fb.time, fb.durationMin)}</Text>
            <Text style={[T.body, { marginTop: 6 }]} numberOfLines={2}>{fbAction ? fbAction.title : 'Deep work, nothing else'}</Text>
            <Text style={[T.meta, { marginTop: 4 }]}>{fbPhase === 'now' ? 'Now · ' + fmtDuration(focusBlockLeft(fb, new Date(now))) + ' left' : 'Protected'}</Text>
          </Pressable>
        ) : null}

        <SectionHead
          label="Actions"
          value={!rest.open.length && !rest.done.length ? '' : rest.outstanding ? rest.outstanding + ' outstanding' : 'All done'}
          right={(
            <Pressable accessibilityRole="button" accessibilityLabel="Add an Action" onPress={() => router.push('/add')} hitSlop={10} style={s.addBtn}>
              <Text style={{ color: C.gold, fontSize: 24, lineHeight: 26 }}>+</Text>
            </Pressable>
          )}
        />

        {!loaded ? <Text style={T.meta}>Loading…</Text> : null}
        {loaded && !rest.open.length && !rest.done.length && !rest.roadblocks.length ? (
          <View style={s.empty}>
            <Text style={T.sub}>No Actions yet today.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/add')} hitSlop={8}><Text style={{ color: C.gold, fontWeight: '600', marginTop: S[2] }}>Add one</Text></Pressable>
          </View>
        ) : null}

        {rest.roadblocks.length ? <Text style={[T.label, { color: C.danger, marginBottom: S[2] }]}>Roadblocks</Text> : null}
        {rest.roadblocks.map((c) => <ActionRow key={c.id} c={c} onTick={onTick} focused={focusId === c.id} sj={sjBits(c, sjRecs)} />)}
        {rest.open.map((c, i) => <ActionRow key={c.id} c={c} seq={i + 1} onTick={onTick} focused={focusId === c.id} sj={sjBits(c, sjRecs)} />)}
        {rest.done.length ? <Text style={[T.label, { marginTop: S[5], marginBottom: S[2] }]}>Done</Text> : null}
        {rest.done.map((c) => <ActionRow key={c.id} c={c} onTick={onTick} sj={sjBits(c, sjRecs)} />)}
        <SprintHistory sp={sp} today={today} />

        {loaded ? <Health /> : null}
        {loaded ? <DayUtils /> : null}

        {backlog.length ? (
          <Pressable
            accessibilityRole="button" accessibilityLabel={'Backlog, ' + backlog.length + ' unfinished from earlier days'}
            onPress={() => router.push('/backlog')}
            style={({ pressed }) => [s.card, s.primeCard, { marginTop: S[5] }, pressed && s.pressed]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[T.body, { fontWeight: '600' }]}>Backlog</Text>
              <Text style={T.meta}>Unfinished from earlier days</Text>
            </View>
            <Text style={[T.meta, { color: C.text2, fontSize: 15 }]}>{backlog.length}</Text>
            <Text style={{ color: C.text3, fontSize: 20 }}>›</Text>
          </Pressable>
        ) : null}
            </EverythingElse>
          </>
        ) : (
          <>
        <SectionHead
          label="Actions"
          value={!rest.open.length && !rest.done.length ? '' : rest.outstanding ? rest.outstanding + ' outstanding' : 'All done'}
          right={(
            <Pressable accessibilityRole="button" accessibilityLabel="Add an Action" onPress={() => router.push('/add')} hitSlop={10} style={s.addBtn}>
              <Text style={{ color: C.gold, fontSize: 24, lineHeight: 26 }}>+</Text>
            </Pressable>
          )}
        />

        {!loaded ? <Text style={T.meta}>Loading…</Text> : null}
        {loaded && !rest.open.length && !rest.done.length && !rest.roadblocks.length ? (
          <View style={s.empty}>
            <Text style={T.sub}>No Actions yet today.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/add')} hitSlop={8}><Text style={{ color: C.gold, fontWeight: '600', marginTop: S[2] }}>Add one</Text></Pressable>
          </View>
        ) : null}

        {rest.roadblocks.length ? <Text style={[T.label, { color: C.danger, marginBottom: S[2] }]}>Roadblocks</Text> : null}
        {rest.roadblocks.map((c) => <ActionRow key={c.id} c={c} onTick={onTick} focused={focusId === c.id} sj={sjBits(c, sjRecs)} />)}
        {rest.open.map((c, i) => <ActionRow key={c.id} c={c} seq={i + 1} onTick={onTick} focused={focusId === c.id} sj={sjBits(c, sjRecs)} />)}
        {rest.done.length ? <Text style={[T.label, { marginTop: S[5], marginBottom: S[2] }]}>Done</Text> : null}
        {rest.done.map((c) => <ActionRow key={c.id} c={c} onTick={onTick} sj={sjBits(c, sjRecs)} />)}
        <SprintHistory sp={sp} today={today} />

        {loaded ? <Health /> : null}
        {loaded ? <DayUtils /> : null}

        {backlog.length ? (
          <Pressable
            accessibilityRole="button" accessibilityLabel={'Backlog, ' + backlog.length + ' unfinished from earlier days'}
            onPress={() => router.push('/backlog')}
            style={({ pressed }) => [s.card, s.primeCard, { marginTop: S[5] }, pressed && s.pressed]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[T.body, { fontWeight: '600' }]}>Backlog</Text>
              <Text style={T.meta}>Unfinished from earlier days</Text>
            </View>
            <Text style={[T.meta, { color: C.text2, fontSize: 15 }]}>{backlog.length}</Text>
            <Text style={{ color: C.text3, fontSize: 20 }}>›</Text>
          </Pressable>
        ) : null}
          </>
        )}
        {loaded ? <WindDownCard now={now} /> : null}
        {loaded ? <ShareFoot /> : null}
          </>
        )}
      </ScrollView>
      <Toast msg={toast} onDone={() => setToast(null)} aboveTabs />
      {!toast ? <Toast msg={notice} onDone={clearNotice} aboveTabs /> : null}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  change: { minHeight: 44, justifyContent: 'center' },
  fill: { flex: 1, backgroundColor: C.bg },
  scroll: { paddingHorizontal: S[4], paddingBottom: 120 },
  head: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: S[4], paddingBottom: S[4] },
  seg: { flexDirection: 'row', backgroundColor: C.surface, borderRadius: 12, padding: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  segBtn: { flex: 1, minHeight: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.surface3 },
  segText: { fontSize: 14, fontWeight: '600', color: C.text3 },
  iconBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.surface, borderRadius: R.lg, padding: S[4], marginTop: S[3], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  nowCard: { backgroundColor: C.surface3, borderColor: C.gold2 },
  pressed: { opacity: 0.8 },
  primeCard: { flexDirection: 'row', alignItems: 'center', gap: S[3] },
  slim: { flexDirection: 'row', alignItems: 'center', paddingVertical: 0, paddingHorizontal: S[4], minHeight: 44 },
  intentRow: { flexDirection: 'row', alignItems: 'center', gap: S[3], marginTop: S[3], minHeight: 32 },
  signedTag: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  sigRow: { flexDirection: 'row', alignItems: 'center', gap: S[2], marginTop: 4 },
  primeMark: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.4, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  addBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  empty: { backgroundColor: C.surface, borderRadius: R.md, padding: S[5], alignItems: 'center' },
});
