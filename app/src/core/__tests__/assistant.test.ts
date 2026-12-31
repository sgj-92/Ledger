import {
  Change, acPlanMeals, acSame, acUnchanged, appendLines, applyLabel, applyToast, appliedStatus, backLabel, changeView, headLabel, replyError,
  reviewDraftMessage, splitProposal, undoToast, warnLine,
} from '../assistant';
import { Docs, Env, HomeEnv, ListOp, applyChange, recordProposal, undoAll } from '../assistantApply';
import type { HomeReq, MealsDoc, Template } from '../home';

const today = '2026-12-16';   // a Wednesday
const look = { today, name: (k: string, id: string) => ({ goal: { g1: 'Fitter' }, sj: { s1: 'Henderson' } } as Record<string, Record<string, string>>)[k]?.[id] || null };
const ch = (n: number, kind: string, x: Partial<Change> = {}): Change => ({ n, kind, id: 'x' + n, ...x });

describe('the checks every apply makes', () => {
  test('empty values are the same; content, not identity', () => {
    expect(acSame(null, '')).toBe(true);
    expect(acSame([], undefined)).toBe(true);
    expect(acSame({}, null)).toBe(true);
    expect(acSame([{ a: 1 }], [{ a: 1 }])).toBe(true);
    expect(acSame('a', 'b')).toBe(false);
  });
  test('unchanged only when every field Claude saw is as it was', () => {
    expect(acUnchanged({ title: 'A', time: null }, { title: 'A', time: '' })).toBe(true);
    expect(acUnchanged({ title: 'B' }, { title: 'A' })).toBe(false);
    expect(acUnchanged({ title: 'B' }, null)).toBe(true);
  });
  test('a Food Plan from words keeps the meals that stay, ticks and all', () => {
    const have = [{ id: 'm1', text: 'Oats', completed: true, completedAt: 'x', nutritionEntryId: null }];
    let k = 0;
    const next = acPlanMeals(have, ['Oats', 'Salad'], () => 'n' + ++k);
    expect(next[0]).toBe(have[0]);
    expect(next[1]).toMatchObject({ id: 'n1', text: 'Salad', completed: false });
  });
  test('a diary line goes under the last', () => {
    expect(appendLines('', ['a', 'b'])).toBe('a\nb');
    expect(appendLines('x\n\n', ['y'])).toBe('x\ny');
  });
});

describe('an answer, split', () => {
  const p = { id: 'p', summary: 'Log a run, remove one', changes: [ch(1, 'session_create', { auto: true }), ch(2, 'session_create', { auto: true }), ch(3, 'action_delete', { auto: false })] };
  test('made at once vs waiting for an OK, with the web’s wording', () => {
    const sp = splitProposal(p);
    expect(sp.autos.map((c) => c.n)).toEqual([1, 2]);
    expect(sp.rest.map((c) => c.n)).toEqual([3]);
    expect(sp.autoSummary).toBe('2 changes made');
    expect(sp.restSummary).toBe('This one waits for you');
  });
  test('all of one kind keeps Claude’s summary', () => {
    const sp = splitProposal({ ...p, changes: [ch(1, 'day_note', { auto: true })] });
    expect(sp.autoSummary).toBe('Log a run, remove one');
  });
  test('card and toast words', () => {
    expect(headLabel('applied', true)).toBe('Done');
    expect(headLabel('applied', false)).toBe('Applied');
    expect(headLabel('open', false)).toBe('Needs your OK');
    expect(headLabel('held', false)).toBe('Not applied');
    expect(applyLabel(2, 2)).toBe('Apply');
    expect(applyLabel(1, 3)).toBe('Apply 1 of 3');
    expect(applyToast(1, 0, true)).toBe('1 change made');
    expect(applyToast(2, 1, false)).toBe('2 changes applied · 1 held back');
    expect(applyToast(0, 2, false)).toBe('Nothing applied · 2 held back');
    expect(undoToast(0)).toBe('Undone');
    expect(undoToast(1)).toMatch(/^Undone · 1 left as they are/);
    expect(appliedStatus(3, 3)).toBe('applied');
    expect(appliedStatus(1, 3)).toBe('partial');
  });
  test('removals are called out', () => {
    expect(warnLine([ch(1, 'action_delete', { before: { title: 'A' } }), ch(2, 'record_delete')], look)).toBe('Removes or ends 2 things.');
    expect(warnLine([ch(1, 'day_note')], look)).toBe('');
  });
  test('errors: the server’s words, or the web’s fallback', () => {
    expect(replyError(true, null)).toBeNull();
    expect(replyError(false, { error: 'Claude is busy. Try again in a minute.' })).toBe('Claude is busy. Try again in a minute.');
    expect(replyError(false, null)).toBe('Claude couldn’t be reached. Try again.');
  });
  test('the review draft message and the way back', () => {
    expect(reviewDraftMessage('business', '2026-12-14')).toBe('Draft my friday review (business) for the week starting 2026-12-14. Read the week and my business goals, then propose the review draft, a result for any outcome still open, next week’s business outcomes, and what to do with stale Actions.');
    expect(backLabel('personal')).toBe('Back to the sunday review');
  });
});

