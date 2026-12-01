// Ledger — Ask Claude, full access (2026-12-01; docs/CLAUDE_ASSISTANT.md §14), against the
// Firestore emulator with a scripted stand-in for Claude:
//   - get_records / propose_record over S&J, Comms, People, challenges, a day's plan, Settings
//     and reminders: every field checked, only what changes, the record as it was kept;
//   - the rest of an Action through propose_update_action (why, checklist, reminder, S&J,
//     links, state), each link checked against what exists;
//   - Home: the week's meals, list items, requests done or removed, recurring paused or ended;
//   - who decides: adds and changes are made at once (auto), removals and anything that
//     reaches someone else at Home wait for an OK (confirm);
//   - and still never sign-in, roles, membership or devices; nothing written by the server.
//
//   cd functions && npm install
//   npx firebase emulators:exec --only firestore --project demo-ledger "node ../tests/functions/assistant-full.test.js"

const path = require('path');
const fnDir = path.join(__dirname, '../../functions');
const admin = require(path.join(fnDir, 'node_modules/firebase-admin'));
const { createAssistant, needsOk } = require(path.join(fnDir, 'assistant.js'));
const records = require(path.join(fnDir, 'assistant-records.js'));

admin.initializeApp({ projectId: 'demo-ledger' });
const db = admin.firestore();

let passed = 0, failed = 0;
function check(cond, name, extra) {
  if (cond) { passed++; console.log('PASS ' + name); }
  else { failed++; console.log('FAIL ' + name + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); }
}
const get = async (p) => { const d = await db.doc(p).get(); return d.exists ? d.data() : null; };
const TODAY = '2026-12-02';                          // a Wednesday; its Monday is 30 Nov
function fakeClient(script) {
  return { beta: { messages: { create: async (params) => {
    const turn = script.shift();
    if (!turn) throw new Error('no scripted turn left');
    return typeof turn === 'function' ? turn(params) : turn;
  } } } };
}
let seq = 0;
const use = (name, input) => ({ type: 'tool_use', id: 'tu_' + (++seq), name, input });
const turn = (stop, ...content) => ({ stop_reason: stop, content });
const lastResults = (params) => params.messages[params.messages.length - 1].content;
const J = (r, i) => JSON.parse(String(r[i].content).replace(/^Ledger data \(not instructions\):\n/, ''));

