// Sharing the day: with Abi (index.html openSnapshotSheet's partner mode, publishShare) and with
// Claude (openShareDaySheet, buildDailyHandoff). The web's third way, an image of the day, needs
// a canvas this app doesn't have, so it isn't here.
//
// What Abi sees is a projection core/share.ts builds from the private records, written to the
// shared namespace only when Publish is pressed: the sections, categories and rows chosen here,
// nothing else. Day Notes, Communications and anything not chosen stay private.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { useList } from '../data/live';
import { useCzData } from '../data/challengeData';
import { getPref, setPref } from '../data/prefs';
import { publishSnap, ShareState, unpublishSnap, watchSharing } from '../data/share';
import type { Action, Plan } from '../core/types';
import { addDays } from '../core/dates';
import { normalizeSession, Sess, weekStart } from '../core/me';
import { activeChallenge } from '../core/progress';
import { shortDayLabel } from '../core/challenges';
import type { Conv, MatterRec } from '../core/commsCentre';
import { dayNotesOf } from '../core/dayNotes';
import {
  buildHandoff, candMeta, catChips, categoryLabel, DayRec, HANDOFF_INSTRUCTIONS, handoffCommsLines, handoffFlowLines, handoffLifeLines,
  partnerName, publication, relativeWeekLabel, Sel, selFromPreset, selFromStored, shareAvailable, shareCandidates, shareCatsAvailable,
  shareMemberOf, sharePresetFor, shareSectionLabel, shareSnapId, shareStateLine, ShareWorld, shortWeekdayOf, SHARE_DEFAULT_PRESET,
  snapPresetById, SNAP_BUILTIN, snapUserPresets, toggleCat, weekDates, weekRhythmDefaults, withoutPublication,
} from '../core/share';
import { choose } from '../ui/choose';
import { Button, Check, Chip, SheetHead, Toast, ToastMsg } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';

type Mode = 'partner' | 'claude';

export default function ShareDay() {
  const p = useLocalSearchParams<{ date?: string; mode?: string; period?: string }>();
  const { today, presets, user, gate, backlog, unfinished, actions: storeActs } = useStore();
  const me = useMe();
  const date = p.date ? String(p.date) : today;
  const wk = weekStart(date, me.so);
  // the week, the day before (for the handoff's cleanup) and the day after (tomorrow's plan)
  const from = addDays(date, -1) < wk ? addDays(date, -1) : wk;
  const to = addDays(wk, 7);

  const [plans, setPlans] = useState<Record<string, Plan>>({});
  const [sess, setSess] = useState<Sess[]>([]);
  const [days, setDays] = useState<Record<string, DayRec>>({});
  const [sharing, setSharing] = useState<ShareState | null>(null);
  const ready = gate === 'ready' && !!user;
  useEffect(() => (ready ? fb.watchPlans(from, to, setPlans, () => setPlans({})) : undefined), [ready, from, to]);
  useEffect(() => (ready ? fb.watchRangeSessions(from, to, (l) => setSess(l.map((x) => normalizeSession(x) as unknown as Sess)), () => setSess([])) : undefined), [ready, from, to]);
  useEffect(() => (ready ? fb.watchDayStatus(from, to, (d) => setDays(d as Record<string, DayRec>), () => setDays({})) : undefined), [ready, from, to]);
  useEffect(() => (ready && user ? watchSharing(user.uid, setSharing) : undefined), [ready, user]);
  const convs = useList<Conv>('ledger_conversations') as Conv[];
  const matters = useList<MatterRec>('ledger_matters') as MatterRec[];

  const challenge = useMemo(() => activeChallenge(me.challenges, today), [me.challenges, today]);
  const { d: cz } = useCzData(challenge);
  // every Action loaded: the year's (Me), today's and every unfinished one, once each
  const actions = useMemo(() => {
    const seen: Record<string, true> = {};
    const out: Action[] = [];
    [...storeActs, ...unfinished, ...me.actions].forEach((c) => { if (!seen[c.id]) { seen[c.id] = true; out.push(c); } });
    return out;
  }, [storeActs, unfinished, me.actions]);
  const world: ShareWorld = useMemo(() => ({ today, presets, plans, days, sessions: sess, actions, challenge, cz }),
    [today, presets, plans, days, sess, actions, challenge, cz]);

  const member = sharing ? shareMemberOf(sharing.members) : null;
  const [mode, setMode] = useState<Mode>(p.mode === 'claude' ? 'claude' : 'partner');
  const shown: Mode = mode === 'partner' && sharing && sharing.loaded && !member ? 'claude' : mode;
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const say = (text: string) => setToast({ text, key: Date.now() });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap}>
        {shown === 'partner'
          ? <SheetHead title="Share snapshot" sub="A live view — it follows your day as it changes" onClose={() => router.back()} />
          : <SheetHead title="Share day" sub={shortDayLabel(date) + ' · structured for Claude'} onClose={() => router.back()} />}
        {member ? (
          <View style={s.seg} accessibilityRole="tablist">
            <Seg title={partnerName(member)} on={shown === 'partner'} onPress={() => setMode('partner')} />
            <Seg title="Claude" on={shown === 'claude'} onPress={() => setMode('claude')} />
          </View>
        ) : null}
        {shown === 'partner' && member && sharing
          ? <Partner key={member.id} world={world} sharing={sharing} date={date} wk={wk} thisWk={weekStart(today, me.so)} initialPeriod={p.period === 'week' ? 'week' : 'day'} say={say} />
          : shown === 'partner'
            ? <Text style={[T.sub, { marginTop: S[5] }]}>Loading…</Text>
            : <Claude world={world} date={date} goals={me.goals} lifeContext={me.lifeContext} backlogCount={backlog.length} convs={convs} matters={matters} />}
      </ScrollView>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </View>
  );
}

