// The Action sheet, as Ledger's (index.html openCommitmentSheet): what and why, its status,
// its day and time, a reminder, its checklist, category, S&J, Moves, goal and links, its photos and
// PDFs, the private updates, then focus, Pin now and Delete. Saves only what changed, so everything
// else on the record stays as it is. The checklist, notes, photos and PDFs save as they're made.
import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '../../data/store';
import { useActionUpdates, useList } from '../../data/live';
import * as fb from '../../data/firebase';
import { Button, Check, Chip, SheetHead, Tick } from '../../ui/parts';
import { DayPicker, TimePicker } from '../../ui/Pickers';
import { askText, choose } from '../../ui/choose';
import { newSJ, SJ_KIND, SJKind } from '../../core/sj';
import { C, R, S, T } from '../../ui/theme';
import { Action } from '../../core/types';
import { actionOriginalDate, CATEGORIES, KEY_TASK_MAX, keyTaskCount, moveTargets, whyChange } from '../../core/actions';
import {
  actionEventText, actionExecState, addedLabel, CheckItem, checklistAdd, checklistEdit, checklistToggle, Conversation, convName, createdLabel,
  DISRUPTION_REASONS, durationChoices, EXEC_LABEL, EXEC_STATES, Goal, goalLabel, goalPickList, hasOwnChecklist, Matter, movesList,
  openConversations, openMatters, Outcome, remindAt, showOutcomes, SJRecord, sjList, sortUpdates, stateFields,
} from '../../core/sheet';
import { focusForAction, focusIsAction, FOCUS_TIMER_CHOICES } from '../../core/focus';
import { addDays, fmtDuration, hhmm, relativeDayLabel } from '../../core/dates';
import { AddReplyName, SweepList } from '../../ui/SweepList';
import { askNotifyPermission } from '../../data/notify';
import { Loading } from '../../ui/Gate';
import { ActionFiles, ActionPhotos } from '../../ui/Attachments';

export default function ActionSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { findAction, loaded } = useStore();
  if (!loaded) return <Loading />;
  const a = findAction(String(id)) || null;
  if (!a) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Action" onClose={() => router.back()} />
        <Text style={T.sub}>This Action isn’t here any more. It may have been moved or deleted in Ledger.</Text>
      </View>
    );
  }
  return <Editor a={a} />;
}

const clean = (t: string) => t.replace(/\s+/g, ' ').trim();
const same = (x: unknown, y: unknown) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);

