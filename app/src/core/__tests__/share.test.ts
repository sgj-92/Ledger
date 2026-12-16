import type { Action, Plan } from '../types';
import {
  buildHandoff, HANDOFF_INSTRUCTIONS, handoffCommsLines, publication, Sel, selFromPreset, selFromStored, selToStored, SHARE_DEFAULT_PRESET,
  shareAvailable, shareCandidates, shareLiveLine, ShareMember, shareProjection, sharePublicId, shareSnapId, shareStateLine, shareTitle,
  ShareWorld, toggleCat, withoutPublication, HandoffWorld,
} from '../share';
import type { Conv, MatterRec } from '../commsCentre';

const D = '2026-12-16';   // a Wednesday
const A = (id: string, extra: Partial<Action> = {}): Action => ({ id, title: 'T' + id, date: D, status: 'planned', createdAt: '2026-12-01T00:00:0' + id, ...extra });
const world = (actions: Action[], plans: Record<string, Plan> = {}): ShareWorld => ({
  today: D, presets: null, plans, days: {}, sessions: [], actions, challenge: null, cz: null,
});
const member: ShareMember = { id: 'o_p', ownerUid: 'o', partnerUid: 'p', displayName: 'Abi', ownerName: 'Shaun', active: true };
const ids = (w: ShareWorld, sel: Sel, period = 'day', key = D) => shareCandidates(w, period, key, sel, null)
  .map((s) => s.key + ':' + s.items.map((i) => i.id + (i.off ? '-off' : '')).join(','));

const ACTS = [
  A('1', { category: 'family', isKeyTask: true }),
  A('2', { category: 'work', status: 'completed' }),
  A('3', { category: 'personal', status: 'completed' }),
  A('4', { category: 'family', sourceType: 'partner_request' }),
  A('5', { category: 'personal' }),
  A('6', { category: 'roadblock' }),
];

describe('what Abi would see', () => {
  test('the default: key tasks once, family and personal only, a request of theirs never twice', () => {
    const sel = selFromPreset(SHARE_DEFAULT_PRESET);
    expect(ids(world(ACTS), sel)).toEqual(['keyTasks:a:1', 'cat:family:', 'cat:personal:a:3,a:5'].filter((x) => !x.endsWith(':')));
  });
  test('work never crosses unless its category is chosen; done-only drops what is open', () => {
    const sel: Sel = { sections: { actions: true }, actionsMode: 'done', off: {}, cats: null };
    expect(ids(world(ACTS), sel)).toEqual(['cat:work:a:2', 'cat:personal:a:3']);
    const fam = toggleCat(toggleCat(sel, 'work', ['work', 'family', 'personal']), 'personal', ['work', 'family', 'personal']);
    expect(ids(world(ACTS), { ...fam, actionsMode: 'all' })).toEqual(['cat:family:a:1']);
  });
  test('a row switched off stays offered but is not published', () => {
    const sel: Sel = { sections: { actions: true }, actionsMode: 'all', off: { 'a:5': true }, cats: { personal: true } };
    expect(ids(world(ACTS), sel)).toEqual(['cat:personal:a:3,a:5-off']);
    const proj = shareProjection(world(ACTS), 'day', D, sel, null);
    expect(proj.sections).toEqual([{ key: 'cat:personal', label: 'Personal' }]);
    expect(proj.items.map((i) => i.title)).toEqual(['T3']);
    expect(proj.items[0]).toEqual({ publicId: sharePublicId('a:3'), section: 'cat:personal', type: 'action', title: 'T3', meta: '', category: 'Personal',
      date: D, status: 'done', isKeyTask: false, sourceLabel: '', sourceId: 'a:3' });
  });
  test('nothing private: Day Notes and roadblocks are never candidates', () => {
    const plans = { [D]: { date: D, dayNotes: 'private thought', roadblocks: 'tired' } as Plan };
    const all = ['challenge', 'routines', 'intention', 'keyTasks', 'actions', 'training', 'nutritionPlan', 'foodPlan', 'foodDiary', 'steps', 'weight'];
    const sel: Sel = { sections: Object.fromEntries(all.map((k) => [k, true])), actionsMode: 'all', off: {}, cats: null };
    const text = JSON.stringify(shareProjection(world(ACTS, plans), 'day', D, sel, null));
    expect(text).not.toContain('private thought');
    expect(text).not.toContain('tired');
    expect(text).not.toContain('T6');
  });
  test('an Action shared here and moved since says where it went', () => {
    const sel: Sel = { sections: { actions: true }, actionsMode: 'all', off: {}, cats: null };
    const prev = { id: 'x', sections: [{ key: 'cat:family', label: 'Family' }],
      items: [{ publicId: 'p', section: 'cat:family', type: 'action', title: 'old', meta: '', category: 'Family', date: D, status: 'planned', isKeyTask: false, sourceLabel: '', sourceId: 'a:9' }] };
    const c = shareCandidates(world([A('9', { category: 'family', date: '2026-12-18' })]), 'day', D, sel, prev);
    expect(c[0].items[0]).toMatchObject({ id: 'a:9', title: 'T9', meta: 'Moved to Fri 18 Dec', status: 'moved' });
  });
  test('a week tags each row with its day; sections in the web order', () => {
    const w = world([A('1', { category: 'family', date: '2026-12-15' }), A('2', { category: 'family', isKeyTask: true, date: '2026-12-17' })]);
    expect(shareAvailable(w, 'week', '2026-12-14')).toEqual(['keyTasks', 'actions']);
    const c = shareCandidates(w, 'week', '2026-12-14', { sections: { keyTasks: true, actions: true }, actionsMode: 'all', off: {}, cats: null }, null);
    expect(c.map((s) => s.items.map((i) => i.meta).join())).toEqual(['Thu', 'Tue']);
  });
});