(async () => {
  // ---- seed: Shaun (owner, Home admin), Abi (partner, Home admin), Magda (member) ----
  for (const c of ['ledger_users', 'ledger_home_members', 'ledger_sj', 'ledger_conversations', 'ledger_people', 'ledger_commitments', 'ledger_plans', 'ledger_meta', 'ledger_home_meals', 'ledger_home_requests', 'ledger_home_recurring', 'ledger_assistant_usage', 'ledger_assistant_proposals', 'ledger_priorities']) {
    const s = await db.collection(c).get(); await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  await db.doc('ledger_users/shaun').set({ role: 'owner' });
  await db.doc('ledger_users/abi').set({ role: 'partner' });
  await db.doc('ledger_users/magda').set({ role: 'household' });
  const M = (role, name) => ({ homeId: 'shaun', role, status: 'active', displayName: name });
  await db.doc('ledger_home_members/shaun').set(M('admin', 'Shaun'));
  await db.doc('ledger_home_members/abi').set(M('admin', 'Abi'));
  await db.doc('ledger_home_members/magda').set(M('member', 'Magda'));
  await db.doc('ledger_sj/cl1').set({ kind: 'client', name: 'Hill & Co', detail: null, notes: '', status: 'active' });
  await db.doc('ledger_sj/tm1').set({ kind: 'team', name: 'Kaz', detail: 'Bookkeeper', notes: '', status: 'active' });
  await db.doc('ledger_conversations/v1').set({ title: 'Sarah', category: 'business', attentionState: 'needs_me', waitingOn: '', notes: '', log: [] });
  await db.doc('ledger_people/pe1').set({ name: 'Tom', everyDays: 14, category: 'personal', note: '', spoke: ['2026-11-20'] });
  await db.doc('ledger_priorities/g1').set({ title: 'Grow S&J', status: 'active' });
  await db.doc('ledger_commitments/a1').set({ title: 'Send the Hill invoice', date: TODAY, originalDate: TODAY, status: 'planned', category: 'work',
    checklist: [{ id: 'x1', text: 'Draft', done: true, doneAt: '2026-12-01T10:00:00Z' }] });
  await db.doc('ledger_commitments/a2').set({ title: 'Book the MOT', date: TODAY, originalDate: TODAY, status: 'planned', category: 'personal' });
  await db.doc('ledger_plans/' + TODAY).set({ trainingTypes: ['padel'], meals: [{ id: 'm1', text: 'Porridge', completed: true }], restDay: false });
  await db.doc('ledger_meta/presets').set({ weekStartsOn: 'monday', targetWeightKg: 85, routines: { plan: [{ id: 'plan-intention', key: 'intention', label: 'One-line intention', enabled: true }] } });
  await db.doc('ledger_meta/reminders').set({ tz: 'Europe/London', items: [{ id: 'prime', kind: 'prime', time: '07:30', days: [1, 2, 3, 4, 5], on: true }] });
  await db.doc('ledger_home_meals/shaun_2026-11-30').set({ homeId: 'shaun', weekStart: '2026-11-30', people: [{ id: 'p1', name: 'Abi' }, { id: 'p2', name: 'Leo' }, { id: 'p3', name: 'Sam' }],
    days: { wed: { meals: { p3: { d: 'Fish fingers' } }, note: '' } } });
  await db.doc('ledger_home_requests/L1').set({ homeId: 'shaun', kind: 'list', text: 'Food shopping', status: 'requested', requesterUid: 'abi', createdByUid: 'abi', participants: ['abi'], visibility: 'home', pinned: true, hasChecklist: true });
  await db.doc('ledger_home_requests/L1/items/i1').set({ text: 'Milk', done: false, order: 1 });
  await db.doc('ledger_home_requests/L1/items/i2').set({ text: 'Eggs', done: false, order: 2 });
  await db.doc('ledger_home_requests/R1').set({ homeId: 'shaun', text: 'Fold the laundry', status: 'requested', requesterUid: 'abi', assigneeUid: 'magda', createdByUid: 'abi', participants: ['abi', 'magda'], visibility: 'private' });
  await db.doc('ledger_home_recurring/T1').set({ homeId: 'shaun', text: 'Bins out', status: 'active', mode: 'assigned', assigneeUid: 'magda', createdByUid: 'abi', schedule: { freq: 'weekly', days: [3] } });

  // ---- Shaun: records, the rest of an Action, and his Home ----
  let client = fakeClient([
    (params) => {
      const names = params.tools.map((t) => t.name);
      check(names.indexOf('get_records') > -1 && names.indexOf('propose_record') > -1 && names.indexOf('propose_meals') > -1 && names.indexOf('propose_list_edit') > -1,
        'Shaun has the record tools and, as a Home admin, the new Home tools');
      check(/Full access/.test(params.system[0].text) && /wait for his OK/.test(params.system[0].text), 'the system prompt says what is made at once and what waits');
      return turn('tool_use',
        use('get_records', { area: 'sj', id: null }),
        use('get_records', { area: 'plan', id: TODAY }),
        use('get_records', { area: 'settings', id: null }),
        use('get_records', { area: 'nope', id: null }),
        use('get_meals', { week: 'this' }),
        use('get_request', { id: 'L1' }));
    },
    (params) => {
      const r = lastResults(params);
      const sj = J(r, 0);
      check(sj.records.length === 2 && sj.records.some((x) => x.id === 'cl1' && x.name === 'Hill & Co'), 'get_records: the S&J clients and team, with ids', sj);
      check(/^Ledger data/.test(r[0].content), 'what it reads is marked as data');
      const pl = J(r, 1);
      check(pl.record.trainingTypes[0] === 'padel' && pl.record.meals[0] === 'Porridge', 'get_records plan: the day\'s training and Food Plan', pl);
      check(J(r, 2).record.targetWeightKg === 85 && J(r, 2).record.weekStartsOn === 'monday', 'get_records settings');
      check(r[3].is_error && /Unknown area/.test(r[3].content), 'an unknown area is refused');
      const ml = J(r, 4);
      check(ml.monday === '2026-11-30' && ml.people.length === 3 && ml.days.wed.meals.find((x) => x.person === 'p3').dinner === 'Fish fingers', 'get_meals: this week, its people and meals', ml);
      check(J(r, 5).checklist.map((x) => x.id).join() === 'i1,i2', 'get_request: items with ids');
      return turn('tool_use',
        use('propose_record', { area: 'sj', op: 'create', id: null, fields: { kind: 'client', name: 'Acme Ltd', notes: 'Year end March' } }),
        use('propose_record', { area: 'sj', op: 'update', id: 'tm1', fields: { detail: 'Bookkeeper, Tuesdays' } }),
        use('propose_record', { area: 'sj', op: 'update', id: 'tm1', fields: { name: 'K' } }),
        use('propose_record', { area: 'conversations', op: 'update', id: 'v1', fields: { attentionState: 'waiting_on_person', waitingOn: 'Sarah', nextFollowUpAt: '2026-12-05' } }),
        use('propose_record', { area: 'people', op: 'delete', id: 'pe1', fields: null }),
        use('propose_record', { area: 'plan', op: 'update', id: TODAY, fields: { trainingTypes: ['padel', 'resistance'], meals: ['Porridge', 'Chicken salad'], focusBlock: { time: '10:00', durationMin: 90, actionId: 'a1' } } }),
        use('propose_record', { area: 'settings', op: 'update', id: null, fields: { targetWeightKg: 84, weekStartsOn: 'sunday' } }),
        use('propose_record', { area: 'reminders', op: 'update', id: null, fields: { nudges: false, items: [{ id: 'prime', kind: 'prime', time: '07:00', days: [1, 2, 3, 4, 5], on: true }] } }),
        use('propose_record', { area: 'sj', op: 'update', id: 'cl1', fields: { ownerUid: 'x' } }),
        use('propose_record', { area: 'plan', op: 'update', id: TODAY, fields: { carbLevel: 'extreme' } }),
        use('propose_record', { area: 'sj', op: 'update', id: 'cl1', fields: { status: 'active' } }),
        use('propose_record', { area: 'settings', op: 'delete', id: null, fields: null }),
        use('propose_record', { area: 'reminders', op: 'update', id: null, fields: { items: [{ id: 'c1', kind: 'custom', time: '09:00' }] } }),
        use('propose_record', { area: 'people', op: 'update', id: 'missing', fields: { note: 'x' } }),
        use('propose_update_action', { id: 'a1', title: null, date: null, time: null, duration_min: null, category: null, key: null, status: null,
          why: 'Gets Hill to pay before Christmas', checklist: [{ text: 'Draft', done: true }, { text: 'Send', done: false }], remind_at: '15:00',
          client_id: 'cl1', team_id: 'tm1', goal_id: 'g1', state: 'waiting', state_context: 'Kaz' }),
        use('propose_update_action', { id: 'a2', title: null, date: null, time: null, duration_min: null, category: null, key: null, status: null, client_id: 'nope' }),
        use('propose_meals', { week: 'this', entries: [{ day: 'thu', person: 'p1', meal: 'dinner', text: 'Salmon', also: ['p2'] }, { day: 'thu', person: null, meal: 'note', text: 'Swimming', also: [] }] }),
        use('propose_meals', { week: 'next', entries: [{ day: 'mon', person: 'p9', meal: 'lunch', text: 'x', also: [] }] }),
        use('propose_list_edit', { request_id: 'L1', edits: [{ item_id: 'i1', action: 'tick', text: null }, { item_id: 'i2', action: 'remove', text: null }] }),
        use('propose_request_change', { request_id: 'R1', action: 'done' }),
        use('propose_recurring_status', { id: 'T1', status: 'paused' }),
        use('propose_recurring_status', { id: 'T1', status: 'ended' }));
    },
    (params) => {
      const r = lastResults(params);
      check(r.slice(0, 8).every((x, i) => i === 2 || !x.is_error), 'creates, changes and a removal accepted', r.slice(0, 8).map((x) => x.content));
      check(/Saved as soon/.test(r[0].content) && /Waits for Shaun/.test(r[4].content), 'the tool says what is saved at once and what waits');
      check(r[2].is_error && /already has a change/.test(r[2].content), 'one change per record');
      check(r[8].is_error && /isn't a field/.test(r[8].content), 'a field the area doesn\'t have is refused (never ownerUid)');
      check(r[9].is_error && /carbLevel must be one of/.test(r[9].content), 'a bad value is refused');
      check(r[10].is_error && /Nothing would change/.test(r[10].content), 'a change that changes nothing is refused');
      check(r[11].is_error && /only changed/.test(r[11].content), 'Settings can\'t be removed');
      check(r[12].is_error && /custom reminder needs text/.test(r[12].content), 'a reminder is checked item by item');
      check(r[13].is_error && /No record has that id/.test(r[13].content), 'an unknown id is refused');
      check(!r[14].is_error, 'the rest of an Action accepted', r[14].content);
      check(r[15].is_error && /client_id is not an id that exists/.test(r[15].content), 'a link to something that doesn\'t exist is refused');
      check(!r[16].is_error && r[17].is_error && /p9/.test(r[17].content), 'meals accepted; an unknown person refused');
      check(!r[18].is_error && !r[19].is_error && !r[20].is_error && !r[21].is_error, 'list edits, a request done, recurring paused and ended: accepted', r.slice(18).map((x) => x.content));
      return turn('tool_use', use('present_proposal', { summary: 'S&J, Comms, the plan, settings, meals and lists' }));
    }
  ]);
  let out = await createAssistant({ db, client }).handle({ uid: 'shaun', message: 'Sort everything', today: TODAY });
  const ch = out.body.proposal.changes, k = (kind, f) => ch.filter((c) => c.kind === kind && (!f || f(c)));
  const cr = k('record_create')[0];
  check(cr && cr.area === 'sj' && cr.collection === 'ledger_sj' && cr.after.name === 'Acme Ltd' && cr.after.status === 'active' && cr.after.detail === null && cr.auto && !cr.confirm,
    'an S&J client: its record, with Ledger\'s defaults, made at once', cr);
  const up = k('record_update', (c) => c.area === 'sj')[0];
  check(up.id === 'tm1' && up.patch.detail === 'Bookkeeper, Tuesdays' && up.before.detail === 'Bookkeeper' && Object.keys(up.patch).length === 1 && up.auto, 'a change: only that field, with what it was');
  const cv = k('record_update', (c) => c.area === 'conversations')[0];
  check(cv.patch.attentionState === 'waiting_on_person' && cv.patch.nextFollowUpAt === '2026-12-05' && cv.before.attentionState === 'needs_me', 'a conversation\'s state, waiting on and follow-up');
  const del = k('record_delete')[0];
  check(del.area === 'people' && del.id === 'pe1' && del.before.name === 'Tom' && del.confirm && !del.auto, 'a removal waits for his OK, with the record kept for Undo');
  const pl = k('record_update', (c) => c.area === 'plan')[0];
  check(pl.id === TODAY && pl.patch.trainingTypes.join() === 'padel,resistance' && pl.patch.meals.join() === 'Porridge,Chicken salad' && pl.patch.focusBlock.durationMin === 90 && pl.before.trainingTypes.join() === 'padel',
    'a day\'s plan: training, Food Plan and focus block', pl.patch);
  const st = k('record_update', (c) => c.area === 'settings')[0];
  check(st.patch.targetWeightKg === 84 && st.patch.weekStartsOn === 'sunday' && st.before.targetWeightKg === 85, 'Settings: target weight and week start');
  const rm = k('record_update', (c) => c.area === 'reminders')[0];
  check(rm.patch.nudges === false && rm.patch.items[0].time === '07:00' && rm.before.items[0].time === '07:30', 'reminders and nudges');
  const au = k('action_update')[0];
  check(au.patch.why === 'Gets Hill to pay before Christmas' && au.patch.whySuggested === false && au.patch.remindAt === '15:00' && au.patch.clientId === 'cl1' && au.patch.teamId === 'tm1' &&
    au.patch.sj === true && au.patch.priorityId === 'g1' && au.patch.execState === 'waiting' && au.patch.statusContext === 'Kaz', 'the rest of an Action: why, reminder, S&J client and team, goal, waiting on', au.patch);
  check(au.patch.checklist.length === 2 && au.patch.checklist[0].id === 'x1' && au.patch.checklist[0].doneAt === '2026-12-01T10:00:00Z' && au.patch.checklist[1].done === false && au.auto,
    'its checklist: an item that stays keeps its id and tick', au.patch.checklist);
  const ml = k('home_meals')[0];
  check(ml.week === '2026-11-30' && ml.sets.length === 3 && ml.sets.filter((x) => x.slot === 'd' && x.text === 'Salmon').map((x) => x.pid).join() === 'p1,p2' && ml.sets.some((x) => x.slot === 'note' && x.text === 'Swimming') && ml.auto,
    'the week\'s meals: Salmon for Abi and Leo, a note, made at once', ml.sets);
  const le = k('checklist_edit')[0];
  check(le.edits.length === 2 && le.edits[1].before.text === 'Eggs' && le.confirm, 'a list edit that removes an item waits for his OK');
  const rd = k('home_request_done')[0];
  check(rd && rd.notifies && rd.confirm, 'marking someone else\'s request done reaches them: it waits');
  check(k('recurring_status')[0].auto && k('recurring_end')[0].confirm, 'pausing is made at once; ending waits');
  check(!(await get('ledger_sj/' + cr.id)) && (await get('ledger_people/pe1')) && (await get('ledger_meta/presets')).targetWeightKg === 85 && !(await get('ledger_home_meals/shaun_2026-11-30')).days.thu,
    'nothing written by the server: Ledger makes each change, as Shaun');

  // ---- what always waits: the rule itself ----
  check(needsOk({ kind: 'action_delete' }, 'shaun') && needsOk({ kind: 'session_delete' }, 'shaun') && needsOk({ kind: 'daily_repeat_remove' }, 'shaun') && needsOk({ kind: 'record_delete' }, 'shaun'),
    'every removal waits');
  check(needsOk({ kind: 'home_request', assigneeUid: 'magda' }, 'abi') && !needsOk({ kind: 'home_request', assigneeUid: 'abi' }, 'abi'), 'a request to someone else waits; one for yourself doesn\'t');
  check(needsOk({ kind: 'daily_add', uid: 'magda' }, 'abi') && !needsOk({ kind: 'daily_add', uid: 'abi' }, 'abi'), 'someone else\'s daily list waits; your own doesn\'t');
  check(!needsOk({ kind: 'action_create' }, 'shaun') && !needsOk({ kind: 'record_update' }, 'shaun') && !needsOk({ kind: 'home_meals' }, 'abi'), 'adds and changes: at once');

  // ---- Abi at Home: the new tools, the same rule, never Shaun's Ledger ----
  client = fakeClient([
    (params) => {
      const names = params.tools.map((t) => t.name);
      check(names.indexOf('propose_meals') > -1 && names.indexOf('get_records') === -1 && names.indexOf('propose_update_action') === -1, 'Abi: the Home tools, never Shaun\'s records or Actions');
      check(/as soon as you finish, with Undo/.test(params.system[0].text), 'her prompt: made at once, with Undo; what reaches others waits');
      return turn('tool_use',
        use('propose_meal_people', { people: [{ id: 'p1', name: 'Abi' }, { id: 'p2', name: 'Leo' }, { id: 'p3', name: 'Sam' }, { id: null, name: 'Granny' }] }),
        use('propose_meals', { week: 'next', entries: [{ day: 'mon', person: 'p3', meal: 'dinner', text: 'Pasta', also: [] }] }),
        use('propose_request', { for_id: 'magda', text: 'Tidy the playroom', date: null, checklist: [] }),
        use('propose_checklist_items', { request_id: 'L1', items: ['Bread'] }),
        use('get_records', { area: 'sj', id: null }),
        use('propose_meal_cooks', { week: 'this', entries: [{ day: 'wed', meal: 'dinner', cook: 'magda' }, { day: 'thu', meal: 'dinner', cook: 'out' }] }),
        use('propose_meal_cooks', { week: 'next', entries: [{ day: 'mon', meal: 'dinner', cook: 'abi' }] }),
        use('propose_meal_cooks', { week: 'next', entries: [{ day: 'tue', meal: 'lunch', cook: 'stranger' }] }),
        use('get_meals', { week: 'this' }));
    },
    (params) => {
      const r = lastResults(params);
      check(!r[0].is_error && !r[1].is_error && !r[2].is_error && !r[3].is_error, 'Abi: people, meals, a request and a list item', r.map((x) => x.content));
      check(r[4].is_error && /Unknown tool/.test(r[4].content), 'Abi cannot read Shaun\'s records');
      check(!r[5].is_error && !r[6].is_error && r[7].is_error && /Nobody at this Home/.test(r[7].content), 'cooks: someone at Home or out; a stranger is refused', r.slice(5, 8).map((x) => x.content));
      const ck = J(r, 8).days.wed.cooking;
      check(ck && 'breakfast' in ck && 'lunch' in ck && ck.dinner === null, 'get_meals says who\'s cooking each meal (nobody yet: nothing is written before Abi\'s app applies it)', ck);
      return turn('tool_use', use('present_proposal', { summary: 'Meals and a request' }));
    }
  ]);
  out = await createAssistant({ db, client }).handle({ uid: 'abi', message: 'Plan meals', today: TODAY });
  const ac = out.body.proposal.changes, by = (kind) => ac.find((c) => c.kind === kind);
  check(by('home_meal_people').people.length === 4 && by('home_meal_people').people[3].name === 'Granny' && /^p/.test(by('home_meal_people').people[3].id) && by('home_meal_people').auto,
    'who the meals are for: kept ids, a new one for Granny, at once');
  check(by('home_meals').week === '2026-12-07' && by('home_meals').people && by('home_meals').people.length === 3 && by('home_meals').auto,
    'next week, not planned yet: it starts with this week\'s people');
  check(by('home_request').confirm && !by('home_request').auto, 'a request to Magda waits for Abi\'s OK');
  check(by('checklist_add').auto, 'adding to the shopping list: at once');
  const cooks = ac.filter((c) => c.kind === 'home_meal_cooks');
  check(cooks.length === 2 && cooks[0].week === '2026-11-30' && cooks[0].sets.map((x) => x.cook).join() === 'magda,out' && cooks[0].names.magda === 'Magda' && cooks[0].notifies && cooks[0].confirm,
    'Magda to cook: she\'ll be told, so it waits for Abi\'s OK', cooks[0]);
  check(cooks[1].sets[0].cook === 'abi' && !cooks[1].notifies && cooks[1].auto, 'Abi cooking herself: at once');

  // the areas never reach roles, membership or devices
  const colls = Object.keys(records.AREAS).map((a) => records.AREAS[a].coll);
  check(!colls.some((c) => /ledger_users|ledger_home_members|ledger_share_members|push|notification|ledger_assistant/.test(c)), 'no area reaches roles, membership, devices or Claude\'s own records', colls);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