function Editor({ a }: { a: Action }) {
  const { actions, today, editAction, setFocus, focus, presets, user, addNote, saveChecklist, pinNow, removeAction } = useStore();
  const insets = useSafeAreaInsets();
  const uid = user ? user.uid : '';
  const done0 = a.status === 'completed';

  // ---- the form, as the record has it ----
  const [title, setTitle] = useState(a.title);
  const [why, setWhy] = useState(a.why || '');
  const [state, setState] = useState(actionExecState(a));
  const [touched, setTouched] = useState(false);
  const [ctx, setCtx] = useState(String(a.statusContext || ''));
  const [reason, setReason] = useState<string | null>((a.disruptionReason as string) || null);
  const [date, setDate] = useState(a.date);
  const [key, setKey] = useState(!!a.isKeyTask);
  const [time, setTime] = useState<string | null>(hhmm(a.time));
  const [dur, setDur] = useState<number | null>(Number(a.durationMin) || null);
  const [remind, setRemind] = useState<string | null>(hhmm(a.remindAt));
  const [cat, setCat] = useState<string | null>((a.category as string) || null);
  const [sjOn, setSjOn] = useState(!!a.sj);
  const [client, setClient] = useState<string | null>((a.clientId as string) || null);
  const [team, setTeam] = useState<string | null>((a.teamId as string) || null);
  const [outcome, setOutcome] = useState<string | null>((a.outcomeId as string) || null);
  const [goal, setGoal] = useState<string | null>((a.priorityId as string) || null);
  const [matter, setMatter] = useState<string | null>((a.matterId as string) || null);
  const [conv, setConv] = useState<string | null>((a.conversationId as string) || null);
  const [minVer, setMinVer] = useState(String(a.minVersion || ''));
  const [moreOpen, setMoreOpen] = useState(!!(a.priorityId || a.minVersion || a.matterId || a.conversationId));
  const [busy, setBusy] = useState(false);

  // ---- what it can be linked to ----
  const sj = useList<SJRecord>('ledger_sj');
  const weeks = useList<{ outcomes?: Outcome[] }>('ledger_weeks');
  const goals = useList<Goal>('ledger_priorities');
  const matters = useList<Matter>('ledger_matters');
  const convs = useList<Conversation>('ledger_conversations');
  const startsOn = presets && presets.weekStartsOn === 'sunday' ? 'sunday' : 'monday';
  const moves = useMemo(() => {
    const byWeek: Record<string, { outcomes?: Outcome[] }> = {};
    weeks.forEach((w) => { byWeek[w.id] = w; });
    return movesList(byWeek, a.date, startsOn, (a.outcomeId as string) || null);
  }, [weeks, a.date, a.outcomeId, startsOn]);
  const goalList = useMemo(() => goalPickList(goals, (a.priorityId as string) || null), [goals, a.priorityId]);
  const matterList = useMemo(() => openMatters(matters, (a.matterId as string) || null), [matters, a.matterId]);
  const convList = useMemo(() => openConversations(convs, (a.conversationId as string) || null), [convs, a.conversationId]);
  const clients = useMemo(() => sjList(sj, 'client', (a.clientId as string) || null), [sj, a.clientId]);
  const teamList = useMemo(() => sjList(sj, 'team', (a.teamId as string) || null), [sj, a.teamId]);

  const keysLeft = KEY_TASK_MAX - keyTaskCount(actions, a.date) + (a.isKeyTask ? 1 : 0);
  const focused = focusIsAction(focus, a.id);
  const canFocus = !done0 && a.category !== 'roadblock' && a.date === today;
  const days = useMemo(() => moveTargets(today), [today]);
  const onQuickDay = days.some((d) => d.date === date);

  // ---- what changed ----
  function changes(): Partial<Action> {
    const ch: Partial<Action> = {};
    const t = clean(title);
    if (t && t !== a.title) ch.title = t.slice(0, 200);
    Object.assign(ch, whyChange(a, clean(why)));
    if (touched || ((state === 'waiting' || state === 'blocked') && ctx.trim() !== String(a.statusContext || ''))) {
      Object.assign(ch, stateFields(a, state, ctx, reason));
    } else if (state === 'disrupted' && (reason || null) !== (a.disruptionReason || null)) ch.disruptionReason = reason;
    if (date !== a.date) ch.date = date;
    if (key !== !!a.isKeyTask && date === a.date) ch.isKeyTask = key;
    const put = (k: string, v: unknown) => { if (!same(v, a[k])) (ch as Record<string, unknown>)[k] = v; };
    put('time', time);
    put('durationMin', dur);
    put('remindAt', remind);
    put('category', cat);
    if (sjOn || a.sj) { put('sj', sjOn); put('clientId', sjOn ? client : null); put('teamId', sjOn ? team : null); }
    if (moves.length) put('outcomeId', outcome);
    put('priorityId', goal);
    put('matterId', matter);
    put('conversationId', conv);
    put('minVersion', minVer.trim() || null);
    return ch;
  }

  async function save() {
    if (!clean(title)) { router.back(); return; }
    const ch = changes();
    setBusy(true);
    try {
      if (Object.keys(ch).length) await editAction(a, ch);
      router.back();
    } catch {
      Alert.alert('Couldn’t save', 'Check your connection and try again.');
    } finally { setBusy(false); }
  }

  function cancel() {
    if (!Object.keys(changes()).length) { router.back(); return; }
    Alert.alert('Discard your changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  }

  async function focusOn(min: number | null) {
    if (min) askNotifyPermission();
    const ch = changes();
    if (Object.keys(ch).length) await editAction(a, ch);
    await setFocus(focusForAction({ ...a, title: clean(title) || a.title }), min);
    router.back();
    router.push('/focus');
  }

  function confirmDelete() {
    Alert.alert('Delete this Action?', a.title, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { router.back(); removeAction(a); } },
    ]);
  }

  function pickState(st: string) {
    setState(st); setTouched(true);
    if (st !== 'disrupted') setReason(null);
  }

  async function pick<T extends { id: string }>(label: string, list: T[], name: (x: T) => string, cur: string | null, none: string, set: (v: string | null) => void) {
    const i = await choose(label, [none, ...list.map(name)], cur ? list.findIndex((x) => x.id === cur) + 1 : 0);
    if (i === 0) set(null); else if (i > 0) set(list[i - 1].id);
  }

  // Client and With, with a new one at the end (the web's "New client" / "Someone new")
  async function pickSJ(kind: SJKind, list: SJRecord[], cur: string | null, set: (v: string | null) => void) {
    const k = SJ_KIND[kind];
    const i = await choose(kind === 'client' ? 'Client' : 'With', [k.none, ...list.map((r) => String(r.name || 'Unnamed')), kind === 'client' ? 'New client…' : 'Someone new…'],
      cur ? list.findIndex((x) => x.id === cur) + 1 : 0);
    if (i < 0) return;
    if (i === 0) { set(null); return; }
    if (i <= list.length) { set(list[i - 1].id); return; }
    const name = await askText(kind === 'client' ? 'New client' : 'Someone new', k.namePh);
    if (!name) return;
    const id = fb.newRecordId('ledger_sj');
    fb.setRecord('ledger_sj', id, newSJ(kind, name, '', new Date().toISOString()) as Record<string, unknown>).catch(() => {});
    set(id);
  }

  const origin = actionOriginalDate(a);
  const notes = [
    origin && origin !== a.date ? addedLabel(origin) : '',
    createdLabel(a),
    a.sourceType === 'partner_request' || a.sourceType === 'home_request'
      ? 'From ' + String(a.sourceLabel || 'your partner') + (a.sourceNote ? ' · “' + String(a.sourceNote) + '”' : '') : '',
  ].filter(Boolean);
  const nameOf = <X extends { id: string }>(list: X[], id: string | null, f: (x: X) => string, none: string) => {
    const x = id ? list.find((r) => r.id === id) : null;
    return x ? f(x) : none;
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Edit action" onClose={cancel} closeLabel="Cancel" />

        <Text style={s.label}>Action</Text>
        <TextInput style={[s.input, { minHeight: 52 }]} value={title} onChangeText={setTitle} multiline maxLength={200} accessibilityLabel="Action" placeholderTextColor={C.text3} />

        <View style={s.labelRow}>
          <Text style={s.label}>Why it matters</Text>
          {a.whySuggested && why === (a.why || '') && a.why ? <Text style={s.by}>Suggested by Claude</Text> : null}
        </View>
        <TextInput
          style={[s.input, s.whyInput]} value={why} onChangeText={setWhy} multiline maxLength={140}
          placeholder="One line: why this is worth doing" placeholderTextColor={C.text3} accessibilityLabel="Why it matters"
        />

        {/* ---- status ---- */}
        <Text style={s.label}>Status</Text>
        <View style={s.chips} accessibilityRole="radiogroup">
          {EXEC_STATES.map((st) => <Chip key={st} title={EXEC_LABEL[st]} on={state === st} onPress={() => pickState(st)} />)}
        </View>
        {state === 'waiting' || state === 'blocked' ? (
          <>
            <Text style={s.subLabel}>{state === 'blocked' ? 'What’s blocking this?' : 'Waiting on'}</Text>
            <TextInput
              style={s.input} value={ctx} onChangeText={setCtx} maxLength={80} placeholderTextColor={C.text3}
              placeholder={state === 'blocked' ? 'e.g. missing documents' : 'e.g. payroll'} accessibilityLabel={state === 'blocked' ? 'What’s blocking this?' : 'Waiting on'}
            />
          </>
        ) : null}
        {showOutcomes(a, today) ? (
          <View style={s.record}>
            <Text style={T.meta}>For the record:</Text>
            <Pressable onPress={() => pickState('disrupted')} hitSlop={8}><Text style={[s.recLink, state === 'disrupted' && s.recOn]}>Disrupted</Text></Pressable>
            <Text style={T.meta}>·</Text>
            <Pressable onPress={() => pickState('not_done')} hitSlop={8}><Text style={[s.recLink, state === 'not_done' && s.recOn]}>Not done</Text></Pressable>
          </View>
        ) : null}
        {state === 'disrupted' ? (
          <>
            <Text style={s.subLabel}>Disruption reason</Text>
            <View style={s.chips}>
              <Chip title="Not specified" on={!reason} onPress={() => setReason(null)} />
              {DISRUPTION_REASONS.map((r) => <Chip key={r} title={r} on={reason === r} onPress={() => setReason(r)} />)}
            </View>
          </>
        ) : null}

        {/* ---- when ---- */}
        <Text style={s.label}>Scheduled for</Text>
        <View style={s.chips}>
          {days.map((d) => <Chip key={d.date} title={d.label} on={date === d.date} onPress={() => setDate(d.date)} />)}
          {!onQuickDay ? <Chip title={relativeDayLabel(date, today)} on onPress={() => {}} /> : null}
        </View>
        <View style={s.pickRow}>
          <Text style={T.sub}>Another day</Text>
          <DayPicker label="Scheduled for" value={date} onChange={setDate} />
        </View>
        {date !== a.date && a.isKeyTask ? <Text style={[T.meta, { marginTop: S[2] }]}>Moving it ends its key-task place on {relativeDayLabel(a.date, today).toLowerCase()}.</Text> : null}

        <View style={s.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={T.body}>Key task</Text>
            <Text style={T.meta}>{key ? 'One of the day’s key tasks' : keysLeft > 0 ? 'Up to three a day' : 'Three already chosen'}</Text>
          </View>
          <Switch
            value={key} onValueChange={setKey} disabled={date !== a.date || (!key && keysLeft <= 0) || done0}
            trackColor={{ true: C.gold, false: C.surface3 }} thumbColor={C.text} accessibilityLabel="Key task"
          />
        </View>

        <View style={s.whenRow}>
          <Text style={[s.label, { marginTop: 0, marginBottom: 0, flex: 1 }]}>Time</Text>
          {time ? (
            <>
              <TimePicker label="Time" value={time} onChange={setTime} />
              <Pressable onPress={() => setTime(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="No time"><Text style={s.clear}>Clear</Text></Pressable>
            </>
          ) : <Chip title="Add a time" on={false} onPress={() => setTime(nextHalfHour())} />}
        </View>
        <Text style={s.subLabel}>Duration</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsLine}>
          <Chip title="None" on={!dur} onPress={() => setDur(null)} />
          {durationChoices(dur).map((d) => <Chip key={d} title={fmtDuration(d)} on={dur === d} onPress={() => setDur(d)} />)}
        </ScrollView>

        <View style={[s.whenRow, { marginTop: S[5] }]}>
          <Text style={[s.label, { marginTop: 0, marginBottom: 0, flex: 1 }]}>Remind me</Text>
          {remind ? <TimePicker label="Remind me at" value={remind} onChange={(t) => { setRemind(t); askNotifyPermission(); }} /> : null}
        </View>
        <View style={[s.chips, { marginTop: S[2] }]}>
          {time ? <Chip title="At its time" on={!!remind && remind === remindAt('at', time)} onPress={() => { setRemind(remindAt('at', time)); askNotifyPermission(); }} /> : null}
          {time ? <Chip title="10 min before" on={!!remind && remind === remindAt('before', time)} onPress={() => { setRemind(remindAt('before', time)); askNotifyPermission(); }} /> : null}
          {!remind ? <Chip title="Pick a time" on={false} onPress={() => { setRemind(time || '09:00'); askNotifyPermission(); }} /> : null}
          <Chip title="No reminder" on={!remind} onPress={() => setRemind(null)} />
        </View>

        {notes.length ? <View style={{ marginTop: S[4], gap: 2 }}>{notes.map((n) => <Text key={n} style={T.meta}>{n}</Text>)}</View> : null}

        {hasOwnChecklist(a) ? <Checklist a={a} save={saveChecklist} /> : null}
        {a.sourceType === 'sweep' ? (
          <>
            <Text style={s.label}>To reply</Text>
            <SweepList dateStr={today} empty="Nobody waiting on a reply." />
            <AddReplyName />
            <Button title="Sweep your channels" kind="quiet" onPress={() => router.push('/sweep')} style={{ marginTop: S[3] }} />
          </>
        ) : null}

        {/* ---- what it is ---- */}
        <Text style={s.label}>Category</Text>
        <View style={s.chips}>
          {CATEGORIES.map((c) => (
            <Pressable
              key={c.key} accessibilityRole="radio" accessibilityState={{ selected: cat === c.key }} onPress={() => setCat(cat === c.key ? null : c.key)}
              style={({ pressed }) => [s.catChip, cat === c.key && { borderColor: c.color, backgroundColor: C.surface3 }, pressed && { opacity: 0.7 }]}
            >
              <View style={[s.dot, { backgroundColor: c.color }]} />
              <Text style={[s.catText, cat === c.key && { color: C.text }]}>{c.label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={s.switchRow}>
          <Text style={[T.body, { flex: 1 }]}>Smith & Johnson</Text>
          <Switch value={sjOn} onValueChange={setSjOn} trackColor={{ true: C.gold, false: C.surface3 }} thumbColor={C.text} accessibilityLabel="Smith & Johnson" />
        </View>
        {sjOn ? (
          <View style={s.group}>
            <SelectRow label="Client" value={nameOf(clients, client, (r) => String(r.name || ''), 'No client')}
              onPress={() => pickSJ('client', clients, client, setClient)} />
            <SelectRow label="With" value={nameOf(teamList, team, (r) => String(r.name || ''), 'Nobody')} last
              onPress={() => pickSJ('team', teamList, team, setTeam)} />
          </View>
        ) : null}

        {moves.length ? (
          <>
            <Text style={s.label}>Moves</Text>
            <View style={s.chips}>
              <Chip title="None" on={!outcome} onPress={() => setOutcome(null)} />
              {moves.map((o) => <Chip key={o.id} title={o.text} on={outcome === o.id} onPress={() => setOutcome(o.id)} />)}
            </View>
          </>
        ) : null}

        <Pressable style={s.more} onPress={() => setMoreOpen(!moreOpen)} accessibilityRole="button" accessibilityState={{ expanded: moreOpen }}>
          <Text style={[T.sub, { flex: 1 }]}>Goal, links and minimum version</Text>
          <Text style={[T.sub, { transform: [{ rotate: moreOpen ? '90deg' : '0deg' }] }]}>›</Text>
        </Pressable>
        {moreOpen ? (
          <>
            <View style={s.group}>
              <SelectRow label="Goal" value={nameOf(goalList, goal, goalLabel, 'No goal')} last={!matterList.length && !convList.length}
                onPress={() => pick('Goal', goalList, goalLabel, goal, 'No goal', setGoal)} />
              {matterList.length ? (
                <SelectRow label="Part of" value={nameOf(matterList, matter, (m) => String(m.title || 'Untitled matter'), 'No matter')} last={!convList.length}
                  onPress={() => pick('Part of', matterList, (m) => String(m.title || 'Untitled matter'), matter, 'No matter', setMatter)} />
              ) : null}
              {convList.length ? (
                <SelectRow label="Conversation" value={nameOf(convList, conv, convName, 'None')} last
                  onPress={() => pick('Conversation', convList, convName, conv, 'None', setConv)} />
              ) : null}
            </View>
            <Text style={s.subLabel}>Minimum version</Text>
            <TextInput style={s.input} value={minVer} onChangeText={setMinVer} placeholder="e.g. 20-minute home workout" placeholderTextColor={C.text3} accessibilityLabel="Minimum version" />
          </>
        ) : null}

        <ActionPhotos uid={uid} actionId={a.id} />
        <ActionFiles uid={uid} actionId={a.id} />

        <Updates uid={uid} a={a} today={today} add={addNote} />

        {/* ---- now ---- */}
        <View style={[s.group, { marginTop: S[6] }]}>
          {canFocus ? (
            focused ? (
              <ActRow label="Current focus ✓" meta="Clear" onPress={() => { setFocus(null); router.back(); }} />
            ) : (
              <View style={s.focusRow}>
                <Text style={[T.body, { marginBottom: S[3] }]}>Set as current focus</Text>
                <View style={s.chips}>
                  <Chip title="No timer" on={false} onPress={() => focusOn(null)} />
                  {FOCUS_TIMER_CHOICES.slice(0, 6).map((m) => <Chip key={m} title={fmtDuration(m)} on={false} onPress={() => focusOn(m)} />)}
                </View>
              </View>
            )
          ) : null}
          <ActRow label="Pin now" meta="to your devices" onPress={() => pinNow(clean(title) || a.title, a.id, a.date)} />
          <ActRow label="Delete" danger last onPress={confirmDelete} />
        </View>
        <View style={{ height: 90 }} />
      </ScrollView>
      <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, S[4]) }]}>
        <Button title="Save" onPress={save} disabled={busy} />
      </View>
    </KeyboardAvoidingView>
  );
}

function nextHalfHour(): string {
  const d = new Date();
  const m = d.getHours() * 60 + d.getMinutes();
  const n = Math.min(23 * 60 + 30, Math.ceil((m + 1) / 30) * 30);
  return ('0' + Math.floor(n / 60)).slice(-2) + ':' + ('0' + (n % 60)).slice(-2);
}

function SelectRow({ label, value, onPress, last }: { label: string; value: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label + ': ' + value}
      style={({ pressed }) => [s.row, !last && s.rowLine, pressed && { backgroundColor: C.surface3 }]}>
      <Text style={[T.body, { flex: 1 }]}>{label}</Text>
      <Text style={[T.sub, { maxWidth: '60%' }]} numberOfLines={1}>{value}</Text>
      <Text style={[T.sub, { marginLeft: S[2] }]}>›</Text>
    </Pressable>
  );
}

function ActRow({ label, meta, onPress, danger, last }: { label: string; meta?: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => [s.row, !last && s.rowLine, pressed && { backgroundColor: C.surface3 }]}>
      <Text style={[T.body, { flex: 1 }, danger && { color: C.danger }]}>{label}</Text>
      {meta ? <Text style={T.meta}>{meta}</Text> : null}
    </Pressable>
  );
}

