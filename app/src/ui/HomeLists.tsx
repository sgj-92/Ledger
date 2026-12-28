// Home's checklist extras (index.html hrMoveItemsToDay, hrSetWatch, photoSection): an item moved
// to tomorrow or another day, "Move what's left to tomorrow", the bell that says "tell me when
// it's ticked" (or done), and a request's or a day's photos. Text from Home is shown as text.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import * as hl from '../data/homeLists';
import * as hs from '../data/homeShops';
import { pickPhotos } from '../data/photos';
import { askPhotoSource, PhotoViewer } from './Attachments';
import { C, R, S, T } from './theme';
import type { HomeItem, HomeReq } from '../core/home';
import { canWatch, dailyDoc, isOpen, listLines, nameOf } from '../core/home';
import { canMoveLeft, listFor, moveComment, moveLeftLabel, moveToast, reqDay, watchKey, watchToast } from '../core/homeLists';
import { addDays } from '../core/dates';
import type { ShopMemory } from '../core/homeShops';
import { cleanShop, shopCount } from '../core/homeShops';
import { cleanRecipe } from '../core/homeRecipes';
import { askText } from './choose';
import type { ActionPhoto } from '../core/media';
import { ACTION_PHOTO_STEPS, jpegDataUrl, PHOTO_MAX } from '../core/media';

type H = ReturnType<typeof useHome>;

// moved: into that day's list (or a new one like it), with a line in its updates saying so
export async function moveItemsTo(h: H, r: HomeReq, its: HomeItem[], date: string, say: (t: string) => void): Promise<void> {
  const open = its.filter((x) => !x.done);
  if (!open.length || !date) return;
  const c = h.ctx, now = new Date().toISOString();
  let dailyRec: Record<string, unknown> | null = null, target: HomeReq | null = null;
  if (r.kind === 'daily') {
    const tid = 'D' + r.dailyUid + date.replace(/-/g, '');
    if (!h.dailyLists.some((x) => x.id === tid)) dailyRec = dailyDoc(h.homeId, h.me, String(r.dailyUid), date, now);
  } else target = listFor(c, r, date, h.reqs);
  const ok = await hl.moveItems(r, open, date, h.me, target, dailyRec);
  if (!ok) { Alert.alert('Couldn’t move them', 'Check your connection and try again.'); return; }
  if (r.kind !== 'daily') hd.write(r.id, h.me, {}, 'comment', moveComment(open.map((x) => x.text), date, c.today), {});
  say(moveToast(open.length, r.kind === 'daily', date, c.today));
}

