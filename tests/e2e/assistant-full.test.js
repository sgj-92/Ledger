// Ask Claude, full access (2026-12-01; docs/CLAUDE_ASSISTANT.md §14), end to end over the
// Auth and Firestore emulators. The stand-in at the function's address runs the REAL server
// (functions/assistant.js) against the emulator, with only Claude's turns scripted, so this
// proves the server and the page agree on every new kind of change:
//   - adds and changes are made at once, through Ledger's own saves, under the real rules:
//     S&J, a conversation, a day's plan (training, Food Plan, focus block), Settings, reminders,
//     the rest of an Action (why, checklist, reminder, S&J, state), the week's meals, a list;
//   - removals wait for an OK, on a card, and happen on Apply;
//   - Undo puts every one of them back;
//   - Abi at Home: meals at once; a request to Magda waits.
//
//   cd tests/e2e && npm install
//   npx firebase emulators:exec --only firestore,auth --project ledger-6aec3 \
//     --config ../../firebase.json "node assistant-full.test.js [shots-dir]"
const { chromium } = require('playwright');
const acceptConfirms = require('./confirm-sheet');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const shots = process.argv[2] || path.join(__dirname, 'shots');
fs.mkdirSync(shots, { recursive: true });
const PID = 'ledger-6aec3';
const PORT = 8964;
const APP = `http://127.0.0.1:${PORT}/index.html`;
const SDK = path.dirname(require.resolve('firebase/package.json')) + '/';
const ok = [], bad = [];
const check = (c, m, why) => { (c ? ok : bad).push(m); console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && why ? ' — ' + why : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const local = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const TODAY = local(new Date());
const MONDAY = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return local(d); })();
const DAY = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'][(new Date().getDay() + 6) % 7];

// the real server, on the emulator
const fnDir = path.join(ROOT, 'functions');
const admin = require(path.join(fnDir, 'node_modules/firebase-admin'));
const { createAssistant } = require(path.join(fnDir, 'assistant.js'));
admin.initializeApp({ projectId: PID });
const db = admin.firestore();
let script = [];
const claude = { beta: { messages: { create: async (params) => { const t = script.shift(); if (!t) throw new Error('no scripted turn'); return typeof t === 'function' ? t(params) : t; } } } };
let seq = 0;
const use = (name, input) => ({ type: 'tool_use', id: 'tu_' + (++seq), name, input });
const turn = (stop, ...content) => ({ stop_reason: stop, content });

