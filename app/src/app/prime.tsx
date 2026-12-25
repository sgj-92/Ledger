// Morning Prime: Plan and Move. Plan holds the intention and the Day Plan's own sections
// (ui/DayPlan.tsx: key tasks starred on Actions, meals on Health & fitness, Constraints, Day
// notes), Finish planning, the focus block and the Comms sweep; Move the weigh-in, the body photo
// and the rest.
// A step can wait for later (it becomes one of today's Actions), be skipped, or the whole of
// Prime skipped for the day. Plan and Move each fold once they're resolved, and open with a tap.
// Completion is earned when both halves are resolved — never asserted by tapping.
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useNavigation } from 'expo-router';

import { useStore } from '../data/store';
import { Button, Chip, SectionHead, SheetHead, Tick } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { checkPatch, ItemState, primeState, SectionState, savePatch, skipDayPatch, skipPatch, unresolvedSteps, unskipDayPatch } from '../core/prime';
import { relativeDayLabel } from '../core/dates';
import { focusForPrime } from '../core/focus';
import { useMinimumDay } from '../data/minimum';
import { MinimumStep } from '../ui/MinimumStep';
import { isMinimumAction, primeMinimumProgress } from '../core/minimum';
import { commitLines, primeNeedsSignature, primeSignatureOf, sigCommitList, sigForStore, sigHasInk, sigRecord, sigSignedLabel } from '../core/signature';
import { plannedTrainingTypes, TYPE_LABEL } from '../core/flow';
import { sortByOrderHint } from '../core/actions';
import { openSignPage, SignatureMark, SignaturePreview } from '../ui/Signature';
import { DaySections, Sec, useLiveDayForm } from '../ui/DayPlan';
import * as fb from '../data/firebase';
import { keyTasks } from '../core/prime';

