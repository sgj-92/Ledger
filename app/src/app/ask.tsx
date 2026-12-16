// Ask Claude (index.html openAskClaudeSheet; docs/CLAUDE_ASSISTANT.md). What he types goes to
// Ledger's own `assistant` function, signed in as him; Claude reads the Ledger there and
// answers, often with changes. Adds and changes are made at once, with Undo; removals (and
// anything that reaches someone else at Home) wait for his OK. Ledger Native makes each change
// itself, through the same records and rules as his own edits (core/assistantApply.ts).
//
// Params: message (sent on open, as the reviews' "Draft with Claude" does), back (with area
// and ws: a way back to that week's review), threadId (carry on a conversation).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import { useList } from '../data/live';
import * as fb from '../data/firebase';
import * as hd from '../data/home';
import { addHomeItems, dailyItems, delRepeat, docs, listBatch, newItemId, newRepeatId, setRepeat, templateStatus } from '../data/assistant';
import { callServer } from '../data/server';
import { pickPhotos } from '../data/photos';
import { choose } from '../ui/choose';
import { Button, Check, SheetHead, Toast, ToastMsg } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import {
  applyLabel, applyToast, appliedStatus, backLabel, CardState, Change, changeView, headLabel, Look, OFFLINE, Reply, replyError, splitProposal, undoToast, warnLine,
} from '../core/assistant';
import { applyChange, Env, recordProposal, undoAll, Undo } from '../core/assistantApply';
import { clearedFocusDoc, focusIsAction } from '../core/focus';
import { isListEditor, mealsPeople, topOrder } from '../core/home';
import { jpegDataUrl } from '../core/media';
import { startsOnOf } from '../core/plan';

type Said = { key: string; who: 'you' | 'claude' | 'error'; text: string; photo?: string | null };
type Card = {
  key: string; who: 'proposal'; auto: boolean; pid: string; total: number; summary: string; changes: Change[]; state: CardState;
  picked: Record<number, boolean>; done: Record<number, boolean>; held: Record<number, string>; undo: Undo[];
};
type Turn = Said | Card;

// a photo for Claude to read (a list on the fridge, a receipt): about 1,600px, as on the web
const PHOTO_STEPS = [{ maxDim: 1600, quality: 0.7 }, { maxDim: 1200, quality: 0.6 }, { maxDim: 900, quality: 0.55 }];
const HINT = 'Tell Claude what you did, or what to change — Actions, the plan, goals, Comms, S&J, People, Home, routines, reminders — and it’s done, with Undo. Ask “what’s missing today?” and fill the gaps. Removals, and anything that reaches Abi or Magda, wait for your OK.';

let seq = 0;
const nextKey = () => 't' + ++seq;