const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel.endsWith('/')) rel += 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
const get = async (p) => { const d = await db.doc(p).get(); return d.exists ? d.data() : null; };
async function wait(fn, n){ for (let i = 0; i < (n || 30); i++){ const v = await fn(); if (v) return v; await sleep(300); } return null; }
async function signUp(email){
  const r = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'pw-123456', returnSecureToken: true }) });
  return (await r.json()).localId;
}
async function oobLink(email){
  const r = await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PID}/oobCodes`);
  return (await r.json()).oobCodes.filter(c => c.email === email && c.requestType === 'EMAIL_SIGNIN').pop().oobLink;
}

(async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PID}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PID}/accounts`, { method: 'DELETE' });
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const SHAUN = 'shaun@example.com', ABI = 'abi@example.com', MAGDA = 'magda@example.com';
  const owner = await signUp(SHAUN), abi = await signUp(ABI), magda = await signUp(MAGDA);
  await db.doc('ledger_users/' + owner).set({ role: 'owner', displayName: 'Shaun', email: SHAUN, createdAt: TODAY });
  await db.doc('ledger_users/' + abi).set({ role: 'partner', displayName: 'Abi', email: ABI, createdAt: TODAY });
  await db.doc('ledger_users/' + magda).set({ role: 'household', displayName: 'Magda', email: MAGDA, createdAt: TODAY });
  await db.doc(`ledger_share_members/${owner}_${abi}`).set({ ownerUid: owner, partnerUid: abi, role: 'partner', active: true, displayName: 'Abi', ownerName: 'Shaun', createdAt: TODAY });
  await db.doc('ledger_meta/presets').set({ prioritiesSeeded: true, targetWeightKg: 85, weekStartsOn: 'monday' });
  await db.doc('ledger_meta/reminders').set({ tz: 'Europe/London', items: [{ id: 'prime', kind: 'prime', time: '07:30', days: [1, 2, 3, 4, 5], on: true }] });
  await db.doc('ledger_homes/' + owner).set({ name: 'Home', ownerUid: owner, createdAt: TODAY, updatedAt: TODAY });
  const mem = (role, name) => ({ homeId: owner, role, status: 'active', displayName: name, addedByUid: owner, addedAt: TODAY });
  await db.doc('ledger_home_members/' + owner).set(mem('admin', 'Shaun'));
  await db.doc('ledger_home_members/' + abi).set(mem('admin', 'Abi'));
  await db.doc('ledger_home_members/' + magda).set(mem('member', 'Magda'));
  await db.doc('ledger_sj/tm1').set({ kind: 'team', name: 'Kaz', detail: 'Bookkeeper', notes: '', status: 'active', createdAt: TODAY });
  await db.doc('ledger_conversations/v1').set({ title: 'Sarah', category: 'business', attentionState: 'needs_me', waitingOn: '', notes: '', summary: '', log: [], participants: [{ name: 'Sarah', role: '' }], createdAt: TODAY, updatedAt: TODAY });
  await db.doc('ledger_people/pe1').set({ name: 'Tom', everyDays: 14, category: 'personal', note: '', spoke: [], createdAt: TODAY });
  await db.doc('ledger_commitments/a1').set({ title: 'Send the Hill invoice', date: TODAY, originalDate: TODAY, status: 'planned', category: 'work', priorityId: null, minVersion: null, disruptionReason: null, createdAt: TODAY + 'T08:00:00Z' });
  await db.doc('ledger_plans/' + TODAY).set({ date: TODAY, restDay: false, trainingTypes: ['padel'], meals: [{ id: 'm1', text: 'Porridge', completed: true, completedAt: null, nutritionEntryId: null }] });
  await db.doc(`ledger_home_meals/${owner}_${MONDAY}`).set({ homeId: owner, weekStart: MONDAY, people: [{ id: 'p1', name: 'Abi' }, { id: 'p2', name: 'Leo' }, { id: 'p3', name: 'Sam' }], days: {}, updatedByUid: owner, updatedAt: TODAY });

  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  async function session(name, who){
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Europe/London' });
    await ctx.route(/api\.github\.com/, r => r.abort());
    await ctx.route(/gstatic\.com\/firebasejs\/10\.12\.2\/(firebase-[a-z-]+\.js)/, r => {
      const f = r.request().url().match(/(firebase-[a-z-]+\.js)/)[1];
      r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(SDK + f) });
    });
    // the function's address: the real server, as this person
    await ctx.route(/127\.0\.0\.1:5001\/ledger-6aec3\/us-central1\/assistant/, async (r) => {
      if (r.request().method() === 'OPTIONS'){ r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } }); return; }
      const body = JSON.parse(r.request().postData() || '{}');
      let out;
      try { out = await createAssistant({ db, client: claude }).handle({ uid: who, threadId: body.threadId, message: body.message, today: body.today }); }
      catch (e){ out = { status: 500, body: { error: String(e && e.message) } }; }
      r.fulfill({ status: out.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(out.body) });
    });
    await ctx.addInitScript(() => { localStorage.setItem('ledger_emulator', '1'); });
    const p = await ctx.newPage(); p.errs = []; p.name = name;
    p.on('pageerror', e => p.errs.push(String(e)));
    p.dialogs = []; await acceptConfirms(p, p.dialogs);
    return p;
  }
  const until = async (p, fn, arg, t) => { try { await p.waitForFunction(fn, arg, { timeout: t || 15000 }); return true; } catch (e){ return false; } };

  // ---- Shaun ----
  const S = await session('shaun', owner);
  await S.goto(APP);
  await S.waitForSelector('#authEmail', { timeout: 20000 });
  await S.fill('#authEmail', SHAUN); await S.fill('#authPassword', 'pw-123456'); await S.click('#authSignIn');
  check(await until(S, () => /Send the Hill invoice/.test(document.querySelector('main').innerText) && document.getElementById('authGate').hidden, null, 25000), 'Shaun signs in');
  await S.waitForFunction(() => !!document.querySelector('[data-view="home"]'), null, { timeout: 20000 });
  await S.click('.tab-btn[data-view="home"]');
  await until(S, () => !!document.getElementById('hsMeals'), null, 20000);
  await S.click('.tab-btn[data-view="log"]');

  script = [
    turn('tool_use',
      use('propose_record', { area: 'sj', op: 'create', id: null, fields: { kind: 'client', name: 'Acme Ltd', notes: 'Year end March' } }),
      use('propose_record', { area: 'sj', op: 'update', id: 'tm1', fields: { detail: 'Bookkeeper, Tuesdays' } }),
      use('propose_record', { area: 'conversations', op: 'update', id: 'v1', fields: { attentionState: 'waiting_on_person', waitingOn: 'Sarah' } }),
      use('propose_record', { area: 'plan', op: 'update', id: TODAY, fields: { trainingTypes: ['padel', 'resistance'], meals: ['Porridge', 'Chicken salad'], focusBlock: { time: '10:00', durationMin: 90, actionId: 'a1' } } }),
      use('propose_record', { area: 'settings', op: 'update', id: null, fields: { targetWeightKg: 84 } }),
      use('propose_record', { area: 'reminders', op: 'update', id: null, fields: { nudges: false } }),
      use('propose_update_action', { id: 'a1', title: null, date: null, time: null, duration_min: null, category: null, key: null, status: null,
        why: 'Gets Hill to pay before Christmas', checklist: [{ text: 'Draft', done: true }, { text: 'Send', done: false }], remind_at: '15:00', team_id: 'tm1', state: 'waiting', state_context: 'Kaz' }),
      use('propose_meals', { week: 'this', entries: [{ day: DAY, person: 'p1', meal: 'dinner', text: 'Salmon', also: ['p2'] }] }),
      use('propose_record', { area: 'people', op: 'delete', id: 'pe1', fields: null })),
    turn('tool_use', use('present_proposal', { summary: 'S&J, Comms, today\'s plan, settings, the Action, meals; remove Tom' }))
  ];
  await S.click('#globalFabBtn'); await S.click('#addMenu [data-add="claude"]');
  await S.waitForSelector('#acInput');
  await S.fill('#acInput', 'Sort it all');
  await S.keyboard.press('Enter');
  check(await until(S, () => document.querySelectorAll('.ac-prop').length === 2, null, 20000), 'two cards: what was done, and what needs his OK');
  const cards = await S.evaluate(() => [...document.querySelectorAll('.ac-prop')].map((c) => ({ k: c.querySelector('.ac-prop-k').textContent, rows: [...c.querySelectorAll('.ac-change')].map((r) => r.innerText.replace(/\n/g, ' / ')) })));
  check(cards[0].k === 'Done' && cards[0].rows.length === 8 && cards[1].k === 'Needs your OK' && cards[1].rows.length === 1 && /^Remove Person · Tom/.test(cards[1].rows[0]),
    'eight made at once; the removal waits', JSON.stringify(cards));
  check(cards[0].rows.some((r) => /Add S&J · Acme Ltd/.test(r)) && cards[0].rows.some((r) => /Detail: Bookkeeper → Bookkeeper, Tuesdays/.test(r)) &&
    cards[0].rows.some((r) => /Training: Padel → Padel, Strength/.test(r)) && cards[0].rows.some((r) => /Why it matters: Gets Hill/.test(r)) && cards[0].rows.some((r) => /Meals Week of/.test(r) && /Salmon/.test(r)),
    'each change in words', JSON.stringify(cards[0].rows));
  await S.screenshot({ path: `${shots}/full-cards.png` });

  // in the emulator, made by Ledger as Shaun under the real rules
  const sj = await wait(async () => { const s = await db.collection('ledger_sj').where('name', '==', 'Acme Ltd').get(); return s.size ? s.docs[0].data() : null; });
  check(sj && sj.kind === 'client' && sj.status === 'active' && sj.createdVia === 'claude', 'S&J client added');
  check((await wait(async () => { const d = await get('ledger_sj/tm1'); return d.detail === 'Bookkeeper, Tuesdays' ? d : null; })).name === 'Kaz', 'team member changed, the rest kept');
  check(!!(await wait(async () => { const d = await get('ledger_conversations/v1'); return d.attentionState === 'waiting_on_person' && d.waitingOn === 'Sarah' && d.title === 'Sarah' ? d : null; })), 'conversation: waiting on Sarah');
  const plan = await wait(async () => { const d = await get('ledger_plans/' + TODAY); return d.focusBlock ? d : null; });
  check(plan && plan.trainingTypes.join() === 'padel,resistance' && plan.meals.length === 2 && plan.meals[0].id === 'm1' && plan.meals[0].completed === true && plan.meals[1].text === 'Chicken salad' && plan.focusBlock.time === '10:00',
    'today\'s plan: training, Food Plan (Porridge keeps its tick), focus block', JSON.stringify(plan));
  check(!!(await wait(async () => { const d = await get('ledger_meta/presets'); return d.targetWeightKg === 84 && d.weekStartsOn === 'monday' ? d : null; })), 'Settings: target weight, the rest kept');
  check(!!(await wait(async () => { const d = await get('ledger_meta/reminders'); return d.nudges === false && d.items.length === 1 ? d : null; })), 'nudges off, reminders kept');
  const a1 = await wait(async () => { const d = await get('ledger_commitments/a1'); return d.why ? d : null; });
  check(a1 && a1.why === 'Gets Hill to pay before Christmas' && a1.checklist.length === 2 && a1.remindAt === '15:00' && a1.teamId === 'tm1' && a1.sj === true && a1.execState === 'waiting' && a1.statusContext === 'Kaz',
    'the Action: why, checklist, reminder, with Kaz (S&J), waiting', JSON.stringify(a1));
  const meals = await wait(async () => { const d = await get(`ledger_home_meals/${owner}_${MONDAY}`); return d.days && d.days[DAY] ? d : null; });
  check(meals && meals.days[DAY].meals.p1.d === 'Salmon' && meals.days[DAY].meals.p2.d === 'Salmon' && meals.updatedByUid === owner, 'the week\'s meals: Salmon for Abi and Leo');
  check(!!(await get('ledger_people/pe1')), 'the removal hasn\'t happened yet');
  check(await until(S, () => [...document.querySelectorAll('.commitment-why')].some((e) => /Gets Hill/.test(e.textContent))), 'Today shows the why line');

  // the removal, on OK
  await S.click('.ac-prop:last-of-type [data-ac="apply"]');
  check(!!(await wait(async () => !(await get('ledger_people/pe1')))), 'Apply: Tom removed from People');

  // Undo the lot
  await S.evaluate(() => document.querySelector('.ac-prop [data-ac="undo"]').click());
  check(!!(await wait(async () => { const s = await db.collection('ledger_sj').where('name', '==', 'Acme Ltd').get(); return s.size === 0; })), 'Undo: the new client goes');
  check(!!(await wait(async () => (await get('ledger_sj/tm1')).detail === 'Bookkeeper')), 'Undo: Kaz\'s detail back');
  check(!!(await wait(async () => (await get('ledger_conversations/v1')).attentionState === 'needs_me')), 'Undo: the conversation back');
  check(!!(await wait(async () => { const d = await get('ledger_plans/' + TODAY); return d.trainingTypes.join() === 'padel' && d.meals.length === 1 && !d.focusBlock; })), 'Undo: today\'s plan back');
  check(!!(await wait(async () => (await get('ledger_meta/presets')).targetWeightKg === 85)), 'Undo: target weight back');
  check(!!(await wait(async () => (await get('ledger_meta/reminders')).nudges !== false)), 'Undo: nudges back on');
  check(!!(await wait(async () => { const d = await get('ledger_commitments/a1'); return !d.why && !d.remindAt && !d.teamId && d.execState !== 'waiting'; })), 'Undo: the Action as it was');
  check(!!(await wait(async () => { const d = await get(`ledger_home_meals/${owner}_${MONDAY}`); return d.days[DAY].meals.p1.d === '' && d.days[DAY].meals.p2.d === ''; })), 'Undo: the meals cleared again');
  await S.evaluate(() => document.querySelector('.ac-prop:last-of-type [data-ac="undo"]') && document.querySelector('.ac-prop:last-of-type [data-ac="undo"]').click());
  check(!!(await wait(async () => { const d = await get('ledger_people/pe1'); return d && d.name === 'Tom'; })), 'Undo the removal: Tom back');

  // ---- Abi, at Home ----
  const A = await session('abi', abi);
  await A.goto(APP);
  await A.waitForSelector('#authEmail', { timeout: 20000 });
  await A.fill('#authEmail', ABI); await A.click('#authSend');
  await A.waitForSelector('#authLink', { timeout: 15000 });
  await A.fill('#authLink', await oobLink(ABI)); await A.click('#authPasteForm button[type=submit]');
  await until(A, () => !!document.querySelector('[data-pp-tab="home"]'), null, 25000);
  await A.click('[data-pp-tab="home"]');
  check(await until(A, () => !!document.getElementById('hsClaude'), null, 20000), 'Abi: Plan with Claude, at Home');
  script = [
    turn('tool_use',
      use('propose_meals', { week: 'this', entries: [{ day: DAY, person: 'p3', meal: 'dinner', text: 'Fish fingers', also: [] }] }),
      use('propose_request', { for_id: magda, text: 'Tidy the playroom', date: null, checklist: [] })),
    turn('tool_use', use('present_proposal', { summary: 'Sam\'s dinner, and ask Magda' }))
  ];
  await A.click('#hsClaude');
  await A.waitForSelector('#acInput');
  await A.fill('#acInput', 'Fish fingers for Sam tonight and ask Magda to tidy the playroom');
  await A.keyboard.press('Enter');
  check(await until(A, () => document.querySelectorAll('.ac-prop').length === 2, null, 20000), 'Abi: what was done, and what needs her OK');
  check(!!(await wait(async () => { const d = await get(`ledger_home_meals/${owner}_${MONDAY}`); return d.days[DAY].meals.p3 && d.days[DAY].meals.p3.d === 'Fish fingers' && d.updatedByUid === abi ? d : null; })), 'Sam\'s dinner, made at once, as Abi');
  const rq = async () => (await db.collection('ledger_home_requests').where('text', '==', 'Tidy the playroom').get()).size;
  check((await rq()) === 0, 'the request to Magda waits');
  await A.click('.ac-prop:last-of-type [data-ac="apply"]');
  check(!!(await wait(async () => (await rq()) === 1)), 'on her OK, it goes to Magda');
  await A.screenshot({ path: `${shots}/full-abi.png` });

  for (const p of [S, A]) check(!p.errs.length, p.name + ': no page errors ' + p.errs.join(' | ').slice(0, 300));
  await b.close(); server.close();
  console.log(`\n${ok.length} passed, ${bad.length} failed`);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