// ---- its own checklist: each tick, edit and addition saves at once ----
function Checklist({ a, save }: { a: Action; save: (id: string, items: unknown[]) => Promise<void> }) {
  const [items, setItems] = useState<CheckItem[]>(Array.isArray(a.checklist) ? (a.checklist as CheckItem[]) : []);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const commit = (next: CheckItem[]) => { setItems(next); save(a.id, next); };
  const left = items.filter((x) => !x.done).length;
  return (
    <>
      <View style={s.labelRow}>
        <Text style={s.label}>Checklist</Text>
        {items.length ? <Text style={[T.meta, { marginTop: S[5] }]}>{items.length - left} of {items.length}</Text> : null}
      </View>
      <View style={s.group}>
        {items.map((x) => (
          <View key={x.id} style={[s.row, s.rowLine, { minHeight: 48 }]}>
            <Tick done={x.done} label={x.text} onPress={() => commit(checklistToggle(items, x.id, new Date().toISOString()))} />
            {editing === x.id ? (
              <TextInput
                style={[T.body, s.itemInput]} value={editText} onChangeText={setEditText} autoFocus returnKeyType="done"
                onBlur={() => { commit(checklistEdit(items, x.id, editText)); setEditing(null); }} accessibilityLabel="Edit item"
              />
            ) : (
              <Pressable style={{ flex: 1, marginLeft: S[3] }} onPress={() => { setEditing(x.id); setEditText(x.text); }}>
                <Text style={[T.body, x.done && { color: C.text3, textDecorationLine: 'line-through' }]}>{x.text}</Text>
              </Pressable>
            )}
          </View>
        ))}
        <View style={[s.row, { minHeight: 48 }]}>
          <View style={s.addDot}><Text style={{ color: C.text3, fontSize: 18, lineHeight: 20 }}>+</Text></View>
          <TextInput
            style={[T.body, s.itemInput]} value={draft} onChangeText={setDraft} placeholder="Add an item" placeholderTextColor={C.text3}
            returnKeyType="done" blurOnSubmit={false} accessibilityLabel="Add an item"
            onSubmitEditing={() => { if (draft.trim()) { commit(checklistAdd(items, draft)); setDraft(''); } }}
          />
        </View>
      </View>
    </>
  );
}

