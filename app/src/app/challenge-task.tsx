// A challenge's smaller sheets, by mode (index.html):
//   count         a count task's day: the day's total, typed or built up (openChallengeCountSheet)
//   weekly-count  a weekly target's day, with the week's days beneath (openWeeklyCountSheet)
//   task          add or edit a daily task, for one day or from a day on (openChallengeTaskSheet)
//   weekly        add or edit a weekly target, for one week or from a week on (openWeeklyTargetSheet)
// ?cid&date, plus tid (a task) or wid (a weekly target). Every change builds on the stored
// challenge and on each day's plan.
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { commit, logValue, useCzData } from '../data/challengeData';
import { Button, Check, SheetHead, st } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { dateRangeLabel } from '../core/me';
import {
  CZ_KIND_LABEL, CzChallenge, CzData, CzKind, CzScope, CzTask, CzWeekly, CzwScope, challengeTaskOn, challengeTaskUnit, challengeTaskValue,
  challengeTasks, challengeTotalDays, czApplyEdit, czDayWord, czNewTask, czRemoveTask, czSaveTask, czTaskPatch, czWeekCount, czWeekDays,
  czWeekLabel, czWeekOf, czWeekRange, czWeeklyDayValue, czWeeklyFmt, czWeeklyOn, czWeeklyProgress, czWeeklyStatus, czWeeklyTargetLabel,
  czWeeklyTargets, czWeeklyUnit, czwApplyEdit, czwChanges, czwNew, czwPatch, czwRemove, czwSave, shortDayLabel, shortWeekday,
} from '../core/challenges';

type P = { mode?: string; cid?: string; tid?: string; wid?: string; date?: string };
const parse = (v: string) => { const t = v.replace(/[,\s]/g, ''); return /^\d+$/.test(t) ? parseInt(t, 10) : NaN; };

export default function ChallengeTask() {
  const p = useLocalSearchParams<P>();
  const { today } = useStore();
  const { loaded, challenges } = useMe();
  const c = (challenges as CzChallenge[]).find((x) => x.id === String(p.cid || '')) || null;
  const { d, ready } = useCzData(c);
  const mode = String(p.mode || 'task');
  const day = String(p.date || today);
  const task = c && p.tid ? challengeTasks(c).find((x) => x.id === String(p.tid)) || null : null;
  const weekly = c && p.wid ? czWeeklyTargets(c).find((x) => x.id === String(p.wid)) || null : null;
  const missing = !c || !c.startDate || (p.tid && !task) || (p.wid && !weekly) || ((mode === 'count') && !task) || (mode === 'weekly-count' && !weekly);
  if (missing || !ready) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Challenge" onClose={() => router.back()} />
        <Text style={T.sub}>{loaded && (missing || ready) ? 'This is no longer part of the challenge.' : 'Loading…'}</Text>
      </View>
    );
  }
  if (mode === 'count' && task) return <CountSheet c={c!} t={task} day={day} d={d} />;
  if (mode === 'weekly-count' && weekly) return <WeekCountSheet c={c!} t={weekly} day={day} d={d} />;
  if (mode === 'weekly') return <WeeklySheet key={(weekly && weekly.id) || 'new'} c={c!} target={weekly} dateStr={day} d={d} />;
  return <TaskSheet key={(task && task.id) || 'new'} c={c!} task={task} day={day} d={d} />;
}