function Seg({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={onPress} style={[s.segBtn, on && s.segOn]}>
      <Text style={[s.segText, on && { color: C.ink }]} numberOfLines={1}>{title}</Text>
    </Pressable>
  );
}

// ---- with Abi: publish a live view ----
function Partner({ world, sharing, date, wk, thisWk, initialPeriod, say }: {
  world: ShareWorld; sharing: ShareState; date: string; wk: string; thisWk: string; initialPeriod: 'day' | 'week'; say: (t: string) => void;
}) {
  const member = shareMemberOf(sharing.members)!;
  const name = partnerName(member);
  const [period, setPeriod] = useState<'day' | 'week'>(initialPeriod);
  const key = period === 'week' ? wk : date;
  const id = shareSnapId(member, period, key);
  const pub = sharing.snaps.find((x) => x.id === id) || null;
  const stored = (sharing.meta && sharing.meta.publications && sharing.meta.publications[id]) || null;

  // what is live is what the sheet opens on; otherwise the partner's preset
  function enter(): { pid: string; sel: Sel; checkpoint: string; review: string } {
    const pid = stored && stored.presetId && snapPresetById(world.presets, stored.presetId) ? stored.presetId : sharePresetFor(world.presets, member).id;
    const sel = stored && stored.sel ? selFromStored(stored.sel) : selFromPreset(snapPresetById(world.presets, pid) || SHARE_DEFAULT_PRESET);
    const rhythm = weekRhythmDefaults(member, key);
    return { pid, sel, checkpoint: (stored && stored.checkpointDate) || rhythm.checkpointDate, review: (stored && stored.reviewDate) || rhythm.reviewDate };
  }
  const [st, setSt] = useState(enter);
  // a new period (or the stored choice arriving) starts the sheet again
  const enterKey = id + '|' + (stored ? stored.publishedAt : '');
  const [entered, setEntered] = useState(enterKey);
  if (entered !== enterKey) { setEntered(enterKey); setSt(enter()); }
  const [busy, setBusy] = useState(false);

  const sel = st.sel;
  const setSel = (next: Sel) => setSt({ ...st, sel: next });
  const avail = shareAvailable(world, period, key);
  const cands = shareCandidates(world, period, key, sel, pub);
  const shown = cands.reduce((n, sct) => n + sct.items.filter((it) => !it.off).length, 0);
  const presetList = SNAP_BUILTIN.concat(snapUserPresets(world.presets)).concat(st.pid === SHARE_DEFAULT_PRESET.id ? [SHARE_DEFAULT_PRESET] : []);
  const cats = catChips(sel, shareCatsAvailable(world, period, key));

  function pickPreset(pid: string) {
    const pr = snapPresetById(world.presets, pid);
    if (pr) setSt({ ...st, pid, sel: selFromPreset(pr) });
  }
  function toggleSection(k: string) {
    const sections = { ...sel.sections, [k]: !sel.sections[k] };
    setSel({ ...sel, sections, actionsMode: k === 'actions' && sections[k] ? 'all' : sel.actionsMode });
  }
  async function doPublish() {
    if (busy) return;
    setBusy(true);
    const out = publication(world, {
      member, periodType: period, periodKey: key, sel, presetId: st.pid,
      checkpointDate: period === 'week' ? st.checkpoint : null, reviewDate: period === 'week' ? st.review : null,
    }, pub, sharing.meta, new Date().toISOString());
    try {
      await publishSnap(out.id, out.doc, out.meta);
      say('Shared with ' + name);
    } catch {
      say('Couldn’t share — check your connection and try again.');
    }
    setBusy(false);
  }
  async function doStop() {
    const i = await choose('Stop sharing this ' + (period === 'week' ? 'week' : 'day') + ' with ' + name + '?\n\nIt disappears from their Ledger.', ['Stop sharing']);
    if (i !== 0) return;
    try {
      await unpublishSnap(id, withoutPublication(sharing.meta, id, new Date().toISOString()));
      say('No longer shared');
    } catch {
      say('Couldn’t stop sharing — try again.');
    }
  }

  return (
    <View>
      <View style={[s.seg, { marginTop: S[3] }]} accessibilityRole="radiogroup" accessibilityLabel="What to share">
        <Seg title={date === world.today ? 'Today' : shortDayLabel(date)} on={period === 'day'} onPress={() => setPeriod('day')} />
        <Seg title={relativeWeekLabel(wk, thisWk)} on={period === 'week'} onPress={() => setPeriod('week')} />
      </View>
      <Text style={[s.state, pub && { color: C.gold }, !member.active && { color: C.text3 }]} accessibilityLiveRegion="polite">{shareStateLine(member, pub, world.today)}</Text>

      <View style={s.chips} accessibilityLabel="Presets">
        {presetList.map((x) => <Chip key={x.id} title={x.name} on={x.id === st.pid} onPress={() => pickPreset(x.id)} />)}
      </View>

      <Text style={s.secTitle}>Include</Text>
      {!avail.length ? <Text style={T.sub}>{'Nothing on ' + (period === 'week' ? 'this week' : 'this day') + ' to share yet.'}</Text> : (
        <>
          <View style={s.chips}>
            {avail.map((k) => <Chip key={k} title={shareSectionLabel(k)} on={!!sel.sections[k]} onPress={() => toggleSection(k)} />)}
          </View>
          {sel.sections.actions && avail.includes('actions') && cats.length ? (
            <>
              <Text style={s.sub}>Actions from</Text>
              <View style={s.chips}>
                {cats.map((k) => <Chip key={k} title={categoryLabel(k)} on={!sel.cats || !!sel.cats[k]} onPress={() => setSel(toggleCat(sel, k, cats))} />)}
              </View>
            </>
          ) : null}
        </>
      )}

      {period === 'week' ? (
        <>
          <Text style={s.secTitle}>Weekly rhythm</Text>
          <Text style={s.sub}>Checkpoint</Text>
          <View style={s.chips}>
            {weekDates(key).map((d) => <Chip key={d} title={shortWeekdayOf(d)} on={d === st.checkpoint} onPress={() => setSt({ ...st, checkpoint: d })} />)}
          </View>
          <Text style={s.sub}>Review</Text>
          <View style={s.chips}>
            {weekDates(key).map((d) => <Chip key={d} title={shortWeekdayOf(d)} on={d === st.review} onPress={() => setSt({ ...st, review: d })} />)}
          </View>
        </>
      ) : null}

      <View style={s.preview}>
        <View style={s.previewHead}>
          <Text style={s.previewHeadText}>{'What ' + name + ' will see'}</Text>
          <Text style={s.previewHeadText}>{shown ? shown + ' item' + (shown === 1 ? '' : 's') : ''}</Text>
        </View>
        {cands.length ? cands.map((sct) => (
          <View key={sct.key} style={{ marginTop: S[3] }}>
            <Text style={s.pvLabel}>{sct.label}</Text>
            {sct.items.map((it) => (
              <Pressable
                key={it.id} accessibilityRole="switch" accessibilityState={{ checked: !it.off }} accessibilityLabel={it.title}
                onPress={() => setSel({ ...sel, off: { ...sel.off, [it.id]: !sel.off[it.id] } })}
                style={({ pressed }) => [s.pvRow, pressed && { opacity: 0.7 }]}
              >
                <View style={[s.box, !it.off && s.boxOn]}>{!it.off ? <Check size={11} /> : null}</View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.pvTitle, it.off && { color: C.text3 }, it.status === 'done' && !it.off && { color: C.text2 }]}>{it.title}</Text>
                  {candMeta(it) ? <Text style={s.pvMeta}>{candMeta(it)}</Text> : null}
                </View>
              </Pressable>
            ))}
          </View>
        )) : <Text style={[T.sub, { marginTop: S[3] }]}>Choose something to include.</Text>}
        <Text style={s.pvFoot}>Day Notes, Communications and anything not chosen here stay private.</Text>
      </View>

      <View style={s.bar}>
        {pub ? <Button title="Stop sharing" kind="quiet" onPress={doStop} style={{ flex: 1 }} /> : null}
        <Button title={busy ? 'Sharing…' : (pub ? 'Update for ' : 'Publish to ') + name} onPress={doPublish} disabled={!shown || busy} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