export default function Prime() {
  const { plan, presets, actions, today, sessionTypes, patchPrime, setFocus, focus, sendLater, undoLater, say, toggle } = useStore();
  const md = useMinimumDay();
  const [restOpen, setRestOpen] = useState(false);
  const [stepOpen, setStepOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [skipMode, setSkipMode] = useState(false);
  // each half folds itself once every step in it is resolved; a tap on its header opens or folds it
  const [fold, setFold] = useState<{ plan?: boolean; move?: boolean }>({});
  const [busy, setBusy] = useState(false);
  // the signature (core/signature.ts): what's drawn now, "Sign with a tap", a finger on the pad
  const [ink, setInk] = useState<number[][]>([]);
  const [tapSigned, setTapSigned] = useState(false);
  const [resign, setResign] = useState(false);
  const navigation = useNavigation();
  const rec = (plan && plan.morningPrime) || {};
  const st = useMemo(() => primeState(presets, {
    plan, actions, dateStr: today, intentionDraft: draft,
    weighedIn: sessionTypes.includes('weight'), bodyPhoto: sessionTypes.includes('photo'),
  }), [presets, plan, actions, today, draft, sessionTypes]);
  const now = () => new Date().toISOString();
  // a minimum day: only the intention counts; the minimums are today's Actions
  const mp = primeMinimumProgress(st.plan.items, st.intention);
  const view = md.on ? { ...st, complete: mp.complete, resolved: mp.resolved, total: mp.total } : st;
  const minActs = actions.filter((c) => c.date === today && isMinimumAction(c));
  const storedSig = primeSignatureOf(plan);
  const pendingSig = sigHasInk(ink) || tapSigned;
  const needsSig = primeNeedsSignature({ storedCompletedAt: st.completedAt, completes: view.complete, stored: storedSig, pending: pendingSig });
  // what's signed for: not Morning Prime's own steps sent to later (sourceType 'prime')
  const notPrime = (c: { sourceType?: unknown }) => c.sourceType !== 'prime';
  const commitActs = md.on ? minActs.filter(notPrime)
    : sortByOrderHint(actions.filter((c) => c.date === today && c.status !== 'completed' && c.category !== 'roadblock' && notPrime(c)), plan ? plan.actionOrder : undefined);
  const commitTraining = md.on ? [] : plannedTrainingTypes(plan).map((t) => ({ type: t, label: TYPE_LABEL[t] || t }));
  const commit = commitLines({
    intention: st.intention,
    open: commitActs.map((c) => c.title),
    training: commitTraining.map((x) => x.label),
  });
  // with ink not yet saved, a swipe mustn't dismiss the sheet (signing itself is on app/sign.tsx)
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: ink.length === 0 });
  }, [navigation, ink.length]);
  const primeFocused = !!(focus && focus.status === 'active' && focus.type === 'prime' && focus.sourceId === today);
  // the Day Plan's sections in Prime's Plan half (ui/DayPlan.tsx), saved as you go
  const day = useLiveDayForm(today, plan);
  const stepOf = (key: string) => st.plan.items.find((x) => x.item.key === key);
  const [secOpen, setSecOpen] = useState<Record<string, boolean>>(() => ({
    actions: !(stepOf('keys')?.resolved ?? true), health: !(stepOf('meals')?.resolved ?? true),
  }));

  function open(x: ItemState) {
    const k = x.item.key;
    if (k === 'intention') return;        // the field above
    if (k === 'keys') { router.push('/keys'); return; }
    if (k === 'focusBlock') { router.push('/focus-block'); return; }
    if (k === 'sweep') { router.push('/sweep'); return; }
    if (k === 'meals') { router.push('/meals'); return; }
    if (k === 'weighIn') { router.push('/weigh-in'); return; }
    if (k === 'bodyPhoto') { router.push('/body-photo'); return; }
    if (k === 'plan') router.push({ pathname: '/plan-day', params: { open: 'direction,actions,health' } });
    // supplements, water, a stretch and your own steps are plain ticks, as in Ledger
  }

  async function save() {
    setBusy(true);
    try {
      const sig = pendingSig ? sigRecord(ink, now(), !sigHasInk(ink), sigCommitList({ actions: commitActs, training: commitTraining })) : null;
      await patchPrime(savePatch(view, st.intention, now()), sig ? { primeSignature: sigForStore(sig) } : undefined);
      setDraft(null);
      if (sig) { setInk([]); setTapSigned(false); setResign(false); }
      if (view.complete) router.back();
    } finally { setBusy(false); }
  }

  const remaining = view.total - view.resolved;

  // part now, the rest later: what's left becomes today's Actions, and Prime closes
  async function finishLater() {
    const steps = unresolvedSteps(st).map((x) => ({ section: x.section, item: x.item }));
    setBusy(true);
    try {
      await sendLater(steps, { intention: st.intention.trim(), completedAt: st.completedAt || now() });
      setDraft(null);
      router.back();
      say('Morning Prime closed · ' + steps.length + ' step' + (steps.length === 1 ? '' : 's') + ' added to today');
    } finally { setBusy(false); }
  }
  // not today at all: every open step skipped, and Prime closed; Undo takes back only that
  async function skipDay() {
    await patchPrime(skipDayPatch(st, rec, now()));
    router.back();
    say('Morning Prime skipped today', () => { patchPrime(unskipDayPatch({ ...rec, ...skipDayPatch(st, rec, now()) })); });
  }

  function rows(sec: SectionState) {
    return sec.items.map((x) => (
          <StepRow
            key={x.item.id} x={x} skipMode={skipMode}
            onTick={() => { if (!x.fromRecord) patchPrime(checkPatch(rec, x.section, x.item.id, !x.done, now())); }}
            onOpen={() => open(x)}
            onSkip={(on) => patchPrime(skipPatch(rec, x.item.id, on, now()))}
            onLater={() => { sendLater([{ section: x.section, item: x.item }]); say('Added to today · ' + x.item.label); }}
            onUnlater={() => undoLater(x.item.id)}
            today={today}
          />
    ));
  }

  // Plan: the intention, then the Day Plan's sections (key tasks on Actions, meals on Health &
  // fitness), Finish planning (the plan review), then the other steps in routine order
  const ATTACHED = ['keys', 'meals', 'plan'];
  function planHalf(sec: SectionState) {
    const keysX = stepOf('keys');
    const mealsX = stepOf('meals');
    const planX = stepOf('plan');
    const stepSum = (x?: ItemState) => (!x ? undefined : x.skipped ? 'Skipped today' : x.later ? 'Later today' : undefined);
    const stepRight = (x?: ItemState) => (x ? <StepActions x={x} skipMode={skipMode} {...handlers(x)} /> : null);
    const sum: Partial<Record<Sec, string>> = {};
    const right: Partial<Record<Sec, React.ReactNode>> = {};
    if (stepSum(keysX)) sum.actions = stepSum(keysX);
    if (stepSum(mealsX)) sum.health = stepSum(mealsX);
    if (keysX && hasStepActions(keysX, skipMode)) right.actions = stepRight(keysX);
    if (mealsX && hasStepActions(mealsX, skipMode)) right.health = stepRight(mealsX);
    const first = sec.items.filter((x) => x.item.key === 'intention');
    const rest = sec.items.filter((x) => x.item.key !== 'intention' && !ATTACHED.includes(String(x.item.key)));
    const reviewed = plan && plan.planReviewedAt ? new Date(String(plan.planReviewedAt)) : null;
    const hhmm = (d: Date) => ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    return (
      <>
        {rows({ ...sec, items: first })}
        <DaySections
          date={today} plan={plan} acts={actions} v={day.v} set={day.set} secs={['actions', 'health', 'constraints', 'notes']}
          open={secOpen} onFold={(k) => setSecOpen({ ...secOpen, [k]: !secOpen[k] })}
          mark={{ actions: keysX ? <StepMark x={keysX} /> : null, health: mealsX ? <StepMark x={mealsX} /> : null }}
          sum={sum} right={right} onBlurText={day.flush}
          onNoKeys={keysX && !keysX.resolved && !keyTasks(actions, today).length ? () => { patchPrime({ keysReviewedAt: now() }); } : undefined}
        />
        <View style={[s.row, planX && planX.skipped && { opacity: 0.6 }]}>
          {planX ? <StepMark x={planX} /> : null}
          {reviewed ? (
            <View style={s.rowMain}>
              <Text style={[T.body, { color: C.text2 }]}>Planned</Text>
              <Text style={T.meta}>{'Reviewed ' + hhmm(reviewed)}</Text>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button" disabled={!!(planX && (planX.skipped || planX.later))} onPress={finishPlanning}
              style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.6 }]}
            >
              <Text style={[T.body, { color: C.gold, fontWeight: '600' }]}>Finish planning</Text>
              <Text style={T.meta}>{planX && stepSum(planX) ? stepSum(planX) : 'When the sections above look right'}</Text>
            </Pressable>
          )}
          {planX && hasStepActions(planX, skipMode) ? stepRight(planX) : null}
        </View>
        {rows({ ...sec, items: rest })}
      </>
    );
  }
  function handlers(x: ItemState) {
    return {
      onSkip: (on: boolean) => { patchPrime(skipPatch(rec, x.item.id, on, now())); },
      onLater: () => { sendLater([{ section: x.section, item: x.item }]); say('Added to today · ' + x.item.label); },
      onUnlater: () => { undoLater(x.item.id); },
    };
  }
  async function finishPlanning() {
    await day.flush();
    await fb.setPlanFields(today, plan, { planReviewedAt: now() });
    say('Today is planned');
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead
          title="Morning Prime"
          sub={st.skippedDay ? 'Skipped today' : st.completedAt ? 'Complete' : remaining ? remaining + ' still to go' : 'Every step resolved — save to complete'}
          onClose={() => router.back()}
        />

        <Text style={[T.label, { marginBottom: S[2] }]}>How’s today?</Text>
        <View style={s.choice} accessibilityRole="radiogroup" accessibilityLabel="How’s today?">
          <Chip title="Normal" on={md.choice === 'normal'} onPress={() => { if (md.choice !== 'normal') md.off('prime').catch(() => say('Couldn’t save that. Try again.')); }} />
          <Chip title="Minimum" on={md.choice === 'minimum' || stepOpen} onPress={() => { if (!md.on) setStepOpen(true); }} />
        </View>
        {stepOpen ? (
          <View style={{ marginBottom: S[5] }}>
            <Text style={T.h2}>What will you commit to today?</Text>
            <Text style={[T.sub, { marginTop: 4 }]}>Just the smallest version. One is enough.</Text>
            <MinimumStep by="prime" onDone={() => setStepOpen(false)} onCancel={() => setStepOpen(false)} />
          </View>
        ) : md.on ? (
          <Text style={[T.sub, { marginBottom: S[4] }]}>
            Just the minimum today. One is enough.
          </Text>
        ) : <View style={{ height: S[3] }} />}

        <Text style={[T.label, { marginBottom: S[2] }]}>Today’s intention</Text>
        <TextInput
          style={s.intention} value={st.intention} onChangeText={setDraft} placeholder="One line for the day"
          placeholderTextColor={C.text3} maxLength={200} accessibilityLabel="Today’s intention" returnKeyType="done"
          onSubmitEditing={() => { if (draft != null) patchPrime({ intention: draft.trim() }); }}
        />

        {md.on && !stepOpen ? (
          <>
            <SectionHead label="Minimum" value="One is enough" />
            {minActs.map((c) => (
              <View key={c.id} style={s.row}>
                <Tick done={c.status === 'completed'} onPress={() => { toggle(c).catch(() => say('Couldn’t save that. Try again.')); }} label={(c.status === 'completed' ? 'Undo ' : 'Complete ') + c.title} />
                <View style={s.rowMain}><Text style={[T.body, c.status === 'completed' && { color: C.text2 }]}>{c.title}</Text></View>
              </View>
            ))}
            <Pressable accessibilityRole="button" onPress={() => setStepOpen(true)} hitSlop={8} style={s.change}>
              <Text style={{ color: C.gold, fontWeight: '600' }}>Change today’s minimum</Text>
            </Pressable>
          </>
        ) : null}
        {md.on ? (
          <FoldHead label="The rest, if you feel like it" value="" open={restOpen} onPress={() => setRestOpen(!restOpen)} />
        ) : null}
        {(!md.on || restOpen) && (['plan', 'move'] as const).map((k) => {
          const sec = st[k];
          if (!sec.total) return null;
          const open = fold[k] ?? !sec.complete;
          return (
            <View key={k}>
              <FoldHead
                label={k === 'plan' ? 'Plan' : 'Move'} open={open}
                value={sec.complete ? 'Complete' : sec.resolved + ' of ' + sec.total}
                onPress={() => setFold({ ...fold, [k]: !open })}
              />
              {open ? (k === 'plan' ? planHalf(sec) : rows(sec)) : null}
            </View>
          );
        })}

        {!st.skippedDay ? (
          <View style={{ marginTop: S[7] }}>
            <Text style={T.h2} accessibilityRole="header">Commit to today</Text>
            {storedSig && !resign ? (
              <View style={s.signed}>
                <SignatureMark sig={storedSig} height={60} />
                <Text style={[T.meta, { marginTop: S[1] }]}>{sigSignedLabel(storedSig)}</Text>
                <Pressable accessibilityRole="button" onPress={() => { setResign(true); setInk([]); setTapSigned(false); }} hitSlop={8} style={{ marginTop: S[2] }}>
                  <Text style={{ color: C.gold, fontWeight: '600' }}>Sign again</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <Text style={[T.body, { marginTop: S[2] }]}>{md.on ? 'I commit to today’s minimum.' : 'I commit to today’s plan.'}</Text>
                <View style={s.commit}>
                  {commit.intention ? <Text style={[T.why, { fontSize: 15 }]}>{'“' + commit.intention + '”'}</Text> : null}
                  {commit.items.map((t, i) => <Text key={i} style={T.sub} numberOfLines={1}>{'· ' + t}</Text>)}
                  {commit.more ? <Text style={T.meta}>{'+' + commit.more + ' more'}</Text> : null}
                  {commit.training ? <Text style={T.sub}>{commit.training}</Text> : null}
                </View>
                {tapSigned && !sigHasInk(ink) ? (
                  <View style={s.tapped}>
                    <Text style={T.body}>Signed with a tap</Text>
                    <Pressable accessibilityRole="button" onPress={() => setTapSigned(false)} hitSlop={8}><Text style={{ color: C.gold, fontWeight: '600' }}>Undo</Text></Pressable>
                  </View>
                ) : (
                  <SignaturePreview
                    strokes={ink}
                    onOpen={() => openSignPage(md.on ? 'I commit to today’s minimum.' : 'I commit to today’s plan.', (strokes) => { setInk(strokes); setTapSigned(false); })}
                    onClear={() => setInk([])}
                    onTapSign={() => { setInk([]); setTapSigned(true); }}
                  />
                )}
              </>
            )}
          </View>
        ) : null}

        <Button title={st.completedAt ? 'Update Morning Prime' : 'Save Morning Prime'} onPress={save} disabled={busy || needsSig} style={{ marginTop: S[6] }} />
        {needsSig ? <Text style={[T.meta, { textAlign: 'center', marginTop: S[2] }]}>Sign to commit to the day</Text> : null}
        {!view.complete && !md.on ? (
          <Button title="Finish the rest later" kind="quiet" onPress={finishLater} disabled={busy} style={{ marginTop: S[3] }} />
        ) : null}
        {!st.completedAt && remaining ? (
          <Button title={skipMode ? 'Done' : 'Later or skip a step'} kind="link" onPress={() => setSkipMode(!skipMode)} style={{ marginTop: S[2] }} />
        ) : null}
        {!st.completedAt && !view.complete ? <Button title="Skip Morning Prime today" kind="link" onPress={skipDay} /> : null}
        {st.skippedDay ? <Button title="Undo skipping today" kind="quiet" onPress={() => patchPrime(unskipDayPatch(rec))} style={{ marginTop: S[3] }} /> : null}
        {!st.completedAt ? (
          <Button
            title={primeFocused ? 'Clear it as my focus' : 'Make it my focus now'} kind="link"
            onPress={() => setFocus(primeFocused ? null : focusForPrime(today))}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function FoldHead({ label, value, open, onPress }: { label: string; value: string; open: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={label + ', ' + value}
      style={({ pressed }) => [pressed && { opacity: 0.6 }]} hitSlop={{ top: 6, bottom: 6 }}
    >
      <SectionHead
        label={label} value={value}
        right={<Text style={[s.chev, { transform: [{ rotate: open ? '90deg' : '0deg' }] }]}>›</Text>}
      />
    </Pressable>
  );
}

// a step's state as a mark: done, skipped, or still to do
function StepMark({ x }: { x: ItemState }) {
  return (
    <View style={[s.mark, x.done && { backgroundColor: C.gold, borderColor: C.gold }]} accessibilityLabel={x.item.label + (x.done ? ', done' : x.skipped ? ', skipped' : '')}>
      <Text style={{ color: x.done ? C.ink : C.text3, fontSize: 12 }}>{x.done ? '✓' : x.skipped ? '–' : '•'}</Text>
    </View>
  );
}
function hasStepActions(x: ItemState, skipMode: boolean) {
  return x.skipped || x.later || (skipMode && !x.resolved);
}
// Undo on a skipped or later step; Later / Skip while choosing
function StepActions({ x, skipMode, onSkip, onLater, onUnlater }: {
  x: ItemState; skipMode: boolean; onSkip: (on: boolean) => void; onLater: () => void; onUnlater: () => void;
}) {
  if (x.skipped) return <Pressable accessibilityRole="button" accessibilityLabel={'Undo skip: ' + x.item.label} hitSlop={10} onPress={() => onSkip(false)}><Text style={s.small}>Undo</Text></Pressable>;
  if (x.later) return <Pressable accessibilityRole="button" accessibilityLabel={'Undo later: ' + x.item.label} hitSlop={10} onPress={onUnlater}><Text style={s.small}>Undo</Text></Pressable>;
  if (!skipMode || x.resolved) return null;
  return (
    <View style={{ flexDirection: 'row', gap: S[3] }}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Do ' + x.item.label + ' later today'} hitSlop={8} onPress={onLater}><Text style={s.small}>Later</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={'Skip ' + x.item.label + ' for today'} hitSlop={8} onPress={() => onSkip(true)}><Text style={s.small}>Skip</Text></Pressable>
    </View>
  );
}

function StepRow({ x, skipMode, onTick, onOpen, onSkip, onLater, onUnlater, today }: {
  x: ItemState; skipMode: boolean; onTick: () => void; onOpen: () => void; onSkip: (on: boolean) => void;
  onLater: () => void; onUnlater: () => void; today: string;
}) {
  const la = x.laterAction;
  const value = x.skipped ? 'Skipped today' : x.later ? (la && la.date !== today ? 'Later · ' + relativeDayLabel(la.date, today) : 'Later today') : x.value;
  const opens = x.linked && x.item.key !== 'intention';
  return (
    <View style={[s.row, x.skipped && { opacity: 0.6 }]}>
      {x.tickable ? (
        <Tick done={x.done} onPress={onTick} label={(x.done ? 'Undo ' : 'Complete ') + x.item.label} disabled={x.fromRecord} />
      ) : (
        <View style={[s.mark, x.done && { backgroundColor: C.gold, borderColor: C.gold }]}>
          <Text style={{ color: x.done ? C.ink : C.text3, fontSize: 12 }}>{x.done ? '✓' : x.skipped ? '–' : '•'}</Text>
        </View>
      )}
      <Pressable
        accessibilityRole={opens ? 'button' : 'text'}
        disabled={!opens}
        onPress={onOpen}
        style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.6 }]}
      >
        <Text style={[T.body, x.done && { color: C.text2 }]}>{x.item.label}</Text>
        {value ? <Text style={T.meta}>{value}</Text> : null}
      </Pressable>
      {x.skipped ? (
        <Pressable accessibilityRole="button" accessibilityLabel={'Undo skip: ' + x.item.label} hitSlop={10} onPress={() => onSkip(false)}><Text style={s.small}>Undo</Text></Pressable>
      ) : x.later ? (
        <Pressable accessibilityRole="button" accessibilityLabel={'Undo later: ' + x.item.label} hitSlop={10} onPress={onUnlater}><Text style={s.small}>Undo</Text></Pressable>
      ) : skipMode && !x.resolved ? (
        <View style={{ flexDirection: 'row', gap: S[3] }}>
          <Pressable accessibilityRole="button" accessibilityLabel={'Do ' + x.item.label + ' later today'} hitSlop={8} onPress={onLater}><Text style={s.small}>Later</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={'Skip ' + x.item.label + ' for today'} hitSlop={8} onPress={() => onSkip(true)}><Text style={s.small}>Skip</Text></Pressable>
        </View>
      ) : opens ? <Text style={{ color: C.text3, fontSize: 20 }}>›</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  commit: { marginTop: S[2], marginBottom: S[3], gap: 2 },
  signed: { marginTop: S[3], alignItems: 'flex-start' },
  tapped: {
    height: 120, borderRadius: R.md, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center', gap: S[2],
  },
  intention: {
    minHeight: 52, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 17, fontStyle: 'italic',
    paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rowMain: { flex: 1, paddingVertical: S[3] },
  mark: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.4, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  small: { color: C.gold, fontWeight: '600', fontSize: 15, paddingHorizontal: 4 },
  chev: { color: C.text3, fontSize: 18, lineHeight: 20, width: 14, textAlign: 'center', marginLeft: S[2] },
  change: { minHeight: 44, justifyContent: 'center' },
  choice: { flexDirection: 'row', gap: S[2], marginBottom: S[2] },
});