describe('a change in words', () => {
  test('Actions', () => {
    expect(changeView(ch(1, 'action_create', { after: { title: 'Call Sam', date: today, time: '09:00', durationMin: 30, category: 'work', isKeyTask: true } }), look))
      .toEqual({ verb: 'Add', title: 'Call Sam', lines: ['Today · 09:00 · 30 min · Work · Key task'], danger: false });
    expect(changeView(ch(2, 'action_update', { before: { title: 'A', date: today }, patch: { date: '2026-12-17' } }), look))
      .toMatchObject({ verb: 'Move', lines: ['Today → Tomorrow'] });
    expect(changeView(ch(3, 'action_update', { before: { title: 'A' }, patch: { status: 'completed' } }), look).verb).toBe('Tick off');
    expect(changeView(ch(4, 'action_update', { before: { title: 'A' }, patch: { clientId: 's1', priorityId: 'g1' } }), look).lines).toEqual(['Client: Henderson', 'Goal: Fitter']);
    expect(changeView(ch(5, 'action_delete', { before: { title: 'Old', date: today, status: 'completed' } }), look))
      .toEqual({ verb: 'Remove', title: 'Old', lines: ['Today · done'], danger: true });
  });
  test('records and logs', () => {
    expect(changeView(ch(1, 'record_update', { area: 'plan', id: today, before: { restDay: false }, patch: { restDay: true } }), look))
      .toEqual({ verb: 'Change', title: 'Plan · Today', lines: ['Rest day: off → on'], danger: false });
    expect(changeView(ch(2, 'record_create', { area: 'people', after: { name: 'Priya', notes: 'Met at the offsite' } }), look))
      .toEqual({ verb: 'Add', title: 'Person · Priya', lines: ['Notes: Met at the offsite'], danger: false });
    expect(changeView(ch(3, 'session_create', { after: { type: 'weight', weightKg: 88.4, date: today } }), look))
      .toMatchObject({ verb: 'Log', title: 'Weight', lines: ['88.4 kg · Today'] });
    expect(changeView(ch(4, 'steps_set', { date: today, steps: 12000, before: { steps: 9000 } }), look))
      .toMatchObject({ verb: 'Change', title: 'Steps', lines: ['9,000 → 12,000 · Today'] });
    expect(changeView(ch(5, 'food_add', { date: today, lines: ['Chicken salad'], rating: 'good' }), look).lines).toEqual(['Chicken salad', 'The day: On track']);
    expect(changeView(ch(6, 'intention', { id: today, text: 'Calm', before: { intention: '' } }), look)).toMatchObject({ verb: 'Intention', lines: ['Calm'] });
    expect(changeView(ch(7, 'goal_update', { title: 'Fitter', before: { status: 'active' }, patch: { status: 'dropped' } }), look)).toMatchObject({ verb: 'Drop goal', danger: true });
    expect(changeView(ch(8, 'conv_state', { name: 'Priya', state: 'waiting_on_person', before: { attentionState: 'needs_me' }, waitingOn: 'Priya' }), look).lines)
      .toEqual(['Needs me → Waiting on them · Priya']);
  });
  test('Home', () => {
    expect(changeView(ch(1, 'home_request', { text: 'Bins out', assigneeUid: 'abi', name: 'Abi', date: '2026-12-17', items: ['Recycling'] }), { ...look, me: 'shaun' }).lines)
      .toEqual(['For Abi · Tomorrow', '• Recycling']);
    expect(changeView(ch(2, 'home_request_remove', { before: { text: 'Bins' } }), look)).toMatchObject({ verb: 'Remove', danger: true });
  });
});