// ---- a count for one day: the day's total, typed or built up a set at a time ----
function CountSheet({ c, t: def, day, d }: { c: CzChallenge; t: CzTask; day: string; d: CzData }) {
  const { today, editAction } = useStore();
  const t = challengeTaskOn(d, c, def, day, true) || def;
  const cur = challengeTaskValue(d, c, t, day);
  const target = Number(t.target) > 0 ? Number(t.target) : null;
  const unit = challengeTaskUnit(t);
  const [val, setVal] = useState(cur != null ? String(cur) : '');
  const n = parse(val);
  async function save() {
    if (val.trim() === '') { router.back(); return; }
    if (!(n >= 0) || n > 100000) return;
    router.back();
    await logValue(d, c, t, day, n, editAction, target ? n >= target : n > 0);
  }
  async function clear() {
    router.back();
    await logValue(d, c, t, day, null, editAction, false);
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={t.title} sub={(day === today ? 'Today' : shortDayLabel(day)) + (target ? ' · ' + target + ' ' + unit + ' a day' : '')} onClose={() => router.back()} />
        <Text style={s.label}>Total for the day</Text>
        <TextInput style={s.num} value={val} onChangeText={setVal} keyboardType="number-pad" placeholder="0" placeholderTextColor={C.text3}
          autoFocus accessibilityLabel="Total for the day" maxLength={7} returnKeyType="done" onSubmitEditing={save} />
        <View style={s.chips}>
          {[5, 10, 25].map((k) => <Small key={k} title={'+' + k} onPress={() => setVal(String((parseInt(val, 10) || 0) + k))} />)}
          {target ? <Small title={'All ' + target} onPress={() => setVal(String(target))} /> : null}
        </View>
        <Button title="Save" onPress={save} style={{ marginTop: S[6] }} />
        {cur != null ? <Button title="Clear the day" kind="danger" onPress={clear} style={{ marginTop: S[2] }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ---- a weekly target's day: the day's total towards the week, the week's days beneath ----
function WeekCountSheet({ c, t: def, day, d }: { c: CzChallenge; t: CzWeekly; day: string; d: CzData }) {
  const { today, editAction } = useStore();
  const w = czWeekOf(c, day);
  const t = czWeeklyOn(c, def, w, true) || def;
  const cur = czWeeklyDayValue(d, c, t, day);
  const unit = czWeeklyUnit(t);
  const ws = czWeeklyStatus(d, c, t, w);
  const [val, setVal] = useState(cur != null ? String(cur) : '');
  const v = parse(val);
  const asTask: CzTask = { id: t.id, title: t.title, kind: 'count' };
  async function save() {
    if (val !== '' && !(v >= 0)) return;
    router.back();
    await logValue(d, c, asTask, day, val === '' ? null : v, editAction);
  }
  async function clear() {
    router.back();
    await logValue(d, c, asTask, day, null, editAction);
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={t.title} sub={czWeeklyTargetLabel(t)} onClose={() => router.back()} />
        <View style={s.week}>
          <View style={s.weekHead}>
            <Text style={[T.meta, { flex: 1 }]}>{czWeekLabel(c, w)}</Text>
            <Text style={[T.meta, { color: C.text }]}>{czWeeklyProgress(d, c, t, w, true)}</Text>
          </View>
          {ws.target ? <View style={s.wbar}><View style={[s.wfill, { width: Math.min(100, Math.round((ws.total / ws.target) * 100)) + '%' }]} /></View> : null}
          <View style={s.weekDays}>
            {czWeekDays(c, w).map((x) => {
              const dv = czWeeklyDayValue(d, c, t, x);
              return (
                <View key={x} style={[s.weekDay, x === day && s.weekDayCur]}>
                  <Text style={[T.meta, { fontSize: 11 }]}>{shortWeekday(x)}</Text>
                  <Text style={s.weekV}>{dv == null ? '–' : czWeeklyFmt(t, dv)}</Text>
                </View>
              );
            })}
          </View>
        </View>
        <Text style={s.label}>{(day === today ? 'Today' : shortDayLabel(day)) + ' — total for the day'}</Text>
        <TextInput style={s.num} value={val} onChangeText={setVal} keyboardType="number-pad" placeholder="0" placeholderTextColor={C.text3}
          autoFocus accessibilityLabel={'Total ' + unit + ' for the day'} maxLength={7} returnKeyType="done" onSubmitEditing={save} />
        <View style={s.chips}>
          {[10, 25, 50].map((k) => <Small key={k} title={'+' + k} onPress={() => setVal(String((parseInt(val, 10) || 0) + k))} />)}
          {Number(t.dailyGoal) > 0 ? <Small title={t.dailyGoal + ' (daily goal)'} onPress={() => setVal(String(t.dailyGoal))} /> : null}
        </View>
        <Button title="Save" onPress={save} style={{ marginTop: S[6] }} />
        {cur != null ? <Button title="Clear the day" kind="danger" onPress={clear} style={{ marginTop: S[2] }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ---- add or edit one daily task ----
function TaskSheet({ c, task, day, d }: { c: CzChallenge; task: CzTask | null; day: string; d: CzData }) {
  const { today, editAction } = useStore();
  const { challenges } = useMe();
  const editing = !!task;
  const cur = task ? challengeTaskOn(d, c, task, day) : null;          // its shape on this day
  const offDay = editing && !cur;                                       // taken off just this day
  const shown = cur || (task && challengeTaskOn(d, c, task, day, true)) || task;
  const stepsTaken = challengeTasks(c).some((x) => x.kind === 'steps' && (!task || x.id !== task.id));
  const dayWord = czDayWord(day, today);
  const Day = dayWord.charAt(0).toUpperCase() + dayWord.slice(1);
  const startsHere = day <= String(c.startDate);
  let scopes: { k: CzScope; label: string; sub: string }[] = editing
    ? [{ k: 'day', label: 'Just ' + dayWord, sub: 'Only ' + shortDayLabel(day) + ' changes.' },
      { k: 'forward', label: startsHere ? 'Every day' : 'From ' + dayWord + ' on', sub: startsHere ? 'The whole challenge.' : Day + ' and every later day. Earlier days keep what they had.' },
      { k: 'all', label: 'Every day of the challenge', sub: 'All ' + challengeTotalDays(c) + ' days, earlier ones included — they are judged by this too.' }]
    : [{ k: 'day', label: 'Just ' + dayWord, sub: 'A one-off for ' + shortDayLabel(day) + '.' },
      { k: 'forward', label: startsHere ? 'Every day' : 'Every day from ' + dayWord, sub: 'Until ' + shortDayLabel(String(c.endDate)) + '. Earlier days are left as they were.' }];
  if (startsHere && editing) scopes = scopes.filter((x) => x.k !== 'all');

  const [kind, setKind] = useState<CzKind>((task && task.kind) || 'count');
  const [name, setName] = useState(shown ? shown.title : '');
  const [target, setTarget] = useState(shown && Number(shown.target) > 0 ? String(shown.target) : '');
  const [unit, setUnit] = useState(shown && kind === 'count' ? String(shown.unit || '') : '');
  const [asAction, setAsAction] = useState(shown ? !!shown.asAction : false);
  const [scope, setScope] = useState<CzScope>('forward');
  const [sure, setSure] = useState(false);
  const nameRef = useRef<React.ComponentRef<typeof TextInput>>(null), targetRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const list = challenges as CzChallenge[];
  const note = kind === 'steps' ? 'Uses the steps logged in Health & fitness — one number for both, logged from either.'
    : kind === 'check' ? 'Ticked off once a day.' : 'Log how many each day, in one go or as you go.';
  const whole = !(scope === 'day' || (scope === 'forward' && !startsHere));
  const delTitle = scope === 'day' ? 'Remove for just ' + dayWord : scope === 'forward' && !startsHere ? 'Remove from ' + dayWord + ' on' : 'Remove from the challenge';

  function pickKind(k: CzKind) {
    setKind(k);
    if (k === 'steps' && !name.trim()) setName('Steps');
  }
  async function save() {
    const title = name.trim();
    if (!title) { nameRef.current?.focus(); return; }
    const n = parse(target);
    if (kind !== 'check' && target.trim() && !(n > 0)) { targetRef.current?.focus(); return; }
    const vals = { title, target: kind === 'check' ? null : n > 0 ? n : null, unit: kind === 'count' ? unit.trim() || 'reps' : null, asAction };
    const now = new Date().toISOString();
    router.back();
    if (!task) {
      const t = czNewTask(c, kind, vals, scope, day, now);
      await commit(d, c, { challenge: czSaveTask(c, t, now), plans: {} }, editAction, list, { taskId: t.id });
    } else {
      const patch = czTaskPatch(d, c, task, shown as CzTask, vals, scope, day, offDay);
      await commit(d, c, czApplyEdit(d, c, task, day, scope, patch, now), editAction, list, { taskId: task.id });
    }
  }
  async function restore() {
    if (!task) return;
    router.back();
    await commit(d, c, czApplyEdit(d, c, task, day, 'day', { removed: false }, new Date().toISOString()), editAction, list, { taskId: task.id });
  }
  async function remove() {
    if (!task) return;
    if (whole && !sure) { setSure(true); return; }
    router.back();
    await commit(d, c, czRemoveTask(d, c, task, day, scope, new Date().toISOString()), editAction, list, { taskId: task.id });
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={editing ? 'Edit daily task' : 'Add daily task'} sub={editing ? 'Changes can apply to one day or from a day on.' : 'Part of every challenge day you choose.'} onClose={() => router.back()} />
        {offDay ? (
          <View style={s.offBox}>
            <Text style={[T.sub, { flex: 1 }]}>{'Taken off ' + dayWord + '.'}</Text>
            <Button title={'Bring it back for ' + dayWord} kind="link" onPress={restore} />
          </View>
        ) : null}
        <Text style={s.label}>Type</Text>
        <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel="Task type">
          {(['count', 'check', 'steps'] as CzKind[]).map((k) => (
            <KindChip key={k} title={CZ_KIND_LABEL[k]} on={kind === k} disabled={editing ? k !== kind : k === 'steps' && stepsTaken} onPress={() => pickKind(k)} />
          ))}
        </View>
        {!editing && stepsTaken ? <Text style={s.hint}>This challenge already has a steps task.</Text> : null}
        <Text style={s.label}>Task</Text>
        <TextInput ref={nameRef} style={s.input} value={name} onChangeText={setName} maxLength={40} placeholder="e.g. Press ups" placeholderTextColor={C.text3}
          autoFocus={!editing} accessibilityLabel="Task" returnKeyType="done" onSubmitEditing={save} />
        {kind !== 'check' ? (
          <View style={s.pair}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Each day</Text>
              <TextInput ref={targetRef} style={s.input} value={target} onChangeText={setTarget} keyboardType="number-pad" maxLength={9}
                placeholder={kind === 'steps' ? 'e.g. 10,000' : 'e.g. 50'} placeholderTextColor={C.text3} accessibilityLabel="Each day" returnKeyType="done" onSubmitEditing={save} />
            </View>
            {kind === 'count' ? (
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Unit</Text>
                <TextInput style={s.input} value={unit} onChangeText={setUnit} maxLength={16} placeholder="reps" placeholderTextColor={C.text3}
                  accessibilityLabel="Unit" returnKeyType="done" onSubmitEditing={save} />
              </View>
            ) : null}
          </View>
        ) : null}
        <Text style={s.hint}>{note}</Text>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: asAction }} onPress={() => setAsAction(!asAction)} style={({ pressed }) => [s.opt, pressed && { opacity: 0.7 }]}>
          <View style={[s.box, asAction && s.boxOn]}>{asAction ? <Check size={13} /> : null}</View>
          <View style={{ flex: 1 }}>
            <Text style={T.body}>Also add as an Action</Text>
            <Text style={[T.meta, { marginTop: 2, lineHeight: 17 }]}>It joins the day’s Actions and Flow. Ticking it there counts here.</Text>
          </View>
        </Pressable>
        <Text style={s.label}>{editing ? 'Apply to' : 'Add for'}</Text>
        <Scopes items={scopes} value={scope} onChange={(k) => { setScope(k); setSure(false); }} />
        <Button title={editing ? 'Save task' : 'Add task'} onPress={save} style={{ marginTop: S[6] }} />
        {editing ? (
          <>
            {sure ? <Text style={s.confirm}>{'Remove “' + (task ? task.title : '') + '” from this challenge? Numbers already logged stay on their days; they just stop counting.'}</Text> : null}
            <Button title={sure ? 'Tap again to remove' : delTitle} kind="danger" onPress={remove} style={{ marginTop: S[2] }} />
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ---- add or edit one weekly target ----
function WeeklySheet({ c, target, dateStr, d }: { c: CzChallenge; target: CzWeekly | null; dateStr: string; d: CzData }) {
  const { editAction } = useStore();
  const { challenges } = useMe();
  const day = dateStr < String(c.startDate) ? String(c.startDate) : dateStr;
  const w = czWeekOf(c, day), total = czWeekCount(c);
  const editing = !!target;
  const cur = target ? czWeeklyOn(c, target, w) : null;
  const offWeek = editing && !cur;
  const shown = cur || (target && czWeeklyOn(c, target, w, true)) || target;
  const startsHere = w <= 1;
  const thisWeek = 'week ' + w, wr = czWeekRange(c, w), range = dateRangeLabel(wr.start, wr.end);
  let scopes: { k: CzwScope; label: string; sub: string }[] = editing
    ? [{ k: 'week', label: 'Just ' + thisWeek, sub: 'Only ' + range + ' changes.' },
      { k: 'forward', label: startsHere ? 'Every week' : 'From ' + thisWeek + ' on', sub: startsHere ? 'The whole challenge.' : 'Week ' + w + ' and every later week. Earlier weeks keep what they had.' },
      { k: 'all', label: 'Every week of the challenge', sub: 'All ' + total + ' weeks, earlier ones included.' }]
    : [{ k: 'week', label: 'Just ' + thisWeek, sub: 'A one-off for ' + range + '.' },
      { k: 'forward', label: startsHere ? 'Every week' : 'Every week from ' + thisWeek, sub: 'Until the challenge ends. Change or stop it any week.' }];
  if (startsHere && editing) scopes = scopes.filter((x) => x.k !== 'all');

  const [kind, setKind] = useState<'count' | 'steps'>((target && target.kind) || 'count');
  const [name, setName] = useState(shown ? shown.title : '');
  const [amount, setAmount] = useState(shown && Number(shown.target) > 0 ? String(shown.target) : '');
  const [unit, setUnit] = useState(shown && kind === 'count' ? String(shown.unit || '') : '');
  const [goal, setGoal] = useState(shown && Number(shown.dailyGoal) > 0 ? String(shown.dailyGoal) : '');
  const [scope, setScope] = useState<CzwScope>(editing ? 'forward' : 'week');
  const [sure, setSure] = useState(false);
  const nameRef = useRef<React.ComponentRef<typeof TextInput>>(null), amountRef = useRef<React.ComponentRef<typeof TextInput>>(null), goalRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const list = challenges as CzChallenge[];
  const whole = !(scope === 'week' || (scope === 'forward' && !startsHere));
  const delTitle = scope === 'week' ? 'Remove for just ' + thisWeek : scope === 'forward' && !startsHere ? 'Remove from ' + thisWeek + ' on' : 'Remove from the challenge';
  const note = kind === 'steps'
    ? 'Adds up the steps logged each day in Health & fitness. A daily goal also sets the day’s steps target there.'
    : 'Log some each day, in one go or as you go; the week adds them up.';

  async function save() {
    const title = name.trim();
    if (!title) { nameRef.current?.focus(); return; }
    const a = parse(amount), g = parse(goal);
    if (!(a > 0)) { amountRef.current?.focus(); return; }
    if (goal.trim() && !(g > 0)) { goalRef.current?.focus(); return; }
    const vals = { title, target: a, unit: kind === 'count' ? unit.trim() || 'reps' : null, dailyGoal: g > 0 ? g : null };
    const now = new Date().toISOString();
    router.back();
    if (!target) {
      await commit(d, c, { challenge: czwSave(c, czwNew(kind, vals, scope, w, now), now), plans: {} }, editAction, list, null);
    } else {
      const patch = czwPatch(target, shown as CzWeekly, vals, scope, w, offWeek);
      if (czwChanges(target, scope, patch)) await commit(d, c, { challenge: czwApplyEdit(c, target, w, scope, patch, now), plans: {} }, editAction, list, null);
    }
  }
  async function restore() {
    if (!target) return;
    router.back();
    await commit(d, c, { challenge: czwApplyEdit(c, target, w, 'week', { removed: false }, new Date().toISOString()), plans: {} }, editAction, list, null);
  }
  async function remove() {
    if (!target) return;
    if (whole && !sure) { setSure(true); return; }
    router.back();
    await commit(d, c, { challenge: czwRemove(c, target, w, scope, new Date().toISOString()), plans: {} }, editAction, list, null);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={editing ? 'Edit weekly target' : 'Add weekly target'} sub="A total for the week, built up across its days." onClose={() => router.back()} />
        {offWeek ? (
          <View style={s.offBox}>
            <Text style={[T.sub, { flex: 1 }]}>{'Off in ' + thisWeek + '.'}</Text>
            <Button title={'Bring it back for ' + thisWeek} kind="link" onPress={restore} />
          </View>
        ) : null}
        <Text style={s.label}>Type</Text>
        <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel="Target type">
          {(['count', 'steps'] as const).map((k) => (
            <KindChip key={k} title={CZ_KIND_LABEL[k]} on={kind === k} disabled={editing && k !== kind}
              onPress={() => { setKind(k); if (k === 'steps' && !name.trim()) setName('Steps'); }} />
          ))}
        </View>
        <Text style={s.label}>Target</Text>
        <TextInput ref={nameRef} style={s.input} value={name} onChangeText={setName} maxLength={40} placeholder="e.g. Press ups" placeholderTextColor={C.text3}
          autoFocus={!editing} accessibilityLabel="Target" returnKeyType="done" onSubmitEditing={save} />
        <View style={s.pair}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Each week</Text>
            <TextInput ref={amountRef} style={s.input} value={amount} onChangeText={setAmount} keyboardType="number-pad" maxLength={9}
              placeholder={kind === 'steps' ? 'e.g. 70,000' : 'e.g. 350'} placeholderTextColor={C.text3} accessibilityLabel="Each week" returnKeyType="done" onSubmitEditing={save} />
          </View>
          {kind === 'count' ? (
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Unit</Text>
              <TextInput style={s.input} value={unit} onChangeText={setUnit} maxLength={16} placeholder="reps" placeholderTextColor={C.text3}
                accessibilityLabel="Unit" returnKeyType="done" onSubmitEditing={save} />
            </View>
          ) : null}
        </View>
        <Text style={s.label}>Daily goal <Text style={{ textTransform: 'none', letterSpacing: 0, fontWeight: '400' }}>optional</Text></Text>
        <TextInput ref={goalRef} style={s.input} value={goal} onChangeText={setGoal} keyboardType="number-pad" maxLength={9}
          placeholder={kind === 'steps' ? 'e.g. 10,000' : 'e.g. 50'} placeholderTextColor={C.text3} accessibilityLabel="Daily goal (optional)" returnKeyType="done" onSubmitEditing={save} />
        <Text style={s.hint}>{note}</Text>
        <Text style={s.label}>{editing ? 'Apply to' : 'Add for'}</Text>
        <Scopes items={scopes} value={scope} onChange={(k) => { setScope(k); setSure(false); }} />
        <Button title={editing ? 'Save target' : 'Add target'} onPress={save} style={{ marginTop: S[6] }} />
        {editing ? (
          <>
            {sure ? <Text style={s.confirm}>{'Remove “' + (target ? target.title : '') + '” from this challenge? Numbers already logged stay on their days; they just stop counting.'}</Text> : null}
            <Button title={sure ? 'Tap again to remove' : delTitle} kind="danger" onPress={remove} style={{ marginTop: S[2] }} />
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ---- pieces ----
function Small({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [st.chip, pressed && { opacity: 0.7 }]}>
      <Text style={st.chipText}>{title}</Text>
    </Pressable>
  );
}
function KindChip({ title, on, disabled, onPress }: { title: string; on: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on, disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [st.chip, on && st.chipOn, pressed && { opacity: 0.7 }, disabled && { opacity: 0.35 }]}>
      <Text style={[st.chipText, on && { color: C.ink }]}>{title}</Text>
    </Pressable>
  );
}
function Scopes<K extends string>({ items, value, onChange }: { items: { k: K; label: string; sub: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View accessibilityRole="radiogroup" style={s.scopes}>
      {items.map((x) => (
        <Pressable key={x.k} accessibilityRole="radio" accessibilityState={{ selected: value === x.k }} onPress={() => onChange(x.k)}
          style={({ pressed }) => [s.scope, value === x.k && s.scopeOn, pressed && { opacity: 0.7 }]}>
          <View style={[s.dot, value === x.k && s.dotOn]}>{value === x.k ? <View style={s.dotIn} /> : null}</View>
          <View style={{ flex: 1 }}>
            <Text style={T.body}>{x.label}</Text>
            <Text style={[T.meta, { marginTop: 2, lineHeight: 17 }]}>{x.sub}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[5], marginBottom: S[2] } as object,
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: S[3], minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  num: { fontSize: 36, fontWeight: '600', color: C.text, paddingVertical: S[2], borderBottomWidth: 1, borderBottomColor: C.line2, fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[3] },
  pair: { flexDirection: 'row', gap: S[3] },
  hint: { ...T.meta, marginTop: S[2], lineHeight: 18 } as object,
  confirm: { ...T.sub, textAlign: 'center', marginTop: S[4] } as object,
  offBox: { flexDirection: 'row', alignItems: 'center', gap: S[2], backgroundColor: C.goldSoft, borderRadius: R.md, paddingLeft: S[4], paddingRight: S[2], marginBottom: S[2] },
  opt: { flexDirection: 'row', alignItems: 'center', gap: S[3], marginTop: S[5], backgroundColor: C.surface2, borderRadius: R.md, padding: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.6, borderColor: C.text3, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.gold, borderColor: C.gold },
  scopes: { gap: S[2] },
  scope: { flexDirection: 'row', alignItems: 'center', gap: S[3], backgroundColor: C.surface2, borderRadius: R.md, padding: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  scopeOn: { borderColor: C.gold },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.6, borderColor: C.text3, alignItems: 'center', justifyContent: 'center' },
  dotOn: { borderColor: C.gold },
  dotIn: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.gold },
  week: { backgroundColor: C.surface2, borderRadius: R.md, padding: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  weekHead: { flexDirection: 'row', alignItems: 'center', gap: S[2] },
  wbar: { height: 4, borderRadius: 2, backgroundColor: C.surface3, overflow: 'hidden', marginTop: S[3] },
  wfill: { height: 4, borderRadius: 2, backgroundColor: C.gold },
  weekDays: { flexDirection: 'row', justifyContent: 'space-between', marginTop: S[3] },
  weekDay: { alignItems: 'center', gap: 2, paddingVertical: S[1], paddingHorizontal: 2, borderRadius: 8, minWidth: 38 },
  weekDayCur: { backgroundColor: C.surface3 },
  weekV: { color: C.text, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