// while an open item is being edited: to tomorrow, or a day chosen
export function ItemMoveTools({ r, it, text, onMoved }: { r: HomeReq; it: HomeItem; text: string; onMoved: () => void }) {
  const { say } = useStore();
  const h = useHome(), today = h.ctx.today;
  const tmw = addDays(today, 1);
  const as = { ...it, text: text.replace(/\s+/g, ' ').trim().slice(0, 200) || it.text };
  return (
    <View style={s.tools}>
      {reqDay(r) !== tmw ? (
        <Pressable onPress={() => { onMoved(); moveItemsTo(h, r, [as], tmw, say); }} accessibilityRole="button" style={s.tool}>
          <Text style={s.toolT}>→ Move to tomorrow</Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={() => { onMoved(); router.push({ pathname: '/home-day', params: { rid: r.id, iid: it.id, text: as.text } }); }}
        accessibilityRole="button" style={s.tool}
      >
        <Text style={s.toolT}>Another day…</Text>
      </Pressable>
    </View>
  );
}

// a day's list not finished: what's left goes to tomorrow's, in one tap
export function MoveLeft({ r, open, editor }: { r: HomeReq | null; open: HomeItem[]; editor: boolean }) {
  const { say } = useStore();
  const h = useHome();
  const [busy, setBusy] = useState(false);
  if (!r || !canMoveLeft(r, open.length, editor, h.ctx.today)) return null;
  return (
    <Pressable
      disabled={busy} accessibilityRole="button" style={[s.moveLeft, busy && { opacity: 0.5 }]}
      onPress={async () => { setBusy(true); await moveItemsTo(h, r, open, addDays(h.ctx.today, 1), say); setBusy(false); }}
    >
      <Text style={s.toolT}>{'→ ' + moveLeftLabel(open.length)}</Text>
    </Pressable>
  );
}

// ---- shops on a standing list (index.html shopsOf, groupByShop) ----
// what the list remembers about where things are bought, live, while it's open
export function useShopMemory(rid: string, on: boolean): ShopMemory[] {
  const [m, setM] = useState<ShopMemory[]>([]);
  useEffect(() => { if (!on) { setM([]); return; } return hs.watchShopMemory(rid, setM); }, [rid, on]);
  return m;
}
// a shop's heading over its items: the name, what's left, and "+" to add straight under it
export function ShopHead({ rid, shop, count, top, memory, editor, hot, recipe }: {
  rid: string; shop: string | null; count: number; top: number; memory: ShopMemory[]; editor: boolean; hot?: boolean; recipe?: string | null;
}) {
  const h = useHome();
  async function add() {
    if (!shop) return;
    const v = await askText('Add to ' + shop, recipe ? 'What do you need from ' + shop + ' for ' + recipe + '?' : 'What do you need from ' + shop + '?');
    const lines = listLines(v).slice(0, 60);
    if (lines.length) hs.addListItems(rid, h.me, lines, top, memory, shop, recipe);
  }
  return (
    <View style={[s.shopHead, hot && s.shopHot]}>
      <Text style={s.shopT} numberOfLines={1}>{shop || 'Any shop'}</Text>
      <Text style={s.shopN}>{shopCount(count)}</Text>
      <View style={{ flex: 1 }} />
      {shop && editor ? (
        <Pressable onPress={add} hitSlop={6} accessibilityRole="button" accessibilityLabel={'Add to ' + shop} style={s.shopAdd}>
          <Text style={{ color: C.gold, fontSize: 20, lineHeight: 22, fontWeight: '500' }}>+</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
// while an open item on a standing list is being edited: its shop, chosen at once
export function ShopPick({ shops, current, onPick }: { shops: string[]; current: string | null; onPick: (shop: string | null) => void }) {
  const cur = current ? current.toLowerCase() : null;
  async function fresh() {
    const v = cleanShop(await askText('New shop', 'Where do you buy it?'));
    if (v) onPick(v);
  }
  const chip = (key: string, label: string, on: boolean, onPress: () => void) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label} style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipT, on && { color: C.ink }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={s.shopRow}>
      <Text style={s.shopLabel}>Shop</Text>
      <View style={s.chips}>
        {shops.map((x) => chip('s:' + x, x, cur === x.toLowerCase(), () => onPick(x)))}
        <Pressable onPress={fresh} accessibilityRole="button" style={s.chip}>
          <Text style={[s.chipT, { color: C.gold }]}>New shop…</Text>
        </Pressable>
        {chip('any', 'Any shop', !cur, () => onPick(null))}
      </View>
    </View>
  );
}
// ---- recipes on a standing list (2026-12-28, Shaun; core/homeRecipes.ts) ----
// the recipe a list is filtered by: per list, on this phone, until the app closes
const filters: Record<string, string | null> = {};
const filterSubs = new Set<() => void>();
export function setRecipeFilter(rid: string, name: string | null) { filters[rid] = name; filterSubs.forEach((f) => f()); }
export function useRecipeFilter(rid: string): [string | null, (v: string | null) => void] {
  const [v, setV] = useState<string | null>(filters[rid] || null);
  useEffect(() => {
    const f = () => setV(filters[rid] || null);
    filterSubs.add(f);
    f();
    return () => { filterSubs.delete(f); };
  }, [rid]);
  return [v, (x) => setRecipeFilter(rid, x)];
}
// the filter: All, then each recipe on what's left, with how many
export function RecipeFilter({ counts, active, onPick }: { counts: { name: string; n: number }[]; active: string | null; onPick: (v: string | null) => void }) {
  const cur = active ? active.toLowerCase() : null;
  const chip = (key: string, label: string, n: number | null, on: boolean, press: () => void) => (
    <Pressable key={key} onPress={press} accessibilityRole="radio" accessibilityState={{ selected: on }}
      accessibilityLabel={label + (n != null ? ', ' + n + ' left' : '')} style={[s.fchip, on && s.chipOn]}>
      <Text style={[s.chipT, on && { color: C.ink }]} numberOfLines={1}>{label}</Text>
      {n != null ? <Text style={[s.fN, on && { color: C.ink }]}>{n}</Text> : null}
    </Pressable>
  );
  const shown = cur && !counts.some((x) => x.name.toLowerCase() === cur) && active ? [...counts, { name: active, n: 0 }] : counts;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filter} keyboardShouldPersistTaps="handled">
      {chip('all', 'All', null, !cur, () => onPick(null))}
      {shown.map((x) => chip('r:' + x.name.toLowerCase(), x.name, x.n, cur === x.name.toLowerCase(), () => onPick(cur === x.name.toLowerCase() ? null : x.name)))}
    </ScrollView>
  );
}
// while an open item on a standing list is being edited: the recipes it's for, several at once
export function RecipePick({ names, current, onToggle }: { names: string[]; current: string[]; onToggle: (name: string) => void }) {
  const on = (x: string) => current.some((y) => y.toLowerCase() === x.toLowerCase());
  const all = [...current.filter((x) => !names.some((y) => y.toLowerCase() === x.toLowerCase())), ...names];
  async function fresh() {
    const v = cleanRecipe(await askText('New recipe', 'Which recipe is it for?'));
    if (v) onToggle(v);
  }
  return (
    <View style={s.shopRow}>
      <Text style={s.shopLabel}>Recipe</Text>
      <View style={s.chips}>
        {all.slice(0, Math.max(12, current.length)).map((x) => (
          <Pressable key={'r:' + x.toLowerCase()} onPress={() => onToggle(x)} accessibilityRole="checkbox" accessibilityState={{ checked: on(x) }}
            accessibilityLabel={x} style={[s.chip, on(x) && s.chipOn]}>
            <Text style={[s.chipT, on(x) && { color: C.ink }]} numberOfLines={1}>{(on(x) ? '✓ ' : '') + x}</Text>
          </Pressable>
        ))}
        <Pressable onPress={fresh} accessibilityRole="button" style={s.chip}>
          <Text style={[s.chipT, { color: C.gold }]}>New recipe…</Text>
        </Pressable>
      </View>
    </View>
  );
}

// what I've asked to hear about at Home (mine only)
export function useWatches(): Record<string, true> {
  const h = useHome();
  const [w, setW] = useState<Record<string, true>>({});
  const { me, homeId } = h;
  useEffect(() => (me && homeId ? hl.watchMyWatches(me, homeId, setW) : undefined), [me, homeId]);
  return w;
}
function useSetWatch() {
  const { say } = useStore();
  const h = useHome();
  return async (r: HomeReq, iid: string | null, on: boolean) => {
    const ok = await hl.setWatch(h.me, h.homeId, r.id, iid, on);
    say(ok ? watchToast(on, !!iid) : 'Couldn’t change that — check your connection and try again.');
  };
}
function Bell({ on, size = 18 }: { on: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={on ? C.gold : 'none'} stroke={on ? C.gold : C.text3} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M6 9.5a6 6 0 0 1 12 0c0 4.4 1.6 6 2.2 6.6H3.8C4.4 15.5 6 13.9 6 9.5z" />
      <Path d="M10 19.5a2.1 2.1 0 0 0 4 0" fill="none" />
    </Svg>
  );
}
// an item's bell: for whoever isn't doing it
export function ItemBell({ r, it, watches }: { r: HomeReq | null; it: HomeItem; watches: Record<string, true> }) {
  const h = useHome();
  const set = useSetWatch();
  if (!r || it.done || !canWatch(h.ctx, r)) return null;
  const on = !!watches[watchKey(r.id, it.id)];
  return (
    <Pressable
      hitSlop={6} onPress={() => set(r, it.id, !on)} accessibilityRole="button" accessibilityState={{ selected: on }}
      accessibilityLabel={(on ? 'Stop telling me when “' : 'Tell me when “') + it.text + '” is ticked'} style={s.bell}
    >
      <Bell on={on} />
    </Pressable>
  );
}
// the request's: "Tell me when it's done"
export function WatchDone({ r }: { r: HomeReq }) {
  const h = useHome(), c = h.ctx;
  const watches = useWatches();
  const set = useSetWatch();
  const asker = c.me === r.requesterUid || c.me === r.createdByUid;
  if (!canWatch(c, r) || !isOpen(r) || asker) return null;
  const on = !!watches[watchKey(r.id, null)];
  return (
    <Pressable onPress={() => set(r, null, !on)} accessibilityRole="button" accessibilityState={{ selected: on }} style={s.watch}>
      <Bell on={on} size={17} />
      <Text style={[s.toolT, !on && { color: C.text2 }]}>{on ? 'You’ll hear when it’s done' : 'Tell me when it’s done'}</Text>
    </Pressable>
  );
}

// photos on a request or a day's list: added by whoever edits its list; each removed by whoever
// added it, or an admin
export function HomePhotos({ rid, canAdd }: { rid: string; canAdd: boolean }) {
  const h = useHome(), c = h.ctx;
  const [list, setList] = useState<ActionPhoto[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<ActionPhoto | null>(null);
  useEffect(() => hl.watchReqPhotos(rid, setList), [rid]);
  const photos = list || [];
  const add = canAdd && photos.length < PHOTO_MAX;
  if (!photos.length && !add) return null;
  async function pick() {
    const src = await askPhotoSource('Add photo');
    if (!src) return;
    setAdding(true);
    try {
      const got = await pickPhotos(src, PHOTO_MAX - photos.length, ACTION_PHOTO_STEPS);
      for (const data of got) await hl.addReqPhoto(rid, h.me, data);
    } catch (e) { Alert.alert('That photo couldn’t be added', e instanceof Error && e.message ? e.message : undefined); }
    finally { setAdding(false); }
  }
  const canRemove = (p: ActionPhoto) => p.byUid === h.me || c.admin;
  return (
    <View style={{ marginTop: S[6] }}>
      <Text style={[T.label, { marginBottom: S[2] }]}>Photos</Text>
      <View style={s.grid}>
        {photos.map((p, i) => (
          <Pressable key={p.id} onPress={() => setOpen(p)} accessibilityRole="imagebutton"
            accessibilityLabel={'Photo ' + (i + 1) + ' of ' + photos.length + (p.byUid ? ', added by ' + (p.byUid === h.me ? 'you' : nameOf(c, p.byUid)) : '')}
            style={({ pressed }) => [s.thumb, pressed && { opacity: 0.8 }]}>
            <Image source={{ uri: jpegDataUrl(p.data) }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          </Pressable>
        ))}
        {adding ? <View style={[s.thumb, s.add]}><ActivityIndicator color={C.gold} /></View> : null}
        {!adding && add ? (
          <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel="Add photo" style={({ pressed }) => [s.thumb, s.add, pressed && { opacity: 0.7 }]}>
            <Text style={{ color: C.text2, fontSize: 22, lineHeight: 24 }}>＋</Text>
            <Text style={s.addText}>Add photo</Text>
          </Pressable>
        ) : null}
      </View>
      <PhotoViewer
        uri={open ? jpegDataUrl(open.data) : null} onClose={() => setOpen(null)}
        onDelete={open && canRemove(open) ? () => { const pid = open.id; setOpen(null); hl.deleteReqPhoto(rid, pid); } : undefined}
      />
    </View>
  );
}

const s = StyleSheet.create({
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[1], marginBottom: S[2] },
  tool: { minHeight: 36, paddingHorizontal: S[3], borderRadius: R.sm, backgroundColor: C.surface3, justifyContent: 'center' },
  toolT: { color: C.gold, fontSize: 14, fontWeight: '600' },
  moveLeft: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: S[2] },
  bell: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  watch: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 44, marginTop: S[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  thumb: { width: 76, height: 76, borderRadius: R.sm, overflow: 'hidden', backgroundColor: C.surface2 },
  add: { alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1, borderColor: C.line2, borderStyle: 'dashed' },
  addText: { color: C.text2, fontSize: 11, fontWeight: '500' },
  shopHead: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 40, marginTop: S[3], paddingBottom: S[1], paddingHorizontal: S[1], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line2, borderTopLeftRadius: R.sm, borderTopRightRadius: R.sm },
  shopHot: { backgroundColor: C.goldSoft, borderBottomColor: C.gold },
  filter: { flexDirection: 'row', gap: S[2], paddingVertical: S[1], marginBottom: S[1] },
  fchip: { minHeight: 36, maxWidth: 220, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: S[3], borderRadius: 18, backgroundColor: C.surface3 },
  fN: { color: C.text3, fontSize: 13, fontWeight: '600' },
  shopT: { color: C.text2, fontSize: 13, fontWeight: '700', letterSpacing: 0.3, flexShrink: 1 },
  shopN: { color: C.text3, fontSize: 12 },
  shopAdd: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  shopRow: { marginTop: S[1], marginBottom: S[2] },
  shopLabel: { color: C.text3, fontSize: 12, fontWeight: '600', marginBottom: S[1] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  chip: { minHeight: 36, maxWidth: 220, paddingHorizontal: S[3], borderRadius: 18, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold },
  chipT: { color: C.text, fontSize: 14, fontWeight: '600' },
});