// ---- private updates: his notes and the facts Ledger records; only he sees them ----
function Updates({ uid, a, today, add }: { uid: string; a: Action; today: string; add: (id: string, text: string) => Promise<void> }) {
  const list = useActionUpdates(uid, a.id);
  const [text, setText] = useState('');
  const sorted = useMemo(() => (list ? sortUpdates(list) : []), [list]);
  const send = () => { const t = text.trim(); if (!t) return; add(a.id, t); setText(''); };
  return (
    <View style={{ marginTop: S[7] }}>
      <Text style={T.h2}>Private updates</Text>
      <Text style={[T.meta, { marginTop: 4 }]}>Only you can see these.</Text>
      <View style={{ marginTop: S[4] }}>
        {list === null ? <Text style={T.meta}>Loading…</Text> : null}
        {list && !sorted.length ? <Text style={T.sub}>Nothing yet. Add a note on how it’s going.</Text> : null}
        {sorted.map((e) => {
          const note = e.type === 'comment';
          return (
            <View key={e.id} style={s.tlRow}>
              <View style={[s.tlDot, note ? { backgroundColor: C.gold } : e.type === 'completed' ? { backgroundColor: C.good } : null]}>
                {e.type === 'completed' ? <Check size={9} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={note ? T.body : T.sub}>{actionEventText(e, today)}</Text>
                <Text style={[T.meta, { marginTop: 2 }]}>{whenLabel(e.at, today)}</Text>
              </View>
            </View>
          );
        })}
      </View>
      <View style={s.compose}>
        <TextInput
          style={[T.body, { flex: 1, paddingVertical: 10 }]} value={text} onChangeText={setText} multiline maxLength={500}
          placeholder="Add an update…" placeholderTextColor={C.text3} accessibilityLabel="Add a private update"
        />
        <Pressable onPress={send} disabled={!text.trim()} accessibilityRole="button" hitSlop={8} style={{ opacity: text.trim() ? 1 : 0.4, paddingLeft: S[3] }}>
          <Text style={{ color: C.gold, fontWeight: '700', fontSize: 16 }}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}

function whenLabel(ms: number, today: string): string {
  const d = new Date(ms);
  const day = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  const hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  if (day === today) return 'Today · ' + hm;
  if (day === addDays(today, -1)) return 'Yesterday · ' + hm;
  return relativeDayLabel(day, today) + ' · ' + hm;
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  subLabel: { ...T.meta, marginTop: S[3], marginBottom: S[2] } as object,
  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  by: { fontSize: 12, color: C.gold2, marginTop: S[6] },
  input: {
    backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingTop: 13, paddingBottom: 13,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, textAlignVertical: 'top',
  },
  whyInput: { fontStyle: 'italic', minHeight: 48 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  chipsLine: { gap: S[2], paddingRight: S[5] },
  record: { flexDirection: 'row', alignItems: 'center', gap: S[2], marginTop: S[3] },
  recLink: { color: C.gold, fontSize: 13, fontWeight: '600' },
  recOn: { textDecorationLine: 'underline' },
  pickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S[3], minHeight: 44 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: S[5], gap: S[3], minHeight: 44 },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: S[3], marginTop: S[6], minHeight: 44 },
  clear: { color: C.text2, fontSize: 14 },
  catChip: {
    flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 36, paddingHorizontal: 12, borderRadius: 18,
    backgroundColor: C.surface2, borderWidth: 1, borderColor: C.line2,
  },
  catText: { color: C.text2, fontSize: 14, fontWeight: '500' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  group: { marginTop: S[3], backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: S[4] },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line2 },
  itemInput: { flex: 1, marginLeft: S[3], paddingVertical: 10 },
  addDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.2, borderColor: C.line2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  more: { flexDirection: 'row', alignItems: 'center', marginTop: S[6], minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2, paddingTop: S[2] },
  focusRow: { padding: S[4], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line2 },
  tlRow: { flexDirection: 'row', gap: S[3], paddingVertical: S[2] },
  tlDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: C.surface3, borderWidth: 1, borderColor: C.line2, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  compose: {
    flexDirection: 'row', alignItems: 'center', marginTop: S[3], backgroundColor: C.surface2, borderRadius: R.md,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, paddingHorizontal: S[4], minHeight: 48,
  },
  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: S[5], paddingTop: S[3],
    backgroundColor: C.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2,
  },
});