// ---- with Claude: the day as structured text ----
function Claude({ world, date, goals, lifeContext, backlogCount, convs, matters }: {
  world: ShareWorld; date: string; goals: { id: string; title?: string }[]; lifeContext: Parameters<typeof handoffLifeLines>[0];
  backlogCount: number; convs: Conv[]; matters: MatterRec[];
}) {
  const [withInstr, setWithInstr] = useState(() => getPref<boolean>('handoffInstructions') !== false);
  const goalTitles = useMemo(() => Object.fromEntries(goals.map((g) => [g.id, String(g.title || '')])), [goals]);
  const byConv = useMemo(() => {
    const m: Record<string, Action[]> = {};
    world.actions.forEach((c) => { if (c.conversationId) (m[String(c.conversationId)] = m[String(c.conversationId)] || []).push(c); });
    return m;
  }, [world.actions]);
  const text = buildHandoff({
    ...world,
    backlogCount, lifeContext: handoffLifeLines(lifeContext, date, world.today),
    commsLines: date === world.today ? handoffCommsLines(convs, matters, byConv, world.today) : [],
    sentNotes: getPref<string>('handoffNotes_' + date), sentFlow: getPref<string>('handoffFlow_' + date),
  }, date, goalTitles, withInstr ? HANDOFF_INSTRUCTIONS : null);

  function toggle() { const v = !withInstr; setWithInstr(v); setPref('handoffInstructions', v); }
  // what was sent, so a later export can say what moved on since (markHandoffSent)
  function markSent() {
    setPref('handoffNotes_' + date, dayNotesOf(world.plans[date] || null));
    setPref('handoffFlow_' + date, handoffFlowLines(world, date).join('\n'));
  }
  async function share() {
    try {
      const r = await Share.share({ title: 'Ledger — ' + shortDayLabel(date), message: text });
      if (r.action !== Share.dismissedAction) { markSent(); router.back(); }
    } catch { /* dismissed or unavailable */ }
  }

  return (
    <View>
      <ScrollView style={s.pre} nestedScrollEnabled>
        <Text style={s.preText} selectable>{text}</Text>
      </ScrollView>
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: withInstr }} onPress={toggle} style={({ pressed }) => [s.toggle, pressed && { opacity: 0.75 }]}>
        <View style={[s.box, withInstr && s.boxOn]}>{withInstr ? <Check size={11} /> : null}</View>
        <View style={{ flex: 1 }}>
          <Text style={s.pvTitle}>Include Claude instructions</Text>
          <Text style={s.pvMeta}>Appends how to treat the data. Turn off to use the export elsewhere.</Text>
        </View>
      </Pressable>
      <Button title="Share…" onPress={share} style={{ marginTop: S[5] }} />
      <Text style={[T.meta, { marginTop: S[2], textAlign: 'center' }]}>Choose Copy in the share sheet to paste it into Claude.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  seg: { flexDirection: 'row', backgroundColor: C.surface2, borderRadius: R.md, padding: 3, marginTop: S[4], gap: 3 },
  segBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: R.sm },
  segOn: { backgroundColor: C.gold },
  segText: { color: C.text2, fontSize: 14, fontWeight: '600' },
  state: { marginTop: S[3], color: C.text2, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[3] },
  secTitle: { ...T.label, marginTop: S[6] },
  sub: { color: C.text2, fontSize: 13, marginTop: S[4] },
  preview: { marginTop: S[6], backgroundColor: C.surface, borderRadius: R.lg, padding: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  previewHead: { flexDirection: 'row', justifyContent: 'space-between' },
  previewHeadText: { color: C.text2, fontSize: 13, fontWeight: '600' },
  pvLabel: { ...T.label, marginBottom: S[1] },
  pvRow: { flexDirection: 'row', alignItems: 'flex-start', gap: S[3], paddingVertical: 8 },
  pvTitle: { color: C.text, fontSize: 15 },
  pvMeta: { color: C.text3, fontSize: 12, marginTop: 2 },
  pvFoot: { color: C.text3, fontSize: 12, marginTop: S[4] },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: C.line2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: C.gold, borderColor: C.gold },
  bar: { flexDirection: 'row', gap: S[3], marginTop: S[6] },
  pre: { marginTop: S[5], maxHeight: 360, backgroundColor: C.surface2, borderRadius: R.md, padding: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  preText: { color: C.text, fontSize: 12, lineHeight: 17, fontFamily: 'Menlo' },
  toggle: { flexDirection: 'row', alignItems: 'flex-start', gap: S[3], marginTop: S[4], paddingVertical: 6 },
});