export default function Ask() {
  const p = useLocalSearchParams<{ message?: string; back?: string; area?: string; ws?: string; threadId?: string }>();
  const { user, today, focus, presets, writeFocusDoc } = useStore();
  const h = useHome();
  const sj = useList<{ name?: string; title?: string }>('ledger_sj');
  const goals = useList<{ title?: string }>('ledger_priorities');
  const matters = useList<{ title?: string }>('ledger_matters');
  const convs = useList<{ title?: string }>('ledger_conversations');
  const uid = user ? user.uid : '';

  const [turns, setTurns] = useState<Turn[]>([]);
  const turnsRef = useRef<Turn[]>([]);
  const put = useCallback((fn: (t: Turn[]) => Turn[]) => { turnsRef.current = fn(turnsRef.current); setTurns(turnsRef.current); }, []);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState(false);   // an Apply or Undo under way
  const [placeholder, setPlaceholder] = useState('e.g. 5k run this morning, 88.4kg, chicken salad for lunch');
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const thread = useRef<string | null>(p.threadId ? String(p.threadId) : null);
  const applied = useRef<Record<string, number[]>>({});
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const look = useMemo<Look>(() => {
    const by = (l: { id: string; name?: string; title?: string }[]) => (id: string) => { const r = l.find((x) => x.id === id); return r ? (r.title || r.name || null) : null; };
    const fns = { sj: by(sj), goal: by(goals), matter: by(matters), conversation: by(convs) };
    return { today, me: uid, startsOn: startsOnOf(presets as { weekStartsOn?: unknown } | null), name: (k, id) => fns[k](id) };
  }, [today, uid, presets, sj, goals, matters, convs]);

  // what the apply engine reads and writes through: his records, his Home, as him
  const env = useMemo<Env>(() => ({
    docs, today, now: () => new Date().toISOString(),
    saveAction: (id, patch, events) => fb.saveActionChange(uid, id, patch, events),
    completed: async (id) => {
      fb.cleanupPins(id);
      if (focusIsAction(focus, id)) await writeFocusDoc(clearedFocusDoc(uid, await fb.deviceId(), new Date().toISOString()));
    },
    home: !h.homeId || !h.me ? null : {
      me: h.me, homeId: h.homeId,
      memberActive: (u) => h.ctx.members.some((m) => m.uid === u && m.status === 'active'),
      find: h.find,
      isListEditor: (r) => isListEditor(h.ctx, r),
      topOrder: (rid) => topOrder(h.items[rid] || []),
      newId: hd.newId,
      newItemId,
      createRequest: (id, rec, meta, items) => hd.create(id, rec, h.me, meta, items),
      addItems: addHomeItems,
      deleteItems: hd.deleteItems,
      finish: (r) => h.finish(r, true),
      remove: (r) => hd.softDelete(r.id, h.me, !!(r as { linkedActionId?: string | null }).linkedActionId),
      admin: h.ctx.admin,
      dailyOn: (u) => h.daily.some((x) => x.uid === u && x.status === 'active'),
      mealsDoc: (ws) => h.meals[ws] || null,
      mealsPeople: (ws) => mealsPeople(h.ctx, h.meals, ws, h.homeId),
      template: (id) => h.recurring.find((t) => t.id === id) || null,
      newRepeatId,
      dailyItems,
      setRepeat,
      delRepeat,
      mealsWrite: (ws, exists, people, patch) => hd.mealsWrite(h.homeId, ws, h.me, exists, people, patch),
      listBatch,
      templateStatus: (id, st) => templateStatus(id, h.me, st),
    },
  }), [uid, today, focus, writeFocusDoc, h]);
  const envRef = useRef(env);
  envRef.current = env;

  const say = (t: string, undo?: () => void) => setToast({ text: t, undo, key: Date.now() });
  const patchCard = (key: string, fn: (c: Card) => Card) => put((list) => list.map((t) => (t.key === key && t.who === 'proposal' ? fn(t) : t)));
  const cardOf = (key: string) => turnsRef.current.find((t): t is Card => t.key === key && t.who === 'proposal') || null;

  // Apply what is ticked (or, for what is made at once, all of it): each change on the record
  // as it stands, and only if what it touches is still as Claude saw it
  const apply = useCallback(async (key: string, quiet = false) => {
    const t = cardOf(key);
    if (!t) return;
    setWorking(true);
    const chosen = t.auto ? t.changes : t.changes.filter((c) => t.picked[c.n]);
    const done: Record<number, boolean> = {}, held: Record<number, string> = {}, undo: Undo[] = [];
    for (const c of chosen) {
      const r = await applyChange(c, envRef.current);
      if (r.ok) { done[c.n] = true; undo.push(r.undo); } else held[c.n] = r.why;
    }
    const n = Object.keys(done).length, hn = Object.keys(held).length;
    patchCard(key, (c) => ({ ...c, state: n ? 'applied' : 'held', done, held, undo }));
    // one answer may be applied in two parts (what is made at once, then what he ticks)
    const all = applied.current[t.pid] || [];
    Object.keys(done).forEach((k) => { if (!all.includes(Number(k))) all.push(Number(k)); });
    applied.current[t.pid] = all;
    const nowIso = new Date().toISOString();
    recordProposal(docs, t.pid, { status: appliedStatus(all.length, t.total), applied: all.map((k) => ({ n: k })), appliedAt: nowIso }, nowIso);
    setWorking(false);
    if (!n) { say(applyToast(0, hn, t.auto)); return; }
    if (!quiet) say(applyToast(n, hn, t.auto), () => { undoCard(key); });
  }, []);   // reads the latest turns and env through refs, so it never goes stale

  const undoCard = useCallback(async (key: string) => {
    const t = cardOf(key);
    if (!t || t.state !== 'applied') return;
    setWorking(true);
    const kept = await undoAll(t.undo, envRef.current);
    patchCard(key, (c) => ({ ...c, state: 'undone' }));
    const nowIso = new Date().toISOString();
    recordProposal(docs, t.pid, { status: 'undone', undoneAt: nowIso }, nowIso);
    setWorking(false);
    say(undoToast(kept));
  }, []);

  const send = useCallback(async (raw?: string) => {
    const msg = (raw != null ? raw : text).trim(), img = raw != null ? null : photo;
    if (busy || (!msg && !img)) return;
    if (raw == null) { setText(''); setPhoto(null); }
    put((l) => [...l, { key: nextKey(), who: 'you', text: msg, photo: img ? jpegDataUrl(img) : null }]);
    setBusy(true);
    const res = await callServer<Reply>('assistant', {
      threadId: thread.current, message: msg, today, ...(img ? { image: { mediaType: 'image/jpeg', data: img } } : {}),
    });
    setBusy(false);
    if (!res.ok) {
      put((l) => [...l, { key: nextKey(), who: 'error', text: res.status === 0 ? OFFLINE : replyError(false, res.body) || OFFLINE }]);
      return;
    }
    const b = res.body || {};
    if (b.threadId) thread.current = b.threadId;
    if (b.reply) put((l) => [...l, { key: nextKey(), who: 'claude', text: String(b.reply) }]);
    const prop = b.proposal;
    if (!prop || !Array.isArray(prop.changes) || !prop.changes.length) return;
    const sp = splitProposal(prop);
    applied.current[prop.id] = [];
    const base = { who: 'proposal' as const, pid: prop.id, total: prop.changes.length, done: {}, held: {}, undo: [] };
    let autoKey = '';
    if (sp.autos.length) {
      autoKey = nextKey();
      put((l) => [...l, { ...base, key: autoKey, auto: true, summary: sp.autoSummary, changes: sp.autos, state: 'open', picked: {} }]);
    }
    if (sp.rest.length) {
      const picked: Record<number, boolean> = {};
      sp.rest.forEach((c) => { picked[c.n] = true; });
      // a newer proposal replaces the one before it
      put((l) => [...l.map((t) => (t.who === 'proposal' && t.state === 'open' && !t.auto ? { ...t, state: 'replaced' as const } : t)),
        { ...base, key: nextKey(), auto: false, summary: sp.restSummary, changes: sp.rest, state: 'open', picked }]);
    }
    // with changes to review below, the card's own Undo is enough: no toast over Apply
    if (autoKey) await apply(autoKey, sp.rest.length > 0);
  }, [text, photo, busy, today, put, apply]);

  // the reviews' "Draft with Claude": its message goes as soon as the sheet opens
  const sentFirst = useRef(false);
  useEffect(() => {
    if (sentFirst.current || !p.message || !uid) return;
    sentFirst.current = true;
    send(String(p.message));
  }, [p.message, uid, send]);

  async function addPhoto() {
    const i = await choose('Add a photo', ['Take a photo', 'Choose from library']);
    if (i < 0) return;
    try {
      const got = await pickPhotos(i === 0 ? 'camera' : 'library', 1, PHOTO_STEPS);
      if (!got.length) return;
      setPhoto(got[0]);
      if (!text.trim()) setPlaceholder('e.g. Add these to tomorrow’s Food Plan');
    } catch (e) {
      say(e instanceof Error && e.message ? e.message : 'That photo couldn’t be read');
    }
  }

  const showBack = !!p.back && !busy && turns.length > 0;
  const area = String(p.area || 'business');

  return (
    // The thread scrolls between a fixed head and the compose bar, so it must not be the ScrollView a
    // formSheet finds and stretches to the whole sheet (react-native-screens does that to a ScrollView
    // among the sheet's top-level native views, which put the thread over the head). This unflattened
    // wrapper keeps the head, thread and compose bar in their own column, laid out by flex alone.
    <View style={s.fill} collapsable={false}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.fill}>
      <View style={s.headWrap}>
        <SheetHead title="Ask Claude" sub="Add, change and log anything. Done at once, with Undo; removals wait for your OK." onClose={() => router.back()} />
      </View>
      <ScrollView
        ref={scroll} style={s.fill} contentContainerStyle={s.thread} keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        accessibilityLiveRegion="polite"
      >
        {!turns.length && !busy ? <Text style={[T.sub, s.hint]}>{HINT}</Text> : null}
        {turns.map((t) => (t.who === 'proposal'
          ? <ProposalCard
              key={t.key} t={t} look={look} working={working}
              onToggle={(n) => patchCard(t.key, (c) => ({ ...c, picked: { ...c.picked, [n]: !c.picked[n] } }))}
              onApply={() => apply(t.key)}
              onChange={() => { setPlaceholder('What should be different?'); input.current?.focus(); }}
              onCancel={() => {
                patchCard(t.key, (c) => ({ ...c, state: 'cancelled' }));
                const nowIso = new Date().toISOString();
                recordProposal(docs, t.pid, { status: 'cancelled' }, nowIso);
              }}
              onUndo={() => undoCard(t.key)}
            />
          : (
            <View key={t.key} style={[s.turn, t.who === 'you' ? s.you : t.who === 'error' ? s.err : s.claude]}>
              {t.who === 'you' && t.photo ? <Image source={{ uri: t.photo }} style={s.turnPhoto} accessibilityLabel="Your photo" /> : null}
              {t.text ? <Text style={[s.turnText, t.who === 'you' && { color: C.text }, t.who === 'error' && { color: C.danger }]} selectable>{t.text}</Text> : null}
            </View>
          )))}
        {busy ? (
          <View style={[s.turn, s.claude, s.wait]} accessible accessibilityLabel="Claude is working">
            <View style={s.dot} /><View style={[s.dot, { opacity: 0.6 }]} /><View style={[s.dot, { opacity: 0.3 }]} />
          </View>
        ) : null}
        {showBack ? (
          <Button kind="quiet" title={backLabel(area)} style={{ marginTop: S[3] }}
            onPress={() => router.replace({ pathname: '/review', params: { area, ws: String(p.ws || '') } })} />
        ) : null}
      </ScrollView>
      <View style={s.compose}>
        {photo ? (
          <View style={s.pending}>
            <Image source={{ uri: jpegDataUrl(photo) }} style={s.pendingImg} accessibilityLabel="The photo to send" />
            <Pressable accessibilityRole="button" accessibilityLabel="Remove the photo" hitSlop={10} onPress={() => setPhoto(null)} style={s.pendingX}>
              <Text style={{ color: C.text, fontSize: 13, fontWeight: '700' }}>✕</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={s.row}>
          <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" onPress={addPhoto} hitSlop={6} style={s.photoBtn}>
            <Text style={{ color: C.text2, fontSize: 20 }}>＋</Text>
          </Pressable>
          <TextInput
            ref={input} style={s.input} value={text} onChangeText={setText} placeholder={placeholder} placeholderTextColor={C.text3}
            multiline maxLength={4000} accessibilityLabel="Ask Claude" returnKeyType="send" submitBehavior="submit" onSubmitEditing={() => send()}
          />
          <Pressable
            accessibilityRole="button" accessibilityLabel="Send" accessibilityState={{ disabled: busy }} disabled={busy || (!text.trim() && !photo)}
            onPress={() => send()} style={({ pressed }) => [s.sendBtn, (busy || (!text.trim() && !photo)) && { opacity: 0.4 }, pressed && { opacity: 0.75 }]}
          >
            <Text style={{ color: C.ink, fontWeight: '700', fontSize: 15 }}>Send</Text>
          </Pressable>
        </View>
      </View>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </KeyboardAvoidingView>
    </View>
  );
}

// a proposal: each change in words, ticked to include it; Apply, Change it, Cancel; Undo after
function ProposalCard({ t, look, working, onToggle, onApply, onChange, onCancel, onUndo }: {
  t: Card; look: Look; working: boolean; onToggle: (n: number) => void; onApply: () => void; onChange: () => void; onCancel: () => void; onUndo: () => void;
}) {
  const open = t.state === 'open' && !t.auto;
  const n = t.changes.filter((c) => t.picked[c.n]).length;
  const warn = open ? warnLine(t.changes, look) : '';
  return (
    <View style={[s.card, t.auto && s.cardLog, (t.state === 'replaced' || t.state === 'cancelled' || t.state === 'undone') && { opacity: 0.6 }]}>
      <View style={s.cardHead}>
        {t.auto && t.state === 'open' ? null : <Text style={[T.label, { color: t.auto ? C.text3 : C.gold }]}>{headLabel(t.state, t.auto)}</Text>}
        <Text style={[T.body, { marginTop: 2 }]}>{t.summary}</Text>
      </View>
      {t.state === 'replaced' || t.state === 'cancelled' ? null : (
        <>
          {warn ? <Text style={[T.sub, { color: C.danger, marginBottom: S[2] }]}>{warn}</Text> : null}
          {t.changes.map((c) => {
            const v = changeView(c, look);
            const on = open ? !!t.picked[c.n] : !!t.done[c.n];
            const why = t.held[c.n];
            const body = (
              <>
                <View style={[s.tick, on && s.tickOn, v.danger && on && { backgroundColor: C.danger, borderColor: C.danger }]}>{on ? <Check size={12} /> : null}</View>
                <View style={{ flex: 1 }}>
                  <Text style={T.body}><Text style={{ fontWeight: '700', color: v.danger ? C.danger : C.text }}>{v.verb}</Text>{v.title ? ' ' + v.title : ''}</Text>
                  {v.lines.map((l, i) => <Text key={i} style={[T.sub, { marginTop: 2 }]}>{l}</Text>)}
                  {why ? <Text style={[T.sub, { marginTop: 2, color: C.danger }]}>{'Not applied: ' + why}</Text> : null}
                </View>
              </>
            );
            return open ? (
              <Pressable key={c.n} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onToggle(c.n)} style={({ pressed }) => [s.change, pressed && { opacity: 0.75 }]}>
                {body}
              </Pressable>
            ) : <View key={c.n} style={s.change}>{body}</View>;
          })}
          {open ? (
            <View style={s.btns}>
              <Button title={applyLabel(n, t.changes.length)} disabled={!n || working} onPress={onApply} style={{ flexGrow: 1 }} />
              <Button kind="quiet" title="Change it" onPress={onChange} />
              <Button kind="link" title="Cancel" onPress={onCancel} />
            </View>
          ) : t.state === 'applied' ? (
            <View style={s.btns}><Button kind="quiet" title="Undo" disabled={working} onPress={onUndo} /></View>
          ) : null}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  headWrap: { paddingHorizontal: S[5], paddingTop: S[3] },
  thread: { paddingHorizontal: S[5], paddingBottom: S[5], gap: S[3] },
  hint: { marginTop: S[2] },
  turn: { maxWidth: '88%', borderRadius: R.md, paddingHorizontal: S[4], paddingVertical: S[3] },
  you: { alignSelf: 'flex-end', backgroundColor: C.surface3 },
  claude: { alignSelf: 'flex-start', backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  err: { alignSelf: 'flex-start', backgroundColor: 'rgba(198,106,84,0.1)' },
  turnText: { fontSize: 16, lineHeight: 22, color: C.text },
  turnPhoto: { width: 180, height: 180, borderRadius: R.sm, marginBottom: S[2] },
  wait: { flexDirection: 'row', gap: 6, paddingVertical: S[4] },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.text2 },
  card: { borderRadius: R.lg, backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, padding: S[4] },
  cardLog: { backgroundColor: C.surface },
  cardHead: { marginBottom: S[3] },
  change: { flexDirection: 'row', gap: S[3], paddingVertical: S[2], minHeight: 44 },
  tick: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.6, borderColor: C.text3, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  tickOn: { backgroundColor: C.gold, borderColor: C.gold },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[3], alignItems: 'center' },
  compose: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2, paddingHorizontal: S[4], paddingTop: S[3], paddingBottom: S[6], backgroundColor: C.surface },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: S[2] },
  photoBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 44, maxHeight: 140, backgroundColor: C.surface2, borderRadius: R.md, paddingHorizontal: S[3], paddingTop: 12, paddingBottom: 12, color: C.text, fontSize: 16 },
  sendBtn: { height: 44, paddingHorizontal: S[4], borderRadius: R.md, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  pending: { alignSelf: 'flex-start', marginBottom: S[2] },
  pendingImg: { width: 64, height: 64, borderRadius: R.sm },
  pendingX: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
});