// an in-memory Firestore for the engine
function mem(seed: Record<string, Record<string, Record<string, unknown>>> = {}) {
  const st: Record<string, Record<string, Record<string, unknown>>> = JSON.parse(JSON.stringify(seed));
  const c = (k: string) => (st[k] = st[k] || {});
  const docs: Docs = {
    async get(k, id) { return c(k)[id] ? JSON.parse(JSON.stringify(c(k)[id])) : null; },
    async set(k, id, d) { c(k)[id] = JSON.parse(JSON.stringify(d)); },
    async update(k, id, p) { if (!c(k)[id]) throw new Error('no doc'); c(k)[id] = { ...c(k)[id], ...JSON.parse(JSON.stringify(p)) }; },
    async del(k, id) { delete c(k)[id]; },
    async where(k, f, v) { return Object.entries(c(k)).filter(([, r]) => r[f] === v).map(([id, r]) => ({ ...r, id })); },
  };
  const calls: string[] = [];
  const env: Env = {
    docs, today, now: () => '2026-12-16T10:00:00.000Z', home: null,
    saveAction: async (id, patch, events) => { calls.push('save:' + id + ':' + events.map((e) => e.type).join(',')); await docs.update('ledger_commitments', id, patch); },
    completed: async (id) => { calls.push('completed:' + id); },
  };
  return { st, env, calls };
}

