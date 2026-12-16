// Reset sprints on Today and in their sheet (index.html renderSprintEntry, sprintPanelHtml,
// wireSprintPanel, renderSprintHistory). Running: the sprint leads the working day — Next, the
// list, time left. Finished: one quiet line under the Actions.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { currentDeviceId, useStore } from '../data/store';
import { commitSprint, saveKept, watchKept, watchSprints } from '../data/sprint';
import { addDays } from '../core/dates';
import {
  ackTimer, activeSprint, addItems, focusForSprintItem, focusIsSprintItem, KeptItem, moveItem, removeWrite, renameWrite, restoreItem,
  Sprint, sprintCleared, sprintItems, sprintLeftMin, sprintLines, sprintNext, sprintOpenItems, sprintsDoneOn, sprintSummary, sprintTimeUp,
  SprintWrite, toggleWrite, Who,
} from '../core/sprint';
import { anyFocusDoc } from '../core/focusTimer';
import { focusActive } from '../core/focus';
import { C, R, S, T } from './theme';

export const newItemId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export interface Sprints { list: Sprint[]; active: Sprint | null; kept: KeptItem[]; loaded: boolean }

// the last fortnight's sprints (Today shows today's), and what's kept for the next one
export function useSprints(today: string): Sprints {
  const [list, setList] = useState<Sprint[]>([]);
  const [kept, setKept] = useState<KeptItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const { gate } = useStore();
  useEffect(() => {
    if (gate !== 'ready') return undefined;
    const a = watchSprints(addDays(today, -14), (l) => { setList(l); setLoaded(true); });
    const b = watchKept(setKept);
    return () => { a(); b(); };
  }, [today, gate]);
  return useMemo(() => ({ list, active: activeSprint(list), kept, loaded }), [list, kept, loaded]);
}

// a sprint's changes, written with the focus that moves with them
export function useSprintWrites() {
  const { user, today, focus, say } = useStore();
  const live = useRef(focus);
  live.current = focus;
  const who = useCallback(async (): Promise<Who> => ({ uid: user ? user.uid : '', device: await currentDeviceId(), today, nowIso: new Date().toISOString() }), [user, today]);
  const commit = useCallback((w: SprintWrite | null) => (w ? commitSprint(w) : Promise.resolve()), []);
  return useMemo(() => ({
    who,
    commit,
    toggle: async (s: Sprint, id: string) => commit(toggleWrite(s, id, focusActive(live.current), await who())),
    rename: async (s: Sprint, id: string, text: string) => commit(renameWrite(s, id, text, focusActive(live.current), await who())),
    remove: async (s: Sprint, id: string, latest: () => Sprint | null) => {
      const r = removeWrite(s, id, focusActive(live.current), await who());
      if (!r) return;
      await commit(r);
      say('Removed · ' + (r.gone.text.length > 40 ? r.gone.text.slice(0, 39) + '…' : r.gone.text), () => {
        const cur = latest();
        const back = cur ? restoreItem(cur, r.gone, r.at, new Date().toISOString()) : null;
        if (back) commitSprint({ sprint: back, focus: null });
      });
    },
    move: (s: Sprint, id: string, by: -1 | 1) => { const n = moveItem(s, id, by, new Date().toISOString()); return n ? commit({ sprint: n, focus: null }) : Promise.resolve(); },
    add: (s: Sprint, lines: string[]) => { const n = addItems(s, lines, new Date().toISOString(), newItemId); return n ? commit({ sprint: n, focus: null }) : Promise.resolve(); },
    keepGoing: (s: Sprint) => commit({ sprint: ackTimer(s, new Date().toISOString()), focus: null }),
    focusOn: async (s: Sprint, itemId: string) => {
      const it = sprintItems(s).find((x) => x.id === itemId);
      if (!it) return;
      const w = await who();
      await commit({ sprint: s, focus: anyFocusDoc(focusForSprintItem(s, it), w.uid, w.device, w.today, w.nowIso) });
    },
    saveKept,
  }), [who, commit, say]);
}

function useNow(ms: number): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

// no sprint running: one quiet entry beside Overview and Flow
export function SprintEntry({ sp }: { sp: Sprints }) {
  if (!sp.loaded || sp.active) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/sprint')} hitSlop={6} style={({ pressed }) => [st.entry, pressed && { opacity: 0.7 }]}>
      <Text style={st.entryT}>↻ Reset sprint</Text>
    </Pressable>
  );
}

