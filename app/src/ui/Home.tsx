// Home's shared pieces: a request's row (ticked off with Undo), a section with its count, a
// checklist (ticks, stars, renames, a pasted list), the updates timeline with its composer,
// and the on/off option. Everything shown was written by someone at Home: text only.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import * as hd from '../data/home';
import { useHome } from '../data/homeStore';
import { Check, Tick } from './parts';
import { DayPicker } from './Pickers';
import { ItemBell, ItemMoveTools, MoveLeft, RecipeFilter, RecipePick, ShopHead, ShopPick, useRecipeFilter, useShopMemory, useWatches } from './HomeLists';
import type { DragGroup } from './ListDrag';
import { DragList } from './ListDrag';
import { hasRecipe, liveFilter, mealDishes, recipeCounts, recipeNames, recipesOf, toggled } from '../core/homeRecipes';
import * as hs from '../data/homeShops';
import { groupByShop, isGrouped, orderBetween, shopOf, shopsOf } from '../core/homeShops';
import { carriedLabel } from '../core/homeLists';
import { C, R, S, T } from './theme';
import type { HomeCtx, HomeEntry, HomeItem, HomeReq } from '../core/home';
import {
  activityLine, dueLabel, eventText, isItemEditor, isOpen, kicker, nameOf, ongoingEventText, overdue, progress, sortEntries, sortItems, statusLabel, tickPatch,
  topOrder, unread, whenLabel, who, listLines, shortDay,
} from '../core/home';

export function openReq(r: HomeReq) {
  if (r.kind === 'daily') router.push({ pathname: '/home-daily', params: { uid: String(r.dailyUid), date: String(r.dailyDate) } });
  else if (r.kind === 'list') router.push({ pathname: '/home-list', params: { id: r.id } });
  else router.push({ pathname: '/home-request', params: { id: r.id } });
}

export function HomeRow({ r, activity, inOngoing }: { r: HomeReq; activity?: boolean; inOngoing?: boolean }) {
  const h = useHome(), c = h.ctx;
  const pending = !!h.pending[r.id], done = pending || r.status === 'done';
  const tickable = canTickHere(c, r, h.linkedAction(r));
  let meta: string;
  if (activity) meta = activityLine(c, r, new Date());
  else {
    const bits: string[] = [];
    if (unread(c, r)) bits.push(nameOf(c, r.latestCommentByUid) + ' updated');
    const due = dueLabel(c, r); if (due) bits.push(due);
    const pg = r.hasChecklist ? progress(h.items[r.id]) : null;
    if (pg && pg.total) bits.push(pg.done + ' of ' + pg.total + (pg.total === 1 ? ' item' : ' items'));
    const og = !inOngoing && r.ongoingId ? h.ongoing.find((o) => o.id === r.ongoingId) : null;
    if (og) bits.push(og.title);
    bits.push(kicker(c, r));
    meta = bits.join(' · ');
  }
  const pill = pending || r.status === 'done' || (r.status === 'requested' && !activity) ? '' : statusLabel(r, c.today);
  const claimable = isOpen(r) && !r.assigneeUid && !!r.recurringId;
  const late = overdue(c, r) && !pending;
  return (
    <View style={[s.row, done && { opacity: 0.6 }]}>
      {tickable || pending ? (
        <Tick done={pending} onPress={() => { if (!pending) h.tickDone(r); }} label={pending ? 'Done: ' + r.text : 'Mark done: ' + r.text} disabled={pending} />
      ) : (
        <View style={[s.mark, r.status === 'done' && { backgroundColor: C.gold, borderColor: C.gold }]}>{r.status === 'done' ? <Check size={11} /> : null}</View>
      )}
      <Pressable onPress={() => openReq(r)} accessibilityRole="button" accessibilityLabel={r.text + ', ' + meta} style={({ pressed }) => [{ flex: 1, paddingVertical: S[2] }, pressed && { opacity: 0.6 }]}>
        <Text style={[T.body, done && { color: C.text3, textDecorationLine: 'line-through' }]} numberOfLines={2}>{r.text}{r.recurringId ? '  ↻' : ''}</Text>
        <Text style={[T.meta, { marginTop: 2 }, unread(c, r) && { color: C.gold }, late && { color: C.danger }]} numberOfLines={2}>{meta}</Text>
      </Pressable>
      {claimable ? <Claim r={r} /> : pill ? <Text style={s.pill} numberOfLines={1}>{pill}</Text> : null}
    </View>
  );
}
// his own, or (an admin) someone else's not on a private day; one on his day is ticked through his Action
function canTickHere(c: HomeCtx, r: HomeReq, a: { status?: string } | null) {
  if (r.assigneeUid === c.me && isOpen(r)) return !a || a.status !== 'completed';
  return c.admin && !!r.assigneeUid && r.assigneeUid !== c.me && !r.linkedActionId && ['requested', 'planned', 'in_progress', 'cant_do'].includes(r.status);
}
function Claim({ r }: { r: HomeReq }) {
  const h = useHome();
  const [busy, setBusy] = useState(false);
  return (
    <Pressable
      disabled={busy} accessibilityRole="button" style={[s.claim, busy && { opacity: 0.5 }]}
      onPress={async () => { setBusy(true); await claimSay(h, r); setBusy(false); }}
    >
      <Text style={{ color: C.gold, fontWeight: '600', fontSize: 13 }}>I’ll do it</Text>
    </Pressable>
  );
}
export async function claimSay(h: ReturnType<typeof useHome>, r: HomeReq, say?: (t: string) => void) {
  const res = await hd.claim(r.id, h.me);
  const msg = res === 'ok' ? 'It’s yours' : res === 'deleted' ? 'That one was deleted.' : res === 'taken' ? 'Someone is already doing it' : 'Couldn’t take it — try again.';
  if (say) say(msg);
  return res;
}