describe('Apply and Undo', () => {
  test('an Action ticked off: timeline, pins and focus, the matter told; Undo puts it all back', async () => {
    const m = mem({ ledger_commitments: { a1: { title: 'Send it', date: today, status: 'planned', matterId: 'm1' } }, ledger_matters: { m1: { title: 'Sale', log: [] } } });
    const r = await applyChange(ch(1, 'action_update', { id: 'a1', before: { status: 'planned' }, patch: { status: 'completed' } }), m.env);
    expect(r.ok).toBe(true);
    expect(m.st.ledger_commitments.a1.status).toBe('completed');
    expect(m.calls).toEqual(['save:a1:completed', 'completed:a1']);
    expect(m.st.ledger_matters.m1.log).toEqual([{ at: '2026-12-16T10:00:00.000Z', kind: 'done', text: 'Send it' }]);
    const kept = await undoAll(r.ok ? [r.undo] : [], m.env);
    expect(kept).toBe(0);
    expect(m.st.ledger_commitments.a1.status).toBe('planned');
    expect(m.st.ledger_matters.m1.log).toEqual([]);
  });
  test('held back when the record changed since Claude looked, or is gone', async () => {
    const m = mem({ ledger_commitments: { a1: { title: 'Renamed', date: today } } });
    expect(await applyChange(ch(1, 'action_update', { id: 'a1', before: { title: 'Old' }, patch: { title: 'New' } }), m.env)).toEqual({ ok: false, why: 'it changed since Claude looked' });
    expect(await applyChange(ch(2, 'action_delete', { id: 'zz', before: { title: 'X' } }), m.env)).toEqual({ ok: false, why: 'it’s no longer there' });
    expect(await applyChange(ch(3, 'action_create', { id: 'a1', after: { title: 'Dup' } }), m.env)).toEqual({ ok: false, why: 'it’s already there' });
  });
  test('a removal comes back under its own id; Undo never over a later edit', async () => {
    const m = mem({ ledger_commitments: { a1: { title: 'Old', date: today, status: 'planned', time: null } } });
    const r = await applyChange(ch(1, 'action_delete', { id: 'a1', before: { title: 'Old', date: today, status: 'planned' } }), m.env);
    expect(m.st.ledger_commitments.a1).toBeUndefined();
    await undoAll(r.ok ? [r.undo] : [], m.env);
    expect(m.st.ledger_commitments.a1.title).toBe('Old');
    const r2 = await applyChange(ch(2, 'action_update', { id: 'a1', before: { title: 'Old' }, patch: { title: 'New' } }), m.env);
    m.st.ledger_commitments.a1.title = 'Edited by hand';
    expect(await undoAll(r2.ok ? [r2.undo] : [], m.env)).toBe(1);
    expect(m.st.ledger_commitments.a1.title).toBe('Edited by hand');
  });
  test('a run logged completes the planned training; Undo puts the plan back', async () => {
    const m = mem({ ledger_plans: { [today]: { restDay: false, trainingTypes: ['cardio'], meals: [] } } });
    const r = await applyChange(ch(1, 'session_create', { id: 's1', after: { type: 'cardio', date: today, durationMin: 28 } }), m.env);
    expect(m.st.ledger_sessions.s1).toMatchObject({ type: 'cardio', durationMin: 28 });
    expect(m.st.ledger_plans[today].trainingDetails).toMatchObject({ cardio: { completed: true, sessionId: 's1' } });
    await undoAll(r.ok ? [r.undo] : [], m.env);
    expect(m.st.ledger_sessions.s1).toBeUndefined();
    expect(m.st.ledger_plans[today].trainingDetails).toEqual({});
  });
  test('steps: new, or changed only if still as Claude saw them', async () => {
    const m = mem({ ledger_sessions: { st1: { type: 'steps', date: today, steps: 9000 } } });
    expect(await applyChange(ch(1, 'steps_set', { id: 'new', date: today, steps: 100 }), m.env)).toEqual({ ok: false, why: 'steps were logged for that day meanwhile' });
    const r = await applyChange(ch(2, 'steps_set', { id: 'st1', date: today, steps: 12000, before: { steps: 9000 } }), m.env);
    expect(m.st.ledger_sessions.st1.steps).toBe(12000);
    await undoAll(r.ok ? [r.undo] : [], m.env);
    expect(m.st.ledger_sessions.st1.steps).toBe(9000);
  });
  test('food goes under the day’s diary; a day note and an intention land on the plan', async () => {
    const m = mem({ ledger_sessions: { n1: { type: 'nutrition', date: today, foodDiary: 'Oats' } } });
    await applyChange(ch(1, 'food_add', { id: 'n1', date: today, lines: ['Chicken salad'] }), m.env);
    expect(m.st.ledger_sessions.n1.foodDiary).toBe('Oats\nChicken salad');
    const r = await applyChange(ch(2, 'day_note', { id: today, text: 'Slept badly' }), m.env);
    expect(m.st.ledger_plans[today]).toMatchObject({ restDay: false, dayNotes: 'Slept badly' });
    await applyChange(ch(3, 'intention', { id: today, text: 'Calm', before: { intention: '' } }), m.env);
    expect(m.st.ledger_plans[today].morningPrime).toMatchObject({ intention: 'Calm' });
    await undoAll(r.ok ? [r.undo] : [], m.env);
    expect(m.st.ledger_plans[today].dayNotes).toBe('');
  });
  test('a record in an area, and the plan’s Food Plan from words', async () => {
    const m = mem({ ledger_people: { p1: { name: 'Priya', notes: '' } }, ledger_plans: { [today]: { meals: [{ id: 'm1', text: 'Oats', completed: true }] } } });
    const r1 = await applyChange(ch(1, 'record_update', { area: 'people', id: 'p1', before: { notes: '' }, patch: { notes: 'Offsite' } }), m.env);
    expect(m.st.ledger_people.p1.notes).toBe('Offsite');
    const r2 = await applyChange(ch(2, 'record_update', { area: 'plan', id: today, before: {}, patch: { meals: ['Oats', 'Salad'] } }), m.env);
    expect((m.st.ledger_plans[today].meals as { text: string; completed: boolean }[]).map((x) => [x.text, x.completed])).toEqual([['Oats', true], ['Salad', false]]);
    expect(await undoAll([r1, r2].flatMap((r) => (r.ok ? [r.undo] : [])), m.env)).toBe(0);
    expect(m.st.ledger_people.p1.notes).toBe('');
    expect(await applyChange(ch(3, 'record_update', { area: 'nowhere', id: 'x' }), m.env)).toEqual({ ok: false, why: 'Ledger doesn’t know this kind of record' });
  });
  test('a review draft never over an approved review', async () => {
    const m = mem({ ledger_weeks: { '2026-12-14': { reviews: { personal: { at: 'x' } } } } });
    expect(await applyChange(ch(1, 'review_draft', { id: '2026-12-14', area: 'personal', draft: { summary: 'Good' } }), m.env)).toEqual({ ok: false, why: 'that review is already approved' });
    const r = await applyChange(ch(2, 'review_draft', { id: '2026-12-14', area: 'business', draft: { summary: 'Good' } }), m.env);
    expect(m.st.ledger_weeks['2026-12-14'].reviewDrafts).toEqual({ business: { summary: 'Good', draftedAt: '2026-12-16T10:00:00.000Z', by: 'claude' } });
    await undoAll(r.ok ? [r.undo] : [], m.env);
    expect(m.st.ledger_weeks['2026-12-14'].reviewDrafts).toEqual({});
  });
  // a Home that notes what it was asked to write
  function homeFake(over: Partial<HomeEnv> = {}) {
    const log: string[] = [], meals: Record<string, MealsDoc | null> = {}, writes: { ws: string; exists: boolean; patch: Record<string, unknown> }[] = [];
    const ops: { rid: string; ops: ListOp[] }[] = [], reps: Record<string, Record<string, unknown>> = {};
    const tmpl: Record<string, Template> = { t1: { id: 't1', title: 'Bins', status: 'active', createdByUid: 'abi' } };
    const home: HomeEnv = {
      me: 'shaun', homeId: 'h1', memberActive: (u) => u === 'abi', find: (id) => (id === 'gone' ? null : ({ id } as HomeReq)), isListEditor: () => true, topOrder: () => 2,
      newId: () => 'r9', newItemId: () => 'i' + log.length, createRequest: async (id, rec) => { log.push(id + ':' + String(rec.assigneeUid) + ':' + String(rec.requestedTiming)); },
      addItems: async () => {}, deleteItems: async (rid, ids) => { log.push('del ' + rid + ' ' + ids.join(',')); }, finish: async () => {}, remove: async (r) => { log.push('removed:' + r.id); },
      admin: true, dailyOn: (u) => u === 'magda', mealsDoc: (ws) => meals[ws] || null, mealsPeople: () => [{ id: 'p1', name: 'Abi' }],
      template: (id) => tmpl[id] || null, newRepeatId: () => 'rp1',
      dailyItems: async (rid, listRec, items) => { log.push('daily ' + rid + (listRec ? ' new:' + String(listRec.kind) : '') + ' ' + items.map((x) => String(x.doc.text) + '@' + String(x.doc.order)).join(',')); },
      setRepeat: async (uid, id, rec) => { reps[uid + '/' + id] = rec; },
      delRepeat: async (uid, id) => { delete reps[uid + '/' + id]; log.push('repdel ' + uid + '/' + id); },
      mealsWrite: async (ws, exists, people, patch) => { writes.push({ ws, exists, patch }); meals[ws] = { ...(meals[ws] || { people }) }; },
      listBatch: async (rid, o) => { ops.push({ rid, ops: o }); },
      templateStatus: async (id, st) => { tmpl[id] = { ...tmpl[id], status: st }; },
      ...over,
    };
    return { home, log, meals, writes, ops, reps, tmpl };
  }
  test('Home: unavailable, a request asked, and Undo', async () => {
    const m = mem();
    expect(await applyChange(ch(1, 'home_request', { assigneeUid: 'abi', text: 'Bins' }), m.env)).toEqual({ ok: false, why: 'Home isn’t available right now' });
    const f = homeFake();
    m.env.home = f.home;
    const r = await applyChange(ch(2, 'home_request', { assigneeUid: 'abi', text: 'Bins' }), m.env);
    expect(f.log).toEqual(['r9:abi:none']);
    expect(await applyChange(ch(3, 'home_request', { assigneeUid: 'gone', text: 'X' }), m.env)).toEqual({ ok: false, why: 'they’re no longer at Home' });
    expect(await applyChange(ch(4, 'home_something_new', {}), m.env)).toEqual({ ok: false, why: 'Ledger doesn’t know this kind of change' });
    await undoAll(r.ok ? [r.undo] : [], m.env);
    expect(f.log).toContain('removed:r9');
  });
  test('Home: the week’s meals, cooks and people, and Undo', async () => {
    const m = mem(), f = homeFake();
    m.env.home = f.home;
    const r = await applyChange(ch(1, 'home_meals', { week: '2026-12-14', people: [{ id: 'p1', name: 'Abi' }, { id: 'p2', name: 'Sam' }], sets: [
      { day: 'mon', pid: 'p1', slot: 'd', text: 'Pasta', before: 'Soup' }, { day: 'mon', pid: 'p2', slot: 'd', text: 'Pasta' }, { day: 'tue', pid: '', slot: 'note', text: 'Out late' }] }), m.env);
    expect(r.ok).toBe(true);
    expect(f.writes[0]).toEqual({ ws: '2026-12-14', exists: false, patch: {
      days: { mon: { meals: { p1: { d: 'Pasta' }, p2: { d: 'Pasta' } } }, tue: { note: 'Out late' } }, people: [{ id: 'p1', name: 'Abi' }, { id: 'p2', name: 'Sam' }] } });
    const k = await applyChange(ch(2, 'home_meal_cooks', { week: '2026-12-14', people: [{ id: 'x', name: 'X' }], sets: [{ day: 'mon', slot: 'd', cook: 'abi', before: 'shaun' }] }), m.env);
    expect(f.writes[1]).toEqual({ ws: '2026-12-14', exists: true, patch: { days: { mon: { cooks: { d: 'abi' } } } } });   // its people only the first time
    const p = await applyChange(ch(3, 'home_meal_people', { weeks: ['2026-12-14', '2026-12-21'], people: [{ id: 'p1', name: 'Abi' }], before: [{ id: 'p9', name: 'Old' }] as unknown as Change['before'] }), m.env);
    expect(f.writes.slice(2).map((w) => w.ws)).toEqual(['2026-12-14']);   // a later week only once it has a record
    await undoAll([r, k, p].map((x) => (x.ok ? x.undo : { kind: 'none' })), m.env);
    expect(f.writes.slice(3).map((w) => w.patch)).toEqual([
      { people: [{ id: 'p9', name: 'Old' }] },
      { days: { mon: { cooks: { d: 'shaun' } } } },
      { days: { mon: { meals: { p1: { d: 'Soup' }, p2: { d: '' } } }, tue: { note: '' } } },
    ]);
    m.env.home = homeFake({ admin: false }).home;
    expect(await applyChange(ch(4, 'home_meals', { week: '2026-12-14', sets: [] }), m.env)).toEqual({ ok: false, why: 'only Shaun and Abi plan the meals' });
  });
  test('Home: the nanny’s hours (2026-12-31): the usual week and changed days, and Undo', async () => {
    const was = { mon: { start: '08:00', end: '17:30' }, tue: { start: '08:00', end: '17:30' }, wed: null, thu: null, fri: null, sat: null, sun: null };
    const m = mem({ ledger_home_hours: { h1_abi: { homeId: 'h1', uid: 'abi', weekly: was, days: { '2026-12-18': { off: true, note: 'Dentist' }, '2026-09-01': { off: true } }, createdAt: 'c', updatedByUid: 'abi', updatedAt: 'u' } } });
    m.env.home = homeFake().home;
    const r = await applyChange(ch(1, 'home_hours', { uid: 'abi', name: 'Magda', weekly: { ...was, mon: { start: '09:00', end: '17:30' } },
      days: { '2026-12-18': null, '2026-12-21': { off: true, note: 'Holiday' } }, before: { exists: true, weekly: was, days: { '2026-12-18': { off: true, note: 'Dentist' }, '2026-12-21': null } } } as unknown as Partial<Change>), m.env);
    expect(r.ok).toBe(true);
    type Hrs = { weekly: Record<string, unknown>; days: Record<string, unknown>; createdAt: string; updatedByUid: string };
    const got = m.st.ledger_home_hours.h1_abi as unknown as Hrs;
    expect(got.weekly.mon).toEqual({ start: '09:00', end: '17:30' });
    expect(got.days).toEqual({ '2026-12-21': { off: true, note: 'Holiday' } });   // the dentist taken away; a date long gone let go
    expect(got.createdAt).toBe('c');
    expect(got.updatedByUid).toBe('shaun');
    await undoAll(r.ok ? [r.undo] : [], m.env);
    const back = m.st.ledger_home_hours.h1_abi as unknown as Hrs;
    expect(back.weekly.mon).toEqual({ start: '08:00', end: '17:30' });
    expect(back.days).toEqual({ '2026-12-18': { off: true, note: 'Dentist' } });
    // a first change makes the record, and Undo takes it away again
    const n = await applyChange(ch(2, 'home_hours', { uid: 'abi', name: 'Magda', weekly: null, days: { '2026-12-22': { off: false, start: '10:00', end: '14:00', note: null } }, before: { exists: false, weekly: null, days: { '2026-12-22': null } } } as unknown as Partial<Change>), m.env);
    delete m.st.ledger_home_hours.h1_abi;
    const n2 = await applyChange(ch(3, 'home_hours', { uid: 'abi', name: 'Magda', weekly: null, days: { '2026-12-22': { off: false, start: '10:00', end: '14:00', note: null } }, before: { exists: false, weekly: null, days: { '2026-12-22': null } } } as unknown as Partial<Change>), m.env);
    expect(n.ok && n2.ok).toBe(true);
    expect((m.st.ledger_home_hours.h1_abi as unknown as Hrs).weekly).toEqual({ mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null });
    await undoAll(n2.ok ? [n2.undo] : [], m.env);
    expect(m.st.ledger_home_hours.h1_abi).toBeUndefined();
    m.env.home = homeFake({ admin: false }).home;
    expect(await applyChange(ch(4, 'home_hours', { uid: 'abi', days: {} } as unknown as Partial<Change>), m.env)).toEqual({ ok: false, why: 'only Shaun and Abi change working hours' });
    const v = changeView(ch(5, 'home_hours', { uid: 'abi', name: 'Magda', weekly: { ...was, mon: { start: '09:00', end: '17:30' } }, days: { '2026-12-21': { off: true, note: 'Holiday' }, '2026-12-18': null },
      before: { weekly: was } } as unknown as Partial<Change>), look);
    expect(v.verb).toBe('Hours');
    expect(v.title).toBe('Magda');
    expect(v.lines[0]).toBe('Usually Mon: 09:00–17:30');
    expect(v.lines.length).toBe(3);
    expect(v.lines[2]).toMatch(/off \(Holiday\)$/);
    expect(v.lines[1]).toMatch(/back to usual$/);
  });
  test('Home: daily tasks and repeats', async () => {
    const m = mem(), f = homeFake({ find: () => null });
    m.env.home = f.home;
    const r = await applyChange(ch(1, 'daily_add', { uid: 'magda', date: today, tasks: ['Laundry', 'Hoover'] }), m.env);
    expect(f.log[0]).toBe('daily Dmagda' + today.replace(/-/g, '') + ' new:daily Laundry@1,Hoover@2');
    expect(await applyChange(ch(2, 'daily_add', { uid: 'abi', date: today, tasks: ['X'] }), m.env)).toEqual({ ok: false, why: 'their daily tasks are off' });
    expect(await applyChange(ch(3, 'daily_add', { uid: 'magda', date: '2020-01-01', tasks: ['X'] }), m.env)).toEqual({ ok: false, why: 'that day has gone' });
    await undoAll(r.ok ? [r.undo] : [], m.env);
    expect(f.log[1]).toMatch(/^del Dmagda\d+ i0,i0$/);
    const a = await applyChange(ch(4, 'daily_repeat_add', { uid: 'magda', text: 'Bins', schedule: { freq: 'weekly', days: [1] }, starred: true }), m.env);
    expect(f.reps['magda/rp1']).toMatchObject({ text: 'Bins', starred: true, createdByUid: 'shaun' });
    await undoAll(a.ok ? [a.undo] : [], m.env);
    expect(f.reps['magda/rp1']).toBeUndefined();
    const d = await applyChange(ch(5, 'daily_repeat_remove', { uid: 'magda', id: 'rq', before: { text: 'Iron', schedule: { freq: 'daily' } } }), m.env);
    expect(f.log).toContain('repdel magda/rq');
    await undoAll(d.ok ? [d.undo] : [], m.env);
    expect(f.reps['magda/rq']).toMatchObject({ text: 'Iron', schedule: { freq: 'daily' }, starred: false });
  });
  test('Home: a list’s items ticked, renamed and removed, and Undo', async () => {
    const m = mem(), f = homeFake();
    m.env.home = f.home;
    const r = await applyChange(ch(1, 'checklist_edit', { requestId: 'r1', edits: [
      { itemId: 'a', action: 'tick', before: { text: 'Milk', done: false } }, { itemId: 'b', action: 'rename', text: 'Oat milk', before: { text: 'Milk', done: false } },
      { itemId: 'c', action: 'remove', before: { text: 'Eggs', done: true } }] }), m.env);
    expect(f.ops[0].rid).toBe('r1');
    expect(f.ops[0].ops).toEqual([
      { id: 'a', update: { updatedByUid: 'shaun', updatedAt: '2026-12-16T10:00:00.000Z', done: true, doneByUid: 'shaun', doneAt: '2026-12-16T10:00:00.000Z' } },
      { id: 'b', update: { updatedByUid: 'shaun', updatedAt: '2026-12-16T10:00:00.000Z', text: 'Oat milk' } },
      { id: 'c', del: true }]);
    await undoAll(r.ok ? [r.undo] : [], m.env);
    const back = f.ops[1].ops;
    expect(back[0]).toEqual({ id: 'a', update: { text: 'Milk', done: false, doneByUid: null, doneAt: null, updatedByUid: 'shaun', updatedAt: '2026-12-16T10:00:00.000Z' } });
    expect(back[2]).toMatchObject({ id: 'c', put: { text: 'Eggs', done: true, doneByUid: 'shaun' } });
    expect(await applyChange(ch(2, 'checklist_edit', { requestId: 'gone', edits: [] }), m.env)).toEqual({ ok: false, why: 'it’s no longer there' });
    m.env.home = homeFake({ isListEditor: () => false }).home;
    expect(await applyChange(ch(3, 'checklist_edit', { requestId: 'r1', edits: [] }), m.env)).toEqual({ ok: false, why: 'you can’t change that list' });
  });
  test('Home: a repeating task paused, resumed by Undo, and ended for good', async () => {
    const m = mem(), f = homeFake();
    m.env.home = f.home;
    const r = await applyChange(ch(1, 'recurring_status', { id: 't1', status: 'paused' }), m.env);
    expect(f.tmpl.t1.status).toBe('paused');
    await undoAll(r.ok ? [r.undo] : [], m.env);
    expect(f.tmpl.t1.status).toBe('active');
    const e = await applyChange(ch(2, 'recurring_end', { id: 't1', status: 'ended' }), m.env);
    expect(f.tmpl.t1.status).toBe('ended');
    expect(await undoAll(e.ok ? [e.undo] : [], m.env)).toBe(1);   // ending can't be undone
    expect(await applyChange(ch(3, 'recurring_status', { id: 't1', status: 'active' }), m.env)).toEqual({ ok: false, why: 'it’s no longer running' });
    m.env.home = homeFake({ admin: false }).home;
    expect(await applyChange(ch(4, 'recurring_status', { id: 't1', status: 'paused' }), m.env)).toEqual({ ok: false, why: 'you can’t change that one' });
  });
  test('a read that fails holds the change back', async () => {
    const m = mem();
    m.env.docs.get = async () => { throw new Error('offline'); };
    expect(await applyChange(ch(1, 'action_create', { after: { title: 'A' } }), m.env)).toEqual({ ok: false, why: 'Ledger couldn’t check it just now' });
  });
  test('the proposal’s record is a note: a refused write is quiet', async () => {
    const m = mem({ ledger_assistant_proposals: { p1: { status: 'proposed' } } });
    await recordProposal(m.env.docs, 'p1', { status: 'applied' }, 'T');
    expect(m.st.ledger_assistant_proposals.p1).toEqual({ status: 'applied', updatedAt: 'T' });
    await expect(recordProposal(m.env.docs, 'missing', { status: 'applied' }, 'T')).resolves.toBeUndefined();
  });
});