// the running sprint (on Today, or in its sheet)
export function SprintPanel({ s, inSheet }: { s: Sprint; inSheet?: boolean }) {
  const { focus } = useStore();
  const wr = useSprintWrites();
  const now = useNow(15000);
  const latest = useRef(s);
  latest.current = s;
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [addText, setAddText] = useState('');
  const [reorder, setReorder] = useState(false);
  const items = sprintItems(s), nx = sprintNext(s), open = sprintOpenItems(s).length;
  const left = sprintLeftMin(s, now), timeUp = sprintTimeUp(s, now);
  const nxFocus = !!nx && focusIsSprintItem(focusActive(focus), s.id, nx.id);
  const kicker = 'Reset sprint' + (left != null && left > 0 ? ' · ' + left + ' min left' : '');

  const finishEdit = (save: boolean) => {
    const id = editing;
    setEditing(null);
    if (!id || !save) return;
    const v = draft.replace(/\s+/g, ' ').trim();
    if (!v) wr.remove(latest.current, id, () => latest.current);
    else wr.rename(latest.current, id, v);
  };
  const addNow = () => {
    const l = sprintLines(addText);
    setAddText('');
    if (l.length) wr.add(latest.current, l);
  };

  return (
    <View style={[st.panel, inSheet && st.inSheet]}>
      <View style={st.head}>
        <Text style={[T.label, { color: C.gold, flex: 1 }]}>{kicker}</Text>
        {open ? <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/sprint', params: { id: s.id, wrap: '1' } })} hitSlop={8}><Text style={st.link}>Wrap up</Text></Pressable> : null}
      </View>

      {timeUp && !s.timerDoneAt && open ? (
        <View style={st.timeUp}>
          <Text style={T.body}>{s.durationMinutes + ' minutes done · ' + open + ' thing' + (open === 1 ? '' : 's') + ' left'}</Text>
          <View style={st.row}>
            <Pressable accessibilityRole="button" onPress={() => wr.keepGoing(s)} style={st.btn}><Text style={st.btnT}>Keep going</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/sprint', params: { id: s.id, wrap: '1' } })} style={[st.btn, st.btnGold]}><Text style={[st.btnT, { color: C.ink }]}>Wrap up</Text></Pressable>
          </View>
        </View>
      ) : null}

      {nx ? (
        <View style={st.next}>
          <Text style={[T.label, { fontSize: 11 }]}>Next</Text>
          <Text style={[T.body, { fontSize: 18, marginTop: 4 }]}>{nx.text}</Text>
          {nxFocus ? <Text style={[T.meta, { color: C.gold, marginTop: 4 }]}>Now</Text>
            : s.state === 'active' ? (
              <Pressable accessibilityRole="button" onPress={() => wr.focusOn(s, nx.id)} hitSlop={6} style={{ marginTop: S[2] }}>
                <Text style={st.link}>Make it my focus</Text>
              </Pressable>
            ) : null}
        </View>
      ) : (
        <View style={st.next}>
          <Text style={[T.body, { fontSize: 18 }]}>All clear</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/sprint', params: { id: s.id, wrap: '1' } })} style={[st.btn, st.btnGold, { marginTop: S[3], alignSelf: 'stretch' }]}>
            <Text style={[st.btnT, { color: C.ink }]}>Finish sprint</Text>
          </Pressable>
        </View>
      )}

      {items.map((it, i) => {
        const isNext = !!nx && it.id === nx.id;
        return (
          <View key={it.id} style={st.item}>
            <Pressable
              accessibilityRole="checkbox" accessibilityState={{ checked: it.completed }} accessibilityLabel={(it.completed ? 'Undo ' : 'Done: ') + it.text}
              onPress={() => wr.toggle(latest.current, it.id)} hitSlop={8} style={[st.tick, it.completed && st.tickOn]}
            >
              {it.completed ? <Text style={{ color: C.ink, fontSize: 12, fontWeight: '700' }}>✓</Text> : null}
            </Pressable>
            {editing === it.id ? (
              <TextInput
                value={draft} onChangeText={setDraft} autoFocus maxLength={200} returnKeyType="done" accessibilityLabel="Rename"
                onSubmitEditing={() => finishEdit(true)} onBlur={() => finishEdit(true)} style={st.edit}
              />
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={'Rename: ' + it.text} onPress={() => { setDraft(it.text); setEditing(it.id); }} style={{ flex: 1, paddingVertical: 6 }}>
                <Text style={[T.body, it.completed && st.doneT, isNext && { color: C.gold }]}>{it.text}</Text>
              </Pressable>
            )}
            {reorder && items.length > 1 ? (
              <View style={{ flexDirection: 'row' }}>
                <Pressable accessibilityRole="button" accessibilityLabel={'Move up: ' + it.text} disabled={i === 0} onPress={() => wr.move(latest.current, it.id, -1)} hitSlop={6} style={[st.arrow, i === 0 && { opacity: 0.3 }]}><Text style={st.arrowT}>↑</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={'Move down: ' + it.text} disabled={i === items.length - 1} onPress={() => wr.move(latest.current, it.id, 1)} hitSlop={6} style={[st.arrow, i === items.length - 1 && { opacity: 0.3 }]}><Text style={st.arrowT}>↓</Text></Pressable>
              </View>
            ) : null}
          </View>
        );
      })}

      {adding ? (
        <TextInput
          value={addText} onChangeText={setAddText} autoFocus placeholder="Another thing…" placeholderTextColor={C.text3} returnKeyType="done"
          blurOnSubmit={false} onSubmitEditing={addNow} onBlur={() => { addNow(); setAdding(false); }} multiline={addText.includes('\n')}
          accessibilityLabel="Add to the sprint" style={[st.edit, { marginTop: S[2] }]}
        />
      ) : null}
      <View style={st.foot}>
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)} hitSlop={8}><Text style={st.link}>＋ Add</Text></Pressable>
        {items.length > 1 ? <Pressable accessibilityRole="button" onPress={() => setReorder(!reorder)} hitSlop={8} style={{ marginLeft: S[4] }}><Text style={st.link}>{reorder ? 'Done' : 'Reorder'}</Text></Pressable> : null}
        <Text style={[T.meta, { marginLeft: 'auto' }]}>{open ? open + ' remaining' : sprintCleared(s) + ' cleared'}</Text>
      </View>
    </View>
  );
}