describe('publishing', () => {
  test('the document and the private record, as the web writes them', () => {
    const sel = selFromPreset(SHARE_DEFAULT_PRESET);
    const out = publication(world(ACTS), { member, periodType: 'day', periodKey: D, sel, presetId: 'partner-default', checkpointDate: null, reviewDate: null },
      null, { other: 1 }, '2026-12-16T10:00:00.000Z');
    expect(out.id).toBe('o_p_day_' + D);
    expect(shareSnapId(member, 'day', D)).toBe(out.id);
    expect(Object.keys(out.doc).sort()).toEqual(['checkpointDate', 'items', 'ownerName', 'ownerUid', 'partnerUid', 'periodEnd', 'periodKey', 'periodStart',
      'periodType', 'publishedAt', 'reviewDate', 'sections', 'title', 'updatedAt']);
    expect(out.doc.title).toBe(shareTitle('day', D));
    expect(out.meta.other).toBe(1);
    expect(out.meta.publications![out.id]).toEqual({ partnerUid: 'p', periodType: 'day', periodKey: D, periodEnd: D, presetId: 'partner-default',
      sel: selToStored(sel), checkpointDate: null, reviewDate: null, publishedAt: '2026-12-16T10:00:00.000Z' });
    // an update keeps when it was first published
    const again = publication(world(ACTS), { member, periodType: 'day', periodKey: D, sel, presetId: null, checkpointDate: null, reviewDate: null },
      { id: out.id, publishedAt: '2026-12-15T09:00:00.000Z' }, out.meta, '2026-12-16T11:00:00.000Z');
    expect(again.doc.publishedAt).toBe('2026-12-15T09:00:00.000Z');
    expect(withoutPublication(again.meta, out.id, 'x').publications).toEqual({});
  });
  test('a week: its end and title', () => {
    const out = publication(world([]), { member, periodType: 'week', periodKey: '2026-12-14', sel: selFromPreset(SHARE_DEFAULT_PRESET), presetId: null,
      checkpointDate: '2026-12-16', reviewDate: '2026-12-20' }, null, null, 'now');
    expect(out.doc).toMatchObject({ periodEnd: '2026-12-20', title: 'Week of 14 December', checkpointDate: '2026-12-16', reviewDate: '2026-12-20' });
  });
  test('the choice round-trips', () => {
    const sel: Sel = { sections: { actions: true, training: true }, actionsMode: 'done', off: { 'a:1': true }, cats: { family: true, work: false } };
    expect(selToStored(selFromStored(selToStored(sel)))).toEqual({ sections: ['actions', 'training'], actionsMode: 'done', off: ['a:1'], cats: ['family'] });
  });
  test('the lines that say so', () => {
    expect(shareStateLine(member, null, D)).toBe('Not shared yet. Abi sees it once you publish.');
    expect(shareStateLine({ ...member, active: false }, { id: 'x' }, D)).toBe('Published · sharing with Abi is paused');
    const snaps = [{ id: 'o_p_week_2026-12-14', updatedAt: '2026-12-16T09:05:00' }];
    expect(shareLiveLine(member, snaps, D, '2026-12-14', D)).toMatchObject({ text: expect.stringMatching(/^This week shared with Abi · updated 0?9:05/), period: 'week' });
    expect(shareLiveLine(member, [], D, '2026-12-14', D)).toBeNull();
  });
});