export function Section({ title, count, onMore, children }: { title: string; count?: string; onMore?: () => void; children: React.ReactNode }) {
  const head = (
    <View style={s.secHead}>
      <Text style={T.label}>{title}</Text>
      <View style={s.rule} />
      {count ? <Text style={T.meta}>{count}</Text> : null}
      {onMore ? <Text style={{ color: C.text3, fontSize: 18 }}>›</Text> : null}
    </View>
  );
  return (
    <View>
      {onMore ? <Pressable onPress={onMore} accessibilityRole="button" accessibilityLabel={title + (count ? ', ' + count : '')}>{head}</Pressable> : head}
      <View style={s.card}>{children}</View>
    </View>
  );
}
export const Empty = ({ text }: { text: string }) => <Text style={[T.sub, { padding: S[4] }]}>{text}</Text>;

// on or off, with what it means (the web's cz-opt)
export function Opt({ title, sub, on, onPress }: { title: string; sub?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={title} style={({ pressed }) => [s.opt, pressed && { opacity: 0.7 }]}>
      <View style={[s.box, on && { backgroundColor: C.gold, borderColor: C.gold }]}>{on ? <Check size={12} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={T.body}>{title}</Text>
        {sub ? <Text style={[T.meta, { marginTop: 2 }]}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

// a checklist, live: its own listener, so it shows on any day, made or not
export function Checklist({ rid, r, title, addPlaceholder, onAdd, empty, onDragging }: {
  rid: string; r: HomeReq | null; title: string; addPlaceholder: string; empty?: string;
  onAdd?: (lines: string[], top: number) => void;
  onDragging?: (on: boolean) => void;
}) {
  const h = useHome(), c = h.ctx;
  const [items, setItems] = useState<HomeItem[] | null>(r ? null : []);
  const [text, setText] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const ended = useRef<string | null>(null);
  const watches = useWatches();
  const made = !!r;
  const standing = !!r && r.kind === 'list'; // shops are a standing list's alone
  const memory = useShopMemory(rid, standing);
  useEffect(() => { if (!made) { setItems([]); return; } return hd.watchItems(rid, setItems); }, [rid, made]);
  const editor = r ? isItemEditor(c, r) : true;
  const list = items || [];
  const open = sortItems(list.filter((x) => !x.done)), done = sortItems(list.filter((x) => x.done));
  // recipes (2026-12-28): the list filtered by one, still under its shops
  const [chosen, setChosen] = useRecipeFilter(rid);
  const active = standing ? liveFilter(chosen, list) : null;
  const counts = standing ? recipeCounts(open) : [];
  const names = standing ? recipeNames(list, mealDishes(h.meals)) : [];
  const shownOpen = active ? open.filter((x) => hasRecipe(x, active)) : open;
  const shownDone = active ? done.filter((x) => hasRecipe(x, active)) : done;
  const groups = standing ? groupByShop(shownOpen) : null;
  const grouped = !!groups && isGrouped(groups);
  const dragGroups: DragGroup[] = grouped && groups
    ? groups.map((g) => ({ key: g.shop ? 's:' + g.shop.toLowerCase() : 'any', shop: g.shop, items: g.items }))
    : [{ key: 'all', shop: null, items: shownOpen }];
  function dropped(it: HomeItem, g: DragGroup, prev: HomeItem | null, next: HomeItem | null) {
    const order = orderBetween(prev, next);
    if (grouped && (g.shop || null) !== shopOf(it)) { hs.setItemShop(rid, it, g.shop, h.me, order == null ? undefined : order); return; }
    if (order != null) hd.updateItem(rid, it.id, { order, updatedByUid: h.me, updatedAt: new Date().toISOString() });
  }
  function add() {
    const lines = listLines(text).slice(0, 60);
    if (!lines.length) return;
    if (onAdd) onAdd(lines, topOrder(list));
    else if (standing) hs.addListItems(rid, h.me, lines, topOrder(list), memory, null, active);
    else hd.addItems(rid, h.me, lines, topOrder(list), !!r && !r.hasChecklist);
    setText('');
  }
  function rename(it: HomeItem) {
    const t = draft.trim();
    if (ended.current === it.id) return;
    ended.current = it.id;
    setEditing(null);
    if (!t) { hd.deleteItem(rid, it.id); return; }
    if (t !== it.text) hd.updateItem(rid, it.id, { text: t.slice(0, 200), updatedByUid: h.me, updatedAt: new Date().toISOString() });
  }
  // a shop chosen while editing: the edit ends (its new name kept) and the shop is written at once
  function pickShop(it: HomeItem, shop: string | null) {
    const t = draft.trim().slice(0, 200);
    rename(it);
    if (!t || (shop || null) === shopOf(it)) return;
    hs.setItemShop(rid, { id: it.id, text: t }, shop, h.me);
  }
  function toggleRecipe(it: HomeItem, name: string) {
    hs.setItemRecipes(rid, it.id, toggled(it, name), h.me);
  }
  const row = (it: HomeItem, grip?: React.ReactNode) => (
    <View key={it.id} style={s.item}>
      {grip}
      <Tick done={it.done} label={(it.done ? 'Untick: ' : 'Tick: ') + it.text} disabled={!editor}
        onPress={() => hd.updateItem(rid, it.id, tickPatch(h.me, !it.done, new Date().toISOString()))} />
      {editing === it.id ? (
        <View style={{ flex: 1 }}>
          <TextInput
            style={[s.input, { minHeight: 40 }]} value={draft} onChangeText={setDraft} autoFocus onBlur={() => setTimeout(() => rename(it), 150)} onSubmitEditing={() => rename(it)}
            returnKeyType="done" maxLength={200} accessibilityLabel="Rename item"
          />
          {r && !it.done ? <ItemMoveTools r={r} it={it} text={draft} onMoved={() => { ended.current = it.id; setEditing(null); }} /> : null}
          {standing && !it.done ? <ShopPick shops={shopsOf(list, memory)} current={shopOf(it)} onPick={(v) => pickShop(it, v)} /> : null}
          {standing && !it.done ? <RecipePick names={names} current={recipesOf(it)} onToggle={(v) => toggleRecipe(it, v)} /> : null}
        </View>
      ) : (
        <Pressable style={{ flex: 1, paddingVertical: S[2] }} disabled={!editor} onPress={() => { ended.current = null; setEditing(it.id); setDraft(it.text); }} accessibilityRole="button" accessibilityLabel={'Rename: ' + it.text}>
          <Text style={[T.body, it.done && { color: C.text3, textDecorationLine: 'line-through' }]}>{it.text}</Text>
          {it.carriedFrom && !it.done ? <Text style={[T.meta, { fontSize: 12 }]}>{carriedLabel(it.carriedFrom, c.today)}</Text> : null}
          {standing && recipesOf(it).length ? <Text style={[T.meta, { fontSize: 12 }]} numberOfLines={1}>{recipesOf(it).join(' · ')}</Text> : null}
        </Pressable>
      )}
      {editor && !it.done ? (
        <Pressable hitSlop={8} onPress={() => hd.updateItem(rid, it.id, { starred: !it.starred, updatedByUid: h.me, updatedAt: new Date().toISOString() })}
          accessibilityRole="button" accessibilityLabel={it.starred ? 'Unstar' : 'Star'} style={s.star}>
          <Text style={{ color: it.starred ? C.gold : C.text3, fontSize: 18 }}>{it.starred ? '★' : '☆'}</Text>
        </Pressable>
      ) : null}
      <ItemBell r={r} it={it} watches={watches} />
    </View>
  );
  const count = !list.length ? '' : r && r.kind === 'list' ? (shownOpen.length ? shownOpen.length + ' left' : 'All ticked') : done.length + ' of ' + list.length;
  return (
    <View>
      <View style={s.secHead}>
        <Text style={T.label}>{title}</Text>
        <View style={s.rule} />
        {count ? <Text style={T.meta}>{count}</Text> : null}
      </View>
      {items === null ? <Text style={T.meta}>Loading…</Text> : null}
      {items && !list.length && empty ? <Text style={[T.sub, { marginBottom: S[2] }]}>{empty}</Text> : null}
      {standing && (counts.length || active) ? <RecipeFilter counts={counts} active={active} onPick={setChosen} /> : null}
      {active && !shownOpen.length ? <Text style={[T.sub, { marginVertical: S[2] }]}>{'Everything for ' + active + ' is ticked'}</Text> : null}
      <DragList
        groups={dragGroups} enabled={standing && editor && !editing} onDragging={onDragging}
        heads={grouped ? (g, hot) => (
          <ShopHead rid={rid} shop={g.shop} count={g.items.length} top={topOrder(list)} memory={memory} editor={editor} hot={hot} recipe={active} />
        ) : null}
        row={(it, grip) => row(it, grip)} onDrop={dropped}
      />
      {editor ? (
        <View style={s.addRow}>
          <TextInput
            style={[s.input, { flex: 1, minWidth: 0 }]} value={text} onChangeText={setText} placeholder={active ? 'Add to ' + active : addPlaceholder} placeholderTextColor={C.text3}
            multiline blurOnSubmit returnKeyType="done" onSubmitEditing={add} accessibilityLabel={active ? 'Add to ' + active : addPlaceholder}
          />
          <Pressable onPress={add} disabled={!text.trim()} accessibilityRole="button" style={[s.addBtn, !text.trim() && { opacity: 0.4 }]}>
            <Text style={{ color: C.ink, fontWeight: '600' }}>Add</Text>
          </Pressable>
        </View>
      ) : null}
      {standing && editor && r ? (
        <Pressable onPress={() => router.push({ pathname: '/home-recipe', params: { id: r.id, name: active || '' } })} accessibilityRole="button" style={s.fold}>
          <Text style={s.link}>+ Add a recipe</Text>
        </Pressable>
      ) : null}
      <MoveLeft r={r && !r.deletedAt ? r : null} open={open} editor={editor} />
      {shownDone.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => setShowDone(!showDone)} accessibilityRole="button" accessibilityState={{ expanded: showDone }} style={s.fold}>
            <Text style={s.link}>{(showDone ? '▾ ' : '▸ ') + 'Ticked · ' + shownDone.length}</Text>
          </Pressable>
          {editor && r && r.kind === 'list' ? (
            <Pressable onPress={() => hd.deleteItems(rid, shownDone.map((x) => x.id))} accessibilityRole="button" style={s.fold}>
              <Text style={[s.link, { color: C.text2 }]}>{'Clear ' + shownDone.length + (shownDone.length === 1 ? ' ticked item' : ' ticked items')}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {showDone ? shownDone.map((it) => row(it)) : null}
    </View>
  );
}

// the updates: who did what, and when, then the field to add one
export function Timeline({ entries, ctx, r, ongoing, today }: { entries: HomeEntry[] | null; ctx: HomeCtx; r?: HomeReq; ongoing?: boolean; today: string }) {
  if (entries === null) return <Text style={[T.meta, { marginTop: S[2] }]}>Loading…</Text>;
  const list = sortEntries(entries);
  if (!list.length) return <Text style={[T.sub, { marginTop: S[2] }]}>No updates yet</Text>;
  return (
    <View style={{ marginTop: S[2] }}>
      {list.map((e, i) => {
        const comment = e.type === 'comment';
        const line = comment ? String(e.text || '') : ongoing ? ongoingEventText(e, today) || 'Updated' : r ? eventText(ctx, e, r) : '';
        return (
          <View key={e.id || i} style={s.entry}>
            <View style={[s.dot, comment && { backgroundColor: C.gold }]} />
            <View style={{ flex: 1 }}>
              {comment ? <Text style={[T.meta, { color: C.text2, fontWeight: '600' }]}>{who(ctx, e.actorUid)}</Text> : null}
              <Text style={comment ? T.body : T.sub}>{line}</Text>
              <Text style={[T.meta, { fontSize: 12, marginTop: 1 }]}>{whenLabel(e.at, today)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
export function Composer({ onSend }: { onSend: (t: string) => void }) {
  const [t, setT] = useState('');
  function send() { const v = t.trim().slice(0, 500); if (!v) return; onSend(v); setT(''); }
  return (
    <View style={s.addRow}>
      <TextInput
        style={[s.input, { flex: 1, minWidth: 0, maxHeight: 140, paddingTop: 13 }]} value={t} onChangeText={setT} placeholder="Add an update…" placeholderTextColor={C.text3}
        multiline maxLength={500} accessibilityLabel="Add an update"
      />
      <Pressable onPress={send} disabled={!t.trim()} accessibilityRole="button" style={[s.addBtn, !t.trim() && { opacity: 0.4 }]}>
        <Text style={{ color: C.ink, fontWeight: '600' }}>Send</Text>
      </Pressable>
    </View>
  );
}

// a tile on the pinned grid (meals, a pinned list, someone's day)
export function Tile({ title, meta, peek, onPress, hot }: { title: string; meta: string; peek?: string; onPress: () => void; hot?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={[title, meta, peek].filter(Boolean).join(', ')} style={({ pressed }) => [s.tile, pressed && { opacity: 0.7 }]}>
      <Text style={[T.body, { fontWeight: '600' }]} numberOfLines={1}>{title}</Text>
      <Text style={[T.meta, { marginTop: 2 }, hot && { color: C.gold }]} numberOfLines={2}>{meta}</Text>
      {peek ? <Text style={[T.sub, { marginTop: S[2], fontSize: 13 }]} numberOfLines={2}>{peek}</Text> : null}
    </Pressable>
  );
}

// a form's label, and When (Today, This week, a date, or none)
export function Label({ t, opt }: { t: string; opt?: boolean }) {
  return <Text style={[T.label, { marginTop: S[5], marginBottom: S[2] }]}>{t}{opt ? <Text style={{ textTransform: 'none', letterSpacing: 0, fontWeight: '400' }}>  optional</Text> : null}</Text>;
}
export function When({ timing, setTiming, date, setDate, noneLabel, today }: {
  timing: string; setTiming: (t: string) => void; date: string; setDate: (d: string) => void; noneLabel: string; today: string;
}) {
  const opts: [string, string][] = [['today', 'Today'], ['week', 'This week'], ['date', 'Choose date'], ['none', noneLabel]];
  return (
    <View>
      <Label t="When" />
      <View style={s.chips}>
        {opts.map(([v, l]) => (
          <Pressable key={v} onPress={() => setTiming(v)} accessibilityRole="radio" accessibilityState={{ selected: timing === v }} style={[s.chip, timing === v && s.chipOn]}>
            <Text style={[s.chipT, timing === v && { color: C.ink }]}>{l}</Text>
          </Pressable>
        ))}
      </View>
      {timing === 'date' ? (
        <View style={s.dayRow}>
          <Text style={T.body}>Date</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
            <Text style={T.sub}>{shortDay(date)}</Text>
            <DayPicker label="Date" value={date} onChange={(d) => setDate(d < today ? today : d)} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

export const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  chip: { minHeight: 40, paddingHorizontal: S[4], borderRadius: 20, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold },
  chipT: { color: C.text, fontSize: 15, fontWeight: '600' },
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, marginTop: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 60, paddingHorizontal: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  mark: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.2, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  pill: { color: C.text2, fontSize: 12, fontWeight: '600', maxWidth: 110, textAlign: 'right' },
  claim: { minHeight: 36, paddingHorizontal: S[3], borderRadius: R.sm, borderWidth: 1, borderColor: C.gold2, justifyContent: 'center' },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: S[3], marginTop: S[6], marginBottom: S[3] },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: C.line2 },
  card: { backgroundColor: C.surface, borderRadius: R.md, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  opt: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, marginTop: S[4] },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.4, borderColor: C.text3, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 50, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  star: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  addRow: { flexDirection: 'row', gap: S[2], marginTop: S[3], alignItems: 'flex-end' },
  addBtn: { minHeight: 48, paddingHorizontal: S[5], borderRadius: R.md, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  fold: { minHeight: 44, justifyContent: 'center' },
  link: { color: C.gold, fontSize: 14, fontWeight: '600' },
  entry: { flexDirection: 'row', gap: S[3], paddingVertical: S[2] },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.line2, marginTop: 7 },
  tile: { flexBasis: '47%', flexGrow: 1, minHeight: 92, backgroundColor: C.surface, borderRadius: R.md, padding: S[3], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
});