// finished today: a quiet line each, under the Actions
export function SprintHistory({ sp, today }: { sp: Sprints; today: string }) {
  const done = sprintsDoneOn(sp.list, today);
  if (!done.length) return null;
  return (
    <View style={{ marginTop: S[4] }}>
      {done.map((s) => (
        <Pressable key={s.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/sprint', params: { id: s.id } })} style={st.hist}>
          <Text style={{ color: C.gold, fontSize: 13 }}>✓</Text>
          <Text style={T.meta}>{'Reset sprint · ' + sprintSummary(s)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  entry: { alignSelf: 'flex-end', minHeight: 36, justifyContent: 'center', marginTop: S[2] },
  entryT: { color: C.gold, fontSize: 14, fontWeight: '600' },
  panel: { backgroundColor: C.surface3, borderRadius: R.lg, padding: S[4], marginTop: S[3], borderWidth: StyleSheet.hairlineWidth, borderColor: C.gold2 },
  inSheet: { marginTop: S[2] },
  head: { flexDirection: 'row', alignItems: 'center' },
  link: { color: C.gold, fontSize: 15, fontWeight: '600' },
  timeUp: { backgroundColor: C.surface, borderRadius: R.md, padding: S[3], marginTop: S[3] },
  row: { flexDirection: 'row', gap: S[2], marginTop: S[3] },
  btn: { flex: 1, minHeight: 40, borderRadius: R.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  btnGold: { backgroundColor: C.gold, borderColor: C.gold },
  btnT: { color: C.text, fontSize: 15, fontWeight: '600' },
  next: { marginTop: S[3], marginBottom: S[2] },
  item: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 44 },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.4, borderColor: C.text3, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: C.gold, borderColor: C.gold },
  doneT: { color: C.text3, textDecorationLine: 'line-through' },
  edit: { flex: 1, color: C.text, fontSize: 16, minHeight: 40, paddingHorizontal: S[3], borderRadius: R.sm, backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  arrow: { minWidth: 32, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  arrowT: { color: C.gold, fontSize: 18 },
  foot: { flexDirection: 'row', alignItems: 'center', marginTop: S[3] },
  hist: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 36 },
});