describe('Share with Claude', () => {
  const hw = (w: ShareWorld, extra: Partial<HandoffWorld> = {}): HandoffWorld => ({ ...w, backlogCount: 0, lifeContext: [], commsLines: [], sentNotes: null, sentFlow: null, ...extra });
  test('the day as text, with Day Notes (Claude is the owner\'s own tool) and the instructions last', () => {
    const plans = { [D]: { date: D, dayNotes: 'call Mark' } as Plan };
    const t = buildHandoff(hw(world(ACTS, plans), { backlogCount: 2 }), D, {}, HANDOFF_INSTRUCTIONS);
    expect(t.split('\n').slice(0, 2)).toEqual(['LEDGER DAILY HANDOFF', 'Date: 16 December 2026']);
    expect(t).toContain('KEY TASKS\n1. T1 [Family]');
    expect(t).toContain('DAY NOTES\ncall Mark');
    expect(t).toContain('ROADBLOCKS\n- T6');
    expect(t).toContain('- 2 unfinished actions sit in backlog');
    expect(t.endsWith('--- FOR CLAUDE ---\n' + HANDOFF_INSTRUCTIONS)).toBe(true);
    expect(buildHandoff(hw(world(ACTS, plans), { sentNotes: 'older' }), D, {}, null)).toContain('DAY NOTES UPDATED');
  });
  test('communications: needs me, waiting and due, today only', () => {
    const convs: Conv[] = [
      { id: 'c1', title: 'Yusuf', attentionState: 'needs_me', summary: 'Wants a call\nmore', matterId: 'm1' },
      { id: 'c2', title: 'Bank', attentionState: 'waiting_on_third_party', waitingOn: 'the lender', lastActivityAt: '2026-12-10T10:00:00' },
      { id: 'c3', title: 'Old', attentionState: 'closed' },
      { id: 'c4', title: 'Builder', attentionState: 'follow_up_later', nextFollowUpAt: '2026-12-15' },
    ] as Conv[];
    const matters = [{ id: 'm1', title: 'House sale', status: 'open' }] as MatterRec[];
    const L = handoffCommsLines(convs, matters, { c1: [A('n', { title: 'Reply to Yusuf', conversationId: 'c1' })] }, D);
    expect(L).toEqual(['COMMUNICATIONS ATTENTION', 'Needs me:', '- Yusuf — House sale — Reply to Yusuf', 'Waiting:', '- Bank — the lender (since 10 December 2026)',
      'Follow-up due:', '- Builder — 15 December 2026', '']);
    const t = buildHandoff(hw(world([]), { commsLines: L }), D, {}, null);
    expect(t).toContain('COMMUNICATIONS ATTENTION');
    expect(buildHandoff(hw({ ...world([]), today: '2026-12-17' }, { commsLines: L }), D, {}, null)).not.toContain('COMMUNICATIONS');
  });
});
