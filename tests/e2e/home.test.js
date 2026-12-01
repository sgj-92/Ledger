// Home, end to end: Shaun (owner), Abi (partner) and Maria, who helps at home (household),
// in three browsers over the Auth and Firestore emulators, which enforce ../../firestore.rules.
//
//   cd tests/e2e && npm install
//   npx firebase emulators:exec --only firestore,auth --project ledger-6aec3 \
//     --config ../../firebase.json "node home.test.js [shots-dir] [dark|light] [width]"
const { chromium } = require('playwright');
const acceptConfirms = require('./confirm-sheet');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const [OUT, THEME, W] = process.argv.slice(2);
const shots = OUT || path.join(__dirname, 'shots');
const theme = THEME || 'dark', w = Number(W || 390), mobile = w < 768, tag = `${w}-${theme}`;
fs.mkdirSync(shots, { recursive: true });
const PID = 'ledger-6aec3';
const PORT = 8951;
const APP = `http://127.0.0.1:${PORT}/index.html`;
const SDK = path.dirname(require.resolve('firebase/package.json')) + '/';
const ok = [], bad = [];
const check = (c, m, why) => { (c ? ok : bad).push(m); console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && why ? ' — ' + why : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function ymd(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const now = new Date(), TODAY = ymd(now);
const plus = n => { const d = new Date(now); d.setDate(d.getDate() + n); return ymd(d); };

// the repository, served as it is
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel.endsWith('/')) rel += 'index.html';      // as Vercel serves the root
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

// Firestore emulator REST, as an administrator (the emulator's "owner" token skips the rules)
const FS = `http://127.0.0.1:8080/v1/projects/${PID}/databases/(default)/documents`;
const ADMIN = { authorization: 'Bearer owner', 'content-type': 'application/json' };
function enc(v){
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
}
function dec(v){
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)]));
  return null;
}
async function put(docPath, data){
  const r = await fetch(`${FS}/${docPath}`, { method: 'PATCH', headers: ADMIN, body: JSON.stringify({ fields: enc(data).mapValue.fields }) });
  if (!r.ok) throw new Error('seed failed ' + docPath + ' ' + r.status);
}
async function del(docPath){ await fetch(`${FS}/${docPath}`, { method: 'DELETE', headers: ADMIN }); }
async function all(coll){
  const r = await (await fetch(`${FS}/${coll}?pageSize=500`, { headers: ADMIN })).json();
  return (r.documents || []).map(d => Object.assign({ id: d.name.split('/').pop() }, dec({ mapValue: { fields: d.fields || {} } })));
}

async function signUp(email){
  const r = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'pw-123456', returnSecureToken: true }) });
  return (await r.json()).localId;
}
async function oobLink(email){
  const r = await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PID}/oobCodes`);
  const j = await r.json();
  return j.oobCodes.filter(c => c.email === email && c.requestType === 'EMAIL_SIGNIN').pop().oobLink;
}

(async () => {
  // a clean emulator
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PID}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PID}/accounts`, { method: 'DELETE' });
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const SHAUN = 'shaun@example.com', ABI = 'abi@example.com', MARIA = 'maria@example.com';
  const owner = await signUp(SHAUN), abi = await signUp(ABI), maria = await signUp(MARIA);
  await put(`ledger_users/${owner}`, { role: 'owner', displayName: 'Shaun', email: SHAUN, createdAt: TODAY });
  await put(`ledger_users/${abi}`, { role: 'partner', displayName: 'Abi', email: ABI, createdAt: TODAY });
  await put(`ledger_users/${maria}`, { role: 'household', displayName: 'Maria', email: MARIA, createdAt: TODAY });
  await put(`ledger_share_members/${owner}_${abi}`, { ownerUid: owner, partnerUid: abi, role: 'partner', active: true, displayName: 'Abi', ownerName: 'Shaun', createdAt: TODAY });
  await put(`ledger_commitments/k1`, { date: TODAY, originalDate: TODAY, title: 'Finish the quarterly plan', category: 'work', status: 'planned', priorityId: null, minVersion: null, disruptionReason: null, createdAt: '2026-10-01T08:00:00.000Z' });
  await put(`ledger_plans/${TODAY}`, { trainingTypes: ['hiit'], dayNotes: 'SECRET NOTE — private', meals: [] });
  await put(`ledger_life_context/lc1`, { category: 'illness', startDate: TODAY, endDate: null, status: 'active', areas: ['day'], note: 'PRIVATE-LC' });
  await put(`ledger_shared_requests/legacy1`, { ownerUid: owner, partnerUid: abi, text: 'Old request from before Home', note: null, requestedTiming: 'today', requestedDate: null, status: 'requested', plannedDate: null, linkedActionId: null, createdAt: '2026-10-10T09:00:00.000Z', updatedAt: '2026-10-10T09:00:00.000Z' });

  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  async function session(name){
    const ctx = await b.newContext({ viewport: { width: w, height: mobile ? 844 : 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', timezoneId: 'Europe/London', acceptDownloads: true });
    await ctx.route(/api\.github\.com/, r => r.abort());
    await ctx.route(/gstatic\.com\/firebasejs\/10\.12\.2\/(firebase-[a-z-]+\.js)/, r => {
      const f = r.request().url().match(/(firebase-[a-z-]+\.js)/)[1];
      r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(SDK + f) });
    });
    await ctx.addInitScript(t => { localStorage.setItem('ledger_emulator', '1'); localStorage.setItem('ledger_theme', t); }, theme);
    const p = await ctx.newPage(); p.errs = []; p.name = name;
    p.on('pageerror', e => p.errs.push(String(e)));
    p.logs = []; p.on('console', m => { if (/home|Home/.test(m.text())) p.logs.push(m.type() + ': ' + m.text()); });
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|permission|Missing or insufficient|offline|net::ERR/i.test(m.text())) p.errs.push('console: ' + m.text()); });
    p.on('response', r => { if (r.status() === 404) p.errs.push('404 ' + r.url()); });
    p.dialogs = []; p.on('dialog', d => { p.dialogs.push(d.message()); d.accept(); });
    await acceptConfirms(p, p.dialogs);
    return p;
  }
  let lastLink = null;
  async function signIn(p, email){
    await p.goto(APP);
    await p.waitForSelector('#authEmail', { timeout: 20000 });
    await p.fill('#authEmail', email); await p.click('#authSend');
    await p.waitForSelector('#authLink', { timeout: 15000 });
    lastLink = await oobLink(email);
    await p.fill('#authLink', lastLink);
    await p.click('#authPasteForm button[type=submit]');
  }
  const until = async (p, fn, arg, t) => { try { await p.waitForFunction(fn, arg, { timeout: t || 12000 }); return true; } catch (e){ return false; } };
  const txt = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
  async function openSettings(p){
    await p.click('.tab-btn[data-view="me"]'); await p.click('[data-me-sub="focus"]');
    await p.locator('#openSettingsBtn').scrollIntoViewIfNeeded(); await p.click('#openSettingsBtn');
  }
  async function backToToday(p){ await p.click('.tab-btn[data-view="log"]'); await sleep(200); }
  async function openShare(p){ await p.locator('#shareSnapFootBtn').scrollIntoViewIfNeeded(); await p.click('#shareSnapFootBtn'); }
  async function deleteFromDay(p, dateStr, t){
    for (let i = 0; i < 7 && !(await p.$(rowSel(t))); i++){ await p.click('#dayNextBtn'); await sleep(250); }
    await editRow(p, t); await p.click('#deleteCommitBtn');
    for (let i = 0; i < 7; i++){ const back = await p.$('#dayPrevBtn'); if (!back) break; if (await p.evaluate(() => /Today/i.test(document.getElementById('topDateLabel').textContent))) break; await p.click('#dayPrevBtn'); await sleep(250); }
  }
  const rowSel = t => `#commitmentsList .commitment-item:has-text("${t}")`;
  async function completeRow(p, t){ await p.locator(rowSel(t) + ' .commitment-status-dot').scrollIntoViewIfNeeded(); await p.click(rowSel(t) + ' .commitment-status-dot'); }
  async function editRow(p, t){ await p.locator(rowSel(t) + ' .ct-text').scrollIntoViewIfNeeded(); await p.click(rowSel(t) + ' .ct-text'); await p.waitForSelector('#saveCommitBtn'); }

  const HR = 'ledger_home_requests';
  const reqByText = async t => (await all(HR)).find(r => r.text === t);
  // the Home screen: Shaun's Home tab, Abi's Home tab, Maria's app
  const SH = '#view-home', AH = '#ppHomeScreen', MH = '#hpList';
  const titles = (p, scope) => p.evaluate(s => [...document.querySelectorAll(s + ' .hs-row .commitment-title')].map(e => e.textContent), scope);
  const openRow = (p, scope, t) => p.evaluate(([s, t]) => { const e = [...document.querySelectorAll(s + ' .hs-row .commitment-title')].find(x => x.textContent === t); if (!e) return false; e.closest('.hs-row-body').click(); return true; }, [scope, t]);
  const rowHas = (p, scope, t, re) => until(p, ([s, t, re]) => [...document.querySelectorAll(s + ' .hs-row')].some(r => r.innerText.indexOf(t) > -1 && new RegExp(re, 'i').test(r.innerText)), [scope, t, re || '.']);
  const rowDone = (p, scope, t) => until(p, ([s, t]) => [...document.querySelectorAll(s + ' .hs-row.st-done')].some(r => r.innerText.indexOf(t) > -1), [scope, t], 15000);
  async function goHome(p){
    if (p === S) await p.click('.tab-btn[data-view="home"]');
    else if (p === A) await p.click('[data-pp-tab="home"]');
    await sleep(200);
  }
  async function addSelf(p, text){
    await goHome(p); await p.waitForSelector('#hsAdd'); await p.click('#hsAdd'); await p.waitForSelector('#hamSelf'); await p.click('#hamSelf');
    await p.waitForSelector('#hnText'); await p.fill('#hnText', text); await p.click('#hnSave'); await sleep(800);
  }
  async function addOne(p){ await goHome(p); await p.waitForSelector('#hsAdd'); await p.click('#hsAdd'); await p.waitForSelector('#hamOne'); await p.click('#hamOne'); }
  const chip = (p, group, label) => p.evaluate(([g, l]) => { const b = [...document.querySelectorAll(g + ' .bk-filter-chip')].find(x => x.textContent === l); if (!b) return false; b.click(); return true; }, [group, label]);
  const toast = p => p.evaluate(() => (document.querySelector('.pin-toast') || {}).textContent || '');
  async function newRequest(p, o){
    await p.waitForSelector('#hnText');
    if (o.from) check(await chip(p, '#hnFrom', o.from), 'chose Asked by ' + o.from);
    check(await chip(p, '#hnFor', o.for), 'chose For ' + o.for);
    await p.fill('#hnText', o.text);
    if (o.timing) await p.click('[data-hn-timing="' + o.timing + '"]');
    if (o.shared) await p.click('#hnShare');
    await p.click('#hnSave');
    await until(p, () => { const t = document.getElementById('hnText'); return !t || !t.closest('.sheet-backdrop.open'); }, null, 8000);
    await sleep(500);
  }
  const sx = p => p.evaluate(() => { const el = document.getElementById('partnerApp'); return Math.max(document.documentElement.scrollWidth, el && !el.hidden ? el.scrollWidth : 0) <= innerWidth + 1; });

  // H1 — Shaun sets up Home: Abi joins as an admin with it
  let S, A, M;
  S = await session('shaun');
  await signIn(S, SHAUN);
  check(await until(S, () => /Finish the quarterly plan/.test(document.querySelector('main').innerText), null, 20000), 'H1 Shaun\'s Ledger opens');
  await goHome(S);
  check(await until(S, () => !!document.getElementById('hsSetup'), null, 15000), 'H1 the Home tab, one tap away, offers "Set up Home" before Home exists');
  await S.screenshot({ path: `${shots}/${tag}-H1-home-setup.png` });
  await backToToday(S);
  await openSettings(S);
  await S.waitForSelector('#setHomeCreate', { timeout: 15000 });
  await S.screenshot({ path: `${shots}/${tag}-H1-settings-setup.png` });
  await S.click('#setHomeCreate');
  check(await until(S, () => !!document.getElementById('setHomePeople'), null, 15000), 'H1 Settings → Set up Home');
  const mem1 = await all('ledger_home_members');
  check(mem1.length === 2 && mem1.find(m => m.id === owner).role === 'admin' && mem1.find(m => m.id === abi).role === 'admin' && mem1.every(m => m.homeId === owner && m.status === 'active'),
    'H1 Shaun and Abi are at Home, both admins');
  // H2 — Shaun adds Maria (her household role was granted outside the app)
  await S.click('#setHomePeople'); await S.waitForSelector('#hpeAdd'); await S.click('#hpeAdd');
  check(await until(S, () => [...document.querySelectorAll('#haList .act-row')].some(r => /Maria/.test(r.innerText))), 'H2 Add someone lists Maria\'s household account');
  await S.evaluate(() => [...document.querySelectorAll('#haList .act-row')].find(r => /Maria/.test(r.innerText)).click());
  await S.fill('#haLabel', 'Nanny'); await S.click('#haSave');
  check(await until(S, () => /Maria/.test((document.getElementById('hpeList') || {}).innerText || '')), 'H2 Maria is at Home');
  await S.screenshot({ path: `${shots}/${tag}-H2-people.png` });
  const mm = (await all('ledger_home_members')).find(m => m.id === maria);
  check(mm && mm.role === 'member' && mm.label === 'Nanny' && mm.status === 'active' && mm.addedByUid === owner, 'H2 as a member, "Nanny", added by Shaun');
  await S.click('#sheetCloseBtn');
  // earlier Partner Sharing requests: offered once, moved by the server (tested in the push suite)
  await openSettings(S);
  check(await until(S, () => /Bring in requests with Abi/.test((document.getElementById('setHomeMigrate') || {}).textContent || '')), 'H2 Settings offers "Bring in requests with Abi" while earlier ones exist');
  await S.click('#setHomeMigrate');
  check(await until(S, () => true) && await (async () => { await sleep(800); const m = (await all('ledger_meta')).find(d => d.id === 'homeMigration'); return !!m && m.status === 'requested' && m.requestedBy === owner; })(), 'H2 tapping it asks the server to move them (ledger_meta/homeMigration, owner-only)');
  await S.click('#sheetCloseBtn'); await backToToday(S);

  // H3 — Maria signs in: Home, and nothing of Ledger
  M = await session('maria');
  await signIn(M, MARIA);
  check(await until(M, () => !document.getElementById('partnerApp').hidden && /Hi, Maria/.test(document.getElementById('partnerApp').innerText), null, 20000), 'H3 Maria\'s app: "Hi, Maria"');
  check(await until(M, () => /Nothing at Home yet/.test(document.getElementById('hpList').innerText)), 'H3 nothing at Home yet');
  check(await M.evaluate(() => { const n = document.querySelector('nav.tabbar'); return n.inert && n.getAttribute('aria-hidden') === 'true'; }), 'H3 Shaun\'s tabs stay locked away (inert) behind her app');
  const probe = await M.evaluate(async (ids) => {
    const db = firebase.firestore(), out = {};
    const tryIt = async (k, f) => { try { await f(); out[k] = 'ALLOWED'; } catch (e){ out[k] = e.code; } };
    for (const c of ['ledger_commitments', 'ledger_plans', 'ledger_sessions', 'ledger_life_context', 'ledger_meta', 'ledger_day_status', 'ledger_action_updates'])
      await tryIt(c, () => db.collection(c).get());
    await tryIt('snapshots', () => db.collection('ledger_shared_snapshots').where('ownerUid', '==', ids.owner).where('partnerUid', '==', ids.abi).get());
    await tryIt('partner requests', () => db.collection('ledger_shared_requests').where('ownerUid', '==', ids.owner).get());
    await tryIt('Shaun\'s profile', () => db.collection('ledger_users').doc(ids.owner).get());
    await tryIt('the whole Home', () => db.collection('ledger_home_requests').where('homeId', '==', ids.owner).get());
    await tryIt('add herself as admin', () => db.collection('ledger_home_members').doc(ids.maria).update({ role: 'admin' }));
    return out;
  }, { owner, abi, maria });
  check(Object.values(probe).every(v => v === 'permission-denied'), 'H3 Maria is refused every private read, Partner Sharing, the whole Home and a role change: ' + JSON.stringify(probe));
  check((await M.evaluate(() => Object.keys(localStorage).filter(k => /fallback/.test(k)))).length === 0, 'H3 her device holds no Ledger data');
  check(!/SECRET|PRIVATE-LC|quarterly/.test(await M.evaluate(() => document.documentElement.innerHTML)), 'H3 nothing private on her page');
  await M.screenshot({ path: `${shots}/${tag}-H3-maria-empty.png` });

  // H4 — Shaun asks Maria; she starts and finishes it; Shaun sees it done
  await addOne(S);
  await newRequest(S, { for: 'Maria', text: 'Bath at six', timing: 'today' });
  check(/Sent to Maria/.test(await toast(S)), 'H4 "Sent to Maria"');
  const bath = await reqByText('Bath at six');
  check(bath && bath.requesterUid === owner && bath.assigneeUid === maria && bath.createdByUid === owner && bath.visibility === 'private', 'H4 stored: from Shaun, for Maria, written by Shaun, private');
  check(await rowHas(M, MH, 'Bath at six'), 'H4 Maria sees it, today');
  check(await until(M, () => document.querySelector('[data-hs-filter="mine"] .hs-stat-n').textContent === '1'), 'H4 her summary: 1 for her');
  await M.screenshot({ path: `${shots}/${tag}-H4-maria-for-you.png` });
  await openRow(M, MH, 'Bath at six');
  check(await until(M, () => /From Shaun/.test(document.getElementById('hdKicker').textContent) && !!document.getElementById('hdStart')), 'H4 her detail: "From Shaun", Start / Done / Can\'t do');
  await M.screenshot({ path: `${shots}/${tag}-H4-maria-detail.png` });
  await M.click('#hdStart');
  check(await until(M, () => /In progress/.test(document.getElementById('hdState').textContent)), 'H4 Start → In progress');
  await M.click('#hdDone');
  check(await until(M, () => /Done/.test(document.getElementById('hdState').textContent) && /Done ✓/.test(document.getElementById('hdTimeline').innerText)), 'H4 Done → Done ✓, in its history');
  await M.fill('#rqText', 'All asleep by seven'); await M.click('#rqSend');
  check(await until(M, () => /All asleep by seven/.test(document.getElementById('hdTimeline').innerText)), 'H4 Maria adds an update');
  await M.click('#ppSheet .sheet-close');
  await backToToday(S);
  check(await until(S, () => !document.getElementById('homeTabDot').hidden), 'H4 Shaun\'s Home tab carries a dot: Maria\'s update');
  await goHome(S);
  check(await rowDone(S, SH, 'Bath at six'), 'H4 Shaun\'s Home shows it done, under Recent updates');
  check(await S.evaluate(() => [...document.querySelectorAll('#view-home .hs-sec')].some(s => /Recent updates/i.test(s.innerText) && /Bath at six/.test(s.innerText)) && ![...document.querySelectorAll('#view-home .hs-sec')].some(s => /^Today/i.test(s.innerText.trim()) && /Bath at six/.test(s.innerText))), 'H4 …as history, not in Today');
  await openRow(S, SH, 'Bath at six');
  check(await until(S, () => /All asleep by seven/.test(document.getElementById('hdTimeline').innerText) && /Started/.test(document.getElementById('hdTimeline').innerText)), 'H4 Shaun reads its history: Started, Done ✓, her update');
  await S.click('#sheetCloseBtn');
  check(await until(S, () => document.getElementById('homeTabDot').hidden), 'H4 …and once read, the dot goes');
  // H4b — done straight from the row, with Undo
  await addOne(S);
  await newRequest(S, { for: 'Maria', text: 'Fold the laundry', timing: 'today' });
  check(await rowHas(M, MH, 'Fold the laundry'), 'H4b Maria sees "Fold the laundry"');
  const tick = () => M.evaluate(() => { const r = [...document.querySelectorAll('#hpList .hs-row')].find(x => /Fold the laundry/.test(x.innerText)); r.querySelector('.commitment-status-dot').click(); });
  await tick();
  check(await until(M, () => [...document.querySelectorAll('#hpList .hs-row')].some(r => /Fold the laundry/.test(r.innerText) && r.querySelector('.commitment-status-dot.completed')) && /Undo/.test((document.querySelector('.pin-toast') || {}).textContent || '')), 'H4b one tap: it shows done at once, with Undo');
  await M.screenshot({ path: `${shots}/${tag}-H4b-maria-ticked.png` });
  await M.click('.pin-toast-act'); await sleep(5800);
  check((await reqByText('Fold the laundry')).status === 'requested', 'H4b Undo: nothing was written');
  await tick(); await sleep(6000);
  check((await reqByText('Fold the laundry')).status === 'done', 'H4b otherwise it is done once Undo has passed');
  check(await rowDone(S, SH, 'Fold the laundry') && await rowHas(S, SH, 'Fold the laundry', 'Maria completed it'), 'H4b …and Shaun sees it done: "Maria completed it"');

  // H5 — Maria asks Abi; Abi can't, and passes it to Shaun; Shaun takes it on as one Action
  A = await session('abi');
  await signIn(A, ABI);
  check(await until(A, () => !document.getElementById('partnerApp').hidden && !!document.querySelector('[data-pp-tab="home"]') && !!document.getElementById('ppHomeAll'), null, 20000), 'H5 Abi\'s portal: a Home tab, and a way into it from Today');
  check(await until(A, () => /Earlier requests/i.test(document.getElementById('partnerApp').innerText) && /Old request from before Home/.test(document.getElementById('partnerApp').innerText)), 'H5 …and her earlier requests, until they move into Home');
  await A.click('#ppHomeAll');
  check(await until(A, () => !!document.getElementById('ppHomeScreen') && document.querySelector('[data-pp-tab="home"]').classList.contains('sel') && /Hi, Abi/.test(document.getElementById('ppTitle').textContent)), 'H5 …which opens her Home tab');
  await A.screenshot({ path: `${shots}/${tag}-H5-abi-home.png` });
  await addOne(M);
  check(await until(M, () => document.getElementById('hnFromField').hidden && [...document.querySelectorAll('#hnFor .bk-filter-chip')].map(b => b.textContent).join('|') === 'Me|Abi|Shaun'), 'H5 Maria asks as herself, of Abi or Shaun (or adds her own: Me)');
  await newRequest(M, { for: 'Abi', text: 'Nappies running low' });
  check(await rowHas(A, AH, 'Nappies running low'), 'H5 Abi sees it, for her');
  await openRow(A, AH, 'Nappies running low');
  await A.waitForSelector('#hdCant'); await A.click('#hdCant');
  await A.waitForSelector('#hcReason'); await A.fill('#hcReason', 'Out until Friday'); await A.click('#hcSave');
  check(await until(A, () => /Can’t do — “Out until Friday”/.test((document.getElementById('hdState') || {}).textContent || '')), 'H5 Abi: Can\'t do, with a reason');
  check(await rowHas(M, MH, 'Nappies running low', 'Can’t do'), 'H5 Maria sees "Can\'t do"');
  await A.click('#hdPass'); await A.waitForSelector('#hpPassList .act-row');
  check(await A.evaluate(() => [...document.querySelectorAll('#hpPassList .act-row')].map(r => r.innerText.trim()).join('|') === 'Shaun'), 'H5 Pass on: to Shaun (never back to Maria, who asked)');
  await A.evaluate(() => document.querySelector('#hpPassList .act-row').click());
  check(await until(A, () => /Abi passed it to Shaun|You passed it to Shaun/.test((document.getElementById('hdTimeline') || {}).innerText || '')), 'H5 history: "You passed it to Shaun"');
  await A.click('#ppSheet .sheet-close');
  const nap = await reqByText('Nappies running low');
  check(nap.assigneeUid === owner && nap.requesterUid === maria && nap.status === 'requested' && nap.participants.sort().join() === [maria, abi, owner].sort().join(), 'H5 now Shaun\'s; Maria still asked it; Abi stays in it');
  check(await until(S, () => [...document.querySelectorAll('#inboxSection .ib-row')].some(r => /Nappies running low/.test(r.innerText) && /From Maria/i.test(r.innerText))), 'H5 Shaun\'s Inbox: "From Maria"');
  await S.screenshot({ path: `${shots}/${tag}-H5-owner-inbox.png` });
  await backToToday(S);
  await S.evaluate(t => { const r = [...document.querySelectorAll('#inboxSection .ib-row')].find(x => x.innerText.indexOf(t) > -1); const b = r.querySelector('[data-hb-today]'); b.click(); b.click(); }, 'Nappies running low');
  await sleep(1500);
  const napActs = (await all('ledger_commitments')).filter(c => c.sourceRequestId === nap.id);
  check(napActs.length === 1 && napActs[0].sourceType === 'home_request' && napActs[0].title === 'Nappies running low' && napActs[0].sourceLabel === 'Maria', 'H5 Today: exactly one Action (two taps), marked from Maria');
  check(await rowHas(M, MH, 'Nappies running low', 'Planned today'), 'H5 Maria sees "Planned today"');
  check(!/Finish the quarterly plan/.test(await M.evaluate(() => document.documentElement.innerHTML)) && (await reqByText('Nappies running low')).linkedActionId === napActs[0].id, 'H5 only the Action\'s id is shared; nothing else of Shaun\'s Ledger');
  // Shaun completes the Action → the request is done
  await S.evaluate(id => firebase.firestore().collection('ledger_commitments').doc(id).update({ status: 'completed' }), napActs[0].id);
  check(await rowDone(M, MH, 'Nappies running low'), 'H5 Shaun completes his Action → Maria sees it done');

  // H6 — what Maria can't see, and what is shared with the whole Home
  await addOne(A); await newRequest(A, { for: 'Shaun', text: 'Private between us' });
  await addOne(A); await newRequest(A, { for: 'Shaun', text: 'Tidy the playroom together', shared: true });
  check(await until(S, () => [...document.querySelectorAll('#inboxSection .ib-row')].filter(r => /Private between us|Tidy the playroom together/.test(r.innerText)).length === 2), 'H6 both reach Shaun');
  check(await rowHas(M, MH, 'Tidy the playroom together'), 'H6 Maria sees the one shared with everyone at Home');
  check(!(await titles(M, MH)).includes('Private between us'), 'H6 …but never the private one between Shaun and Abi');
  check(await until(M, () => document.querySelector('[data-hs-filter="others"] .hs-stat-n').textContent === '1'), 'H6 her "Assigned to others" counts only what she can see (1)');
  check(await until(S, () => Number(document.querySelector('#view-home [data-hs-filter="others"] .hs-stat-n').textContent) >= 0), 'H6 Shaun\'s summary renders');
  const priv = await reqByText('Private between us');
  check(await M.evaluate(async id => { try { await firebase.firestore().collection('ledger_home_requests').doc(id).get(); return 'ALLOWED'; } catch (e){ return e.code; } }, priv.id) === 'permission-denied', 'H6 a direct read of it is refused');
  await M.screenshot({ path: `${shots}/${tag}-H6-maria-shared.png` });

  // H7 — on someone's behalf: Shaun records Maria asking Abi
  await addOne(S);
  await newRequest(S, { from: 'Maria', for: 'Abi', text: 'Spare key for Saturday' });
  const key = await reqByText('Spare key for Saturday');
  check(key && key.requesterUid === maria && key.assigneeUid === abi && key.createdByUid === owner && key.participants.sort().join() === [maria, abi, owner].sort().join(), 'H7 stored: asked by Maria, for Abi, written by Shaun');
  check(await rowHas(A, AH, 'Spare key for Saturday', 'From Maria · added by Shaun'), 'H7 Abi: "From Maria · added by Shaun"');
  check(await rowHas(M, MH, 'Spare key for Saturday'), 'H7 Maria sees it, asked by her');
  await openRow(M, MH, 'Spare key for Saturday');
  check(await until(M, () => /Created by Shaun on your behalf/.test(document.getElementById('hdTimeline').innerText)), 'H7 her history: "Created by Shaun on your behalf"');
  await M.click('#ppSheet .sheet-close');
  const forged = await M.evaluate(async (ids) => {
    const db = firebase.firestore(), out = {};
    const tryIt = async (k, f) => { try { await f(); out[k] = 'ALLOWED'; } catch (e){ out[k] = e.code; } };
    const base = { homeId: ids.owner, text: 'Forged', note: null, requestedTiming: 'today', requestedDate: null, visibility: 'private', status: 'requested', plannedDate: null, linkedActionId: null, createdAt: 'x', updatedAt: 'x' };
    await tryIt('as Shaun', () => db.collection('ledger_home_requests').add(Object.assign({}, base, { requesterUid: ids.maria, assigneeUid: ids.abi, createdByUid: ids.owner, participants: [ids.maria, ids.abi, ids.owner] })));
    await tryIt('for Abi, from Shaun', () => db.collection('ledger_home_requests').add(Object.assign({}, base, { requesterUid: ids.owner, assigneeUid: ids.abi, createdByUid: ids.maria, participants: [ids.owner, ids.abi, ids.maria] })));
    await tryIt('rewrite who asked', () => db.collection('ledger_home_requests').doc(ids.key).update({ requesterUid: ids.abi }));
    return out;
  }, { owner, abi, maria, key: key.id });
  check(Object.values(forged).every(v => v === 'permission-denied'), 'H7 Maria cannot write as Shaun, ask on someone\'s behalf, or rewrite who asked: ' + JSON.stringify(forged));

  // H8 — deleting, as in Phase A: gone for everyone
  await addOne(M); await newRequest(M, { for: 'Shaun', text: 'Typo reqest' });
  check(await until(S, () => [...document.querySelectorAll('#inboxSection .ib-row')].some(r => /Typo reqest/.test(r.innerText))), 'H8 it reaches Shaun');
  await openRow(M, MH, 'Typo reqest');
  await M.waitForSelector('#hdDelBtn'); await M.click('#hdDelBtn'); await M.waitForSelector('#rqDelGo');
  check(/Delete this request\?/.test(await txt(M, '#ppSheet')) && /both people.s request lists/.test(await txt(M, '#ppSheet')), 'H8 the same confirmation as Phase A');
  await M.click('#rqDelGo');
  check(await until(M, () => /Request deleted/.test((document.querySelector('.pin-toast') || {}).textContent || '') && ![...document.querySelectorAll('#hpList .hs-row .commitment-title')].some(x => x.textContent === 'Typo reqest')), 'H8 deleted: gone from Maria\'s list');
  check(await until(S, () => ![...document.querySelectorAll('#inboxSection .ib-row')].some(r => /Typo reqest/.test(r.innerText))), 'H8 …and from Shaun\'s Inbox');
  const typo = await reqByText('Typo reqest');
  check(typo.deletedAt && typo.deletedByUid === maria, 'H8 soft-deleted, by Maria');

  // H13 — several at once: Abi pastes the day's list for Maria
  await goHome(A); await A.click('#hsAdd'); await A.waitForSelector('#hamMany'); await A.click('#hamMany');
  await A.waitForSelector('#hbText');
  check(await A.evaluate(() => [...document.querySelectorAll('#hbFor .bk-filter-chip.sel')].map(b => b.textContent).join() === 'Maria'), 'H13 for: Maria, by default (the one person who helps at home)');
  check(await A.evaluate(() => [...document.querySelectorAll('#hbWhen .bk-filter-chip.sel')].map(b => b.textContent).join() === 'Today'), 'H13 when: Today, by default');
  await A.fill('#hbText', '- Empty the dishwasher\n2. Wash the school uniform\n\n• Tidy the toy box\n[ ] Collect the parcel\n   Water the plants   \n');
  check(await A.evaluate(() => document.getElementById('hbPreview').textContent) === 'Preview 5 tasks', 'H13 five lines, blank ones ignored: "Preview 5 tasks"');
  await A.screenshot({ path: `${shots}/${tag}-H13-list.png` });
  await A.click('#hbPreview'); await A.waitForSelector('#hbpRows .hb-input');
  const rowVals = () => A.evaluate(() => [...document.querySelectorAll('#hbpRows .hb-input')].map(i => i.value));
  check((await rowVals()).join('|') === 'Empty the dishwasher|Wash the school uniform|Tidy the toy box|Collect the parcel|Water the plants', 'H13 preview: bullets, numbers and boxes gone, wording kept — ' + (await rowVals()).join('|'));
  await A.fill('#hbpRows .hb-row:nth-child(2) .hb-input', 'Wash and iron the school uniform');
  await A.click('#hbpRows .hb-row:nth-child(5) .hb-x');
  await A.click('#hbpAdd'); await A.keyboard.type('Book the plumber');
  await A.click('#hbpRows .hb-row:nth-child(5) .hb-who');
  check(await chip(A, '#hbpRows .hb-row:nth-child(5) .hb-own', 'Shaun'), 'H13 one row for Shaun instead');
  check(await A.evaluate(() => /Shaun · Today/.test(document.querySelector('#hbpRows .hb-row:nth-child(5) .hb-who').textContent) && document.getElementById('hbpSave').textContent === 'Create 5 requests'), 'H13 "Shaun · Today" on that row; "Create 5 requests"');
  await A.screenshot({ path: `${shots}/${tag}-H13-preview.png` });
  await A.evaluate(() => { const b = document.getElementById('hbpSave'); b.click(); b.click(); });   // a double tap
  check(await until(A, () => !document.getElementById('ppBackdrop').classList.contains('open'), null, 15000), 'H13 created: the sheet closes');
  check(/5 requests sent to Maria and Shaun/.test(await toast(A)), 'H13 "5 requests sent to Maria and Shaun"');
  await sleep(800);
  const listed = (await all(HR)).filter(r => ['Empty the dishwasher', 'Wash and iron the school uniform', 'Tidy the toy box', 'Collect the parcel', 'Book the plumber', 'Water the plants', 'Wash the school uniform'].includes(r.text));
  check(listed.length === 5 && new Set(listed.map(r => r.text)).size === 5, 'H13 exactly five requests, one each, despite the double tap');
  check(listed.filter(r => r.assigneeUid === maria).length === 4 && listed.find(r => r.text === 'Book the plumber').assigneeUid === owner
    && listed.every(r => r.requesterUid === abi && r.createdByUid === abi && r.requestedTiming === 'today' && r.status === 'requested' && r.visibility === 'private'),
    'H13 each its own request: four for Maria, one for Shaun, asked by Abi, today, private');
  const batches = await all('ledger_home_batches');
  check(batches.length === 1 && batches[0].requestIds.length === 5 && batches[0].createdByUid === abi, 'H13 one summary record for the list (one notification each)');
  check(await until(M, () => ['Empty the dishwasher', 'Wash and iron the school uniform', 'Tidy the toy box', 'Collect the parcel'].every(t => [...document.querySelectorAll('#hpList .hs-row .commitment-title')].some(x => x.textContent === t))), 'H13 Maria sees all four at once, today');
  check(!(await titles(M, MH)).includes('Book the plumber'), 'H13 …and not Shaun\'s');
  check(await A.evaluate(() => localStorage.getItem('ledger_home_bulk_draft') === null), 'H13 the draft is cleared once sent');
  await M.screenshot({ path: `${shots}/${tag}-H13-maria-list.png` });

  // H14 — a checklist: Maria's weekly groceries, for Abi
  await M.click('#hsAdd'); await M.waitForSelector('#hamList'); await M.click('#hamList');
  await M.waitForSelector('#hnList');
  check(await M.evaluate(() => !document.getElementById('hnListField').hidden && document.getElementById('hnListOn').getAttribute('aria-checked') === 'true'), 'H14 "Today’s plan, shopping or checklist" opens a request with its list ready');
  check(await chip(M, '#hnFor', 'Abi'), 'chose For Abi');
  await M.fill('#hnText', 'Weekly groceries'); await M.fill('#hnList', 'Milk\nEggs\nRice\nChicken');
  await M.screenshot({ path: `${shots}/${tag}-H14-new-list.png` });
  await M.click('#hnSave');
  await until(M, () => !document.getElementById('ppBackdrop').classList.contains('open'), null, 8000);
  const gro = await reqByText('Weekly groceries');
  const items = async () => (await (await fetch(`${FS}/${HR}/${gro.id}/items?pageSize=100`, { headers: ADMIN })).json()).documents.map(d => Object.assign({ id: d.name.split('/').pop() }, dec({ mapValue: { fields: d.fields } })));
  check(gro && gro.hasChecklist === true && gro.requesterUid === maria && gro.assigneeUid === abi && (await items()).length === 4 && (await items()).every(i => i.createdByUid === maria && i.done === false), 'H14 one request, four items, each added by Maria');
  check(await rowHas(M, MH, 'Weekly groceries', '0 of 4 items'), 'H14 her row: "0 of 4 items"');
  await goHome(A); await openRow(A, AH, 'Weekly groceries');
  await A.waitForSelector('#hlList .hl-row');
  const hlTexts = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s + ' .hl-text')].map(x => x.textContent), sel || '#hlList');
  check((await hlTexts(A)).join('|') === 'Milk|Eggs|Rice|Chicken', 'H14 Abi sees the list, in order');
  const tickItem = (p, t) => p.evaluate(t => { const r = [...document.querySelectorAll('.hl-row')].find(x => x.querySelector('.hl-text') && x.querySelector('.hl-text').textContent === t); r.querySelector('.commitment-status-dot').click(); }, t);
  await tickItem(A, 'Milk'); await tickItem(A, 'Eggs');
  check(await rowHas(M, MH, 'Weekly groceries', '2 of 4 items'), 'H14 Abi ticks two → Maria\'s row says "2 of 4 items", live');
  check(await until(A, () => /Ticked · 2/.test((document.getElementById('hlDoneToggle') || {}).textContent || '') && document.querySelectorAll('#hlList .hl-row').length === 2), 'H14 ticked ones fold away: "Ticked · 2"');
  // Maria adds two more from her side (a pasted pair), and rewords one
  await openRow(M, MH, 'Weekly groceries'); await M.waitForSelector('#hlAdd');
  await M.fill('#hlAdd', 'Bread\nButter'); await M.click('#hlAddBtn');
  check(await until(A, () => document.querySelectorAll('#hlList .hl-row').length === 4 && /2 of 6/.test(document.querySelector('.hl-head').textContent)), 'H14 a pasted pair becomes two items; Abi sees "2 of 6" at once');
  await M.evaluate(() => [...document.querySelectorAll('.hl-text')].find(x => x.textContent === 'Rice').click());
  await M.waitForSelector('.hl-edit'); await M.fill('.hl-edit', 'Basmati rice'); await M.keyboard.press('Enter');
  check(await until(A, () => [...document.querySelectorAll('.hl-text')].some(x => x.textContent === 'Basmati rice')), 'H14 Maria rewords "Rice" → Abi sees "Basmati rice"');
  // both tick at the same moment: neither overwrites the other
  await Promise.all([tickItem(M, 'Bread'), tickItem(A, 'Chicken')]);
  await sleep(1500);
  const its = await items();
  check(its.find(i => i.text === 'Bread').done && its.find(i => i.text === 'Bread').doneByUid === maria && its.find(i => i.text === 'Chicken').done && its.find(i => i.text === 'Chicken').doneByUid === abi, 'H14 two ticks at once, by two people: both kept, each signed by its own person');
  await A.evaluate(() => { const t = document.getElementById('hlDoneToggle'); if (t && t.getAttribute('aria-expanded') === 'false') t.click(); });
  await tickItem(A, 'Chicken'); await sleep(600);
  check(await until(A, () => [...document.querySelectorAll('#hlList .hl-text')].some(x => x.textContent === 'Chicken')), 'H14 unticking puts it back on the list');
  await A.evaluate(() => { const t = document.getElementById('hlDoneToggle'); if (t && t.getAttribute('aria-expanded') === 'true') t.click(); });
  // Abi drags "Chicken" to the top
  await A.waitForSelector('#hlList .hl-grip');
  const grip = async t => A.evaluate(t => { const r = [...document.querySelectorAll('#hlList .hl-row')].find(x => x.querySelector('.hl-text').textContent === t); const b = r.querySelector('.hl-grip').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, t);
  const g1 = await grip('Chicken'), g0 = await grip('Basmati rice');
  await A.mouse.move(g1.x, g1.y); await A.mouse.down();
  for (let i = 1; i <= 10; i++){ await A.mouse.move(g1.x, g1.y + (g0.y - g1.y - 20) * i / 10); await sleep(25); }
  await A.mouse.up(); await sleep(1200);
  check((await hlTexts(A)).join('|') === 'Chicken|Basmati rice|Butter', 'H14 drag: "Chicken" first — ' + (await hlTexts(A)).join('|'));
  check(await until(M, () => [...document.querySelectorAll('#hlList .hl-text')].map(x => x.textContent).join('|') === 'Chicken|Basmati rice|Butter'), 'H14 …and on Maria\'s phone too');
  await A.screenshot({ path: `${shots}/${tag}-H14-abi-list.png` });
  // Shaun (admin, not in it) can look but not touch
  await goHome(S);
  await S.click('[data-hs-filter="others"]'); await sleep(300);
  await openRow(S, SH, 'Weekly groceries'); await S.waitForSelector('#hlList .hl-row');
  // since 2026-10-28 an admin edits any checklist: Shaun can tick, add and reorder
  check(await S.evaluate(() => !!document.getElementById('hlAdd') && [...document.querySelectorAll('#hlList .commitment-status-dot')].every(b => !b.disabled) && !!document.querySelector('.hl-grip')), 'H14 Shaun (admin, not in it) can tick, add and reorder');
  // a bell on each item: Shaun asks to hear when "Butter" is ticked — his alone
  const bellFor = (p, t) => p.evaluate(t => { const r = [...document.querySelectorAll('#hlList .hl-row')].find(x => x.querySelector('.hl-text').textContent === t); const b = r && r.querySelector('.hl-bell'); return b ? b.getAttribute('aria-pressed') : null; }, t);
  check(await bellFor(S, 'Butter') === 'false', 'H14 each item has a quiet bell');
  await S.evaluate(() => [...document.querySelectorAll('#hlList .hl-row')].find(x => x.querySelector('.hl-text').textContent === 'Butter').querySelector('.hl-bell').click());
  check(await until(S, () => { const r = [...document.querySelectorAll('#hlList .hl-row')].find(x => x.querySelector('.hl-text').textContent === 'Butter'); return r && r.querySelector('.hl-bell').getAttribute('aria-pressed') === 'true'; }), 'H14 Shaun taps it: on');
  const butter = (await items()).find(i => i.text === 'Butter');
  let wdoc = null;
  for (let k = 0; k < 20 && !wdoc; k++){ await sleep(250); wdoc = (await all('ledger_home_watches')).find(w => w.uid === owner && w.itemId === butter.id); }
  check(wdoc && wdoc.id === owner + '_' + gro.id + '_' + butter.id && wdoc.requestId === gro.id && wdoc.homeId === owner, 'H14 stored as his own watch on that item', JSON.stringify(wdoc));
  check(await until(M, () => { const r = [...document.querySelectorAll('#hlList .hl-row')].find(x => x.querySelector('.hl-text').textContent === 'Butter'); return r && r.querySelector('.hl-bell').getAttribute('aria-pressed') === 'false'; }), 'H14 Maria\'s bell for Butter stays off — Shaun\'s choice is his');
  check(await A.evaluate(() => !document.querySelector('#hlList .hl-bell')), 'H14 Abi, who is doing the list, has no bells');
  // and the whole request: "Tell me when it's done"
  check(await until(S, () => !!document.getElementById('hdWatch') && /Tell me when it’s done/.test(document.getElementById('hdWatch').textContent)), 'H14 Shaun: "Tell me when it’s done"');
  await S.click('#hdWatch');
  check(await until(S, () => /You’ll hear when it’s done/.test(document.getElementById('hdWatch').textContent)), 'H14 …on: "You’ll hear when it’s done"');
  for (let k = 0; k < 20 && !(await all('ledger_home_watches')).some(w => w.uid === owner && w.requestId === gro.id && !w.itemId); k++) await sleep(250);
  check((await all('ledger_home_watches')).some(w => w.id === owner + '_' + gro.id + '_all'), 'H14 stored as his own watch on the request');
  await S.screenshot({ path: `${shots}/${tag}-H14-shaun-bells.png` });
  await S.click('#sheetCloseBtn'); await S.click('[data-hs-filter="others"]');
  // all ticked never completes the request; Done with some left asks first
  for (const t of ['Chicken', 'Basmati rice', 'Butter']) { await tickItem(A, t); await sleep(250); }
  await sleep(1000);
  check((await reqByText('Weekly groceries')).status === 'requested' && await A.evaluate(() => /all ticked/.test(document.querySelector('.hl-head').textContent)), 'H14 every item ticked: "all ticked", but the request is still open');
  await A.evaluate(() => { const t = document.getElementById('hlDoneToggle'); if (t && t.getAttribute('aria-expanded') === 'false') t.click(); }); await A.waitForSelector('.hl-done-list');
  await tickItem(A, 'Butter'); await sleep(600);
  const dlg = A.dialogs.length;
  await A.click('#hdDone');
  check(await until(A, () => /Done/.test(document.getElementById('hdState').textContent)) && /1 item isn.t ticked/.test(A.dialogs[dlg] || ''), 'H14 Done with one left: it asks first ("1 item isn’t ticked")');
  await sleep(800);
  const fin = await items();
  check((await reqByText('Weekly groceries')).status === 'done' && fin.find(i => i.text === 'Butter').done === false && fin.filter(i => i.done).length === 5, 'H14 …then done, leaving that item unticked; the rest keep who ticked them');
  await A.click('#ppSheet .sheet-close'); await M.click('#ppSheet .sheet-close');

  // H15 — recurring responsibilities: set up once, they come round by themselves
  await goHome(A); await A.click('#hsAdd'); await A.waitForSelector('#hamRecur'); await A.click('#hamRecur');
  await A.waitForSelector('#rcText');
  check(await A.evaluate(() => [...document.querySelectorAll('#rcMode .bk-filter-chip.sel')].map(b => b.textContent).join() === 'A named person'
    && [...document.querySelectorAll('#rcFor .bk-filter-chip.sel')].map(b => b.textContent).join() === 'Maria'
    && [...document.querySelectorAll('#rcFreq .bk-filter-chip.sel')].map(b => b.textContent).join() === 'Weekly'), 'H15 defaults: a named person (Maria), weekly');
  await A.fill('#rcText', 'School uniform washed, ironed and ready');
  check(await chip(A, '#rcDays', 'Sun'), 'H15 on Sundays');
  await A.fill('#rcList', 'Wash\nIron\nHang up');
  check(await until(A, () => /^Every Sunday · first /.test(document.getElementById('rcPreview').textContent)), 'H15 it says what it will do: "Every Sunday · first …"');
  await A.screenshot({ path: `${shots}/${tag}-H15-recurring-form.png` });
  await A.click('#rcSave');
  check(await until(A, () => !document.getElementById('ppBackdrop').classList.contains('open') && /Set up/.test((document.querySelector('.pin-toast') || {}).textContent || '')), 'H15 "Set up · first …"');
  await sleep(600);
  const tpls = await all('ledger_home_recurring');
  const uni = tpls.find(t => /School uniform/.test(t.title));
  check(uni && uni.createdByUid === abi && uni.mode === 'assigned' && uni.assigneeUid === maria && uni.schedule.freq === 'weekly' && uni.schedule.days.join() === '0'
    && uni.timezone === 'Europe/London' && uni.checklist.join('|') === 'Wash|Iron|Hang up' && uni.status === 'active' && uni.visibility === 'private', 'H15 stored once: weekly on Sunday, for Maria, with its checklist, in her timezone', JSON.stringify(uni));
  check(await until(A, () => [...document.querySelectorAll('#ppHomeScreen .rc-row')].some(r => /School uniform/.test(r.innerText) && /Every Sunday · Maria · next/.test(r.innerText))), 'H15 Abi\'s Home → Recurring: "Every Sunday · Maria · next …"');
  check(await until(M, () => [...document.querySelectorAll('#hpList .rc-row')].some(r => /School uniform/.test(r.innerText) && /Every Sunday · You/.test(r.innerText))), 'H15 Maria sees it too: "Every Sunday · You"');
  check(await until(S, () => [...document.querySelectorAll('#view-home .rc-row')].some(r => /School uniform/.test(r.innerText))), 'H15 …and Shaun, who sees all of Home');
  // pause, resume, edit the series
  await A.evaluate(() => [...document.querySelectorAll('#ppHomeScreen .rc-row')].find(r => /School uniform/.test(r.innerText)).click());
  await A.waitForSelector('#rcPause'); await A.click('#rcPause');
  const pausedUi = await until(A, () => /Paused/.test(document.getElementById('rcState').textContent));
  await sleep(400);
  const pausedDb = (await all('ledger_home_recurring')).find(t => t.id === uni.id);
  check(pausedUi && pausedDb.status === 'paused', 'H15 Pause: "Paused", and nothing new until resumed', JSON.stringify({ pausedUi, st: pausedDb.status, state: await txt(A, '#rcState'), toast: await toast(A) }));
  await A.click('#rcPause');
  check(await until(A, () => /^Next /.test(document.getElementById('rcState').textContent)), 'H15 Resume: "Next …"');
  await A.click('#rcEdit'); await A.waitForSelector('#rcText');
  await A.fill('#rcText', 'School uniform ready for Monday');
  await A.click('#rcSave');
  check(await until(A, () => /Saved — from the next one/.test((document.querySelector('.pin-toast') || {}).textContent || '')), 'H15 editing the series: "Saved — from the next one"');
  await sleep(500);
  check((await all('ledger_home_recurring')).find(t => t.id === uni.id).title === 'School uniform ready for Monday' && (await all('ledger_home_recurring')).length === 1, 'H15 …the same responsibility, changed (not a copy)');
  // Maria can see it, not change it
  await M.evaluate(() => [...document.querySelectorAll('#hpList .rc-row')].find(r => /School uniform/.test(r.innerText)).click());
  await M.waitForSelector('#rcState');
  check(await M.evaluate(() => !document.getElementById('rcEdit') && !document.getElementById('rcPause')), 'H15 Maria (assigned) sees it, but only Abi or an admin changes it');
  await M.click('#ppSheet .sheet-close');
  // anyone at Home
  await A.click('#hsAdd'); await A.waitForSelector('#hamRecur'); await A.click('#hamRecur'); await A.waitForSelector('#rcText');
  await A.fill('#rcText', 'Bins out');
  check(await chip(A, '#rcMode', 'Anyone at Home') && await chip(A, '#rcFreq', 'Daily'), 'H15 "Bins out": anyone at Home, daily');
  check(await A.evaluate(() => document.getElementById('rcShare').getAttribute('aria-checked') === 'true' && document.getElementById('rcShare').disabled), 'H15 anyone at Home is always shared');
  await A.click('#rcSave'); await until(A, () => !document.getElementById('ppBackdrop').classList.contains('open'));
  await sleep(500);
  const bins = (await all('ledger_home_recurring')).find(t => t.title === 'Bins out');
  check(bins && bins.mode === 'anyone' && bins.assigneeUid === null && bins.visibility === 'home', 'H15 stored: anyone, shared with Home, nobody named');
  // the server makes today's (here, as the server would), unclaimed
  const occId = bins.id + '_' + TODAY.replace(/-/g, '');
  const nowIso = new Date().toISOString();
  await put(`${HR}/${occId}`, { homeId: owner, text: 'Bins out', note: null, requestedTiming: 'date', requestedDate: TODAY, requestedTime: null, requesterUid: abi, assigneeUid: null, createdByUid: abi,
    participants: [abi], visibility: 'home', status: 'requested', plannedDate: null, linkedActionId: null, recurringId: bins.id, occurrenceDate: TODAY,
    createdAt: nowIso, updatedAt: nowIso, latestUpdateAt: nowIso, latestUpdateByUid: abi, latestUpdateType: 'created', readAt: {} });
  check(await until(M, (id) => [...document.querySelectorAll('#hpList .hs-row')].some(r => /Bins out/.test(r.innerText) && r.querySelector('.hs-claim') && r.querySelector('.rc-inline')), occId), 'H15 Maria: "Bins out" today, with a repeat mark and "I’ll do it"');
  await M.screenshot({ path: `${shots}/${tag}-H15-maria-claim.png` });
  await M.evaluate(() => [...document.querySelectorAll('#hpList .hs-row')].find(r => /Bins out/.test(r.innerText)).querySelector('.hs-claim').click());
  await sleep(1200);
  const claimed = (await all(HR)).find(r => r.id === occId);
  check(claimed.assigneeUid === maria && claimed.participants.includes(maria) && claimed.participants.includes(abi), 'H15 "I’ll do it": it is Maria\'s, and Abi stays in it');
  check(await until(A, () => [...document.querySelectorAll('#ppHomeScreen .hs-row')].some(r => /Bins out/.test(r.innerText) && !r.querySelector('.hs-claim') && /Maria/.test(r.innerText))), 'H15 Abi sees Maria took it (no "I’ll do it" left)');
  check(await until(M, () => [...document.querySelectorAll('#hpList .hs-row')].some(r => /Bins out/.test(r.innerText) && r.querySelector('.commitment-status-dot'))), 'H15 …and Maria can now tick it off');
  // a missed one: history, and still finishable
  const missId = uni.id + '_20261018';
  await put(`${HR}/${missId}`, { homeId: owner, text: 'School uniform washed, ironed and ready', note: null, requestedTiming: 'date', requestedDate: '2026-10-18', requesterUid: abi, assigneeUid: maria, createdByUid: abi,
    participants: [abi, maria], visibility: 'private', status: 'missed', plannedDate: null, linkedActionId: null, recurringId: uni.id, occurrenceDate: '2026-10-18',
    createdAt: nowIso, updatedAt: nowIso, latestUpdateAt: nowIso, latestUpdateByUid: abi, latestUpdateType: 'missed', readAt: {} });
  check(await until(M, () => [...document.querySelectorAll('#hpList .hs-row.st-missed')].some(r => /Missed/.test(r.innerText))), 'H15 a missed one sits in history: "Missed"');
  await M.evaluate(() => [...document.querySelectorAll('#hpList .hs-row.st-missed')][0].querySelector('.hs-row-body').click());
  await M.waitForSelector('#hdDone');
  check(/Done, late/.test(await txt(M, '#hdDone')), 'H15 …and its person can still finish it: "Done, late"');
  await M.click('#hdDone'); await sleep(1000);
  check((await all(HR)).find(r => r.id === missId).status === 'done', 'H15 done, late');
  await M.click('#ppSheet .sheet-close');
  // ending one
  await A.evaluate(() => [...document.querySelectorAll('#ppHomeScreen .rc-row')].find(r => /Bins out/.test(r.innerText)).click());
  await A.waitForSelector('#rcEnd'); await A.click('#rcEnd');
  check(await until(A, () => !document.getElementById('ppBackdrop').classList.contains('open')) && /End “Bins out”/.test(A.dialogs[A.dialogs.length - 1] || ''), 'H15 End asks first');
  await sleep(500);
  check((await all('ledger_home_recurring')).find(t => t.id === bins.id).status === 'ended' && !(await A.evaluate(() => [...document.querySelectorAll('#ppHomeScreen .rc-row')].some(r => /Bins out/.test(r.innerText)))), 'H15 ended: kept, and off the Recurring list');
  await A.screenshot({ path: `${shots}/${tag}-H15-abi-home.png`, fullPage: true });

  // H9 — following Home: Abi chooses to hear what Shaun asks Maria; nobody else changes
  await A.click('#ppNotify'); await A.waitForSelector('#ntOversight');
  check(await A.evaluate(() => document.getElementById('ntOversight').getAttribute('aria-checked') === 'false'), 'H9 Abi: "Requests between others" is off by default');
  await A.click('#ntOversight');
  check(await until(A, () => document.getElementById('ntOversight').getAttribute('aria-checked') === 'true'), 'H9 she turns it on');
  await A.screenshot({ path: `${shots}/${tag}-H9-abi-notifications.png` });
  await A.click('#ppSheet .sheet-close');
  check((await all('ledger_notification_prefs')).find(p => p.id === abi).homeOversight === true, 'H9 saved as her own choice');
  // a slow connection: her saved choices arrive late; a tap before then still counts, and is never undone
  await A.evaluate(() => {
    const proto = Object.getPrototypeOf(firebase.firestore().collection('ledger_notification_prefs').doc('x'));
    const get = proto.get;
    window.__restorePrefsGet = () => { proto.get = get; };
    proto.get = function(){ const r = get.apply(this, arguments); return /^ledger_notification_prefs\//.test(this.path) ? r.then(d => new Promise(ok => setTimeout(() => ok(d), 2000))) : r; };
  });
  await A.click('#ppNotify'); await A.waitForSelector('#ntOversight');
  await A.click('#ntOversight');
  check(await A.evaluate(() => document.getElementById('ntOversight').getAttribute('aria-checked') === 'true'), 'H9 before her choices load, a tap still works');
  await A.click('#ntOversight');
  check(await A.evaluate(() => document.getElementById('ntOversight').getAttribute('aria-checked') === 'false'), 'H9 …and a second turns it off again');
  await sleep(2600);
  check(await A.evaluate(() => document.getElementById('ntOversight').getAttribute('aria-checked') === 'false'), 'H9 …and the late-loaded "on" doesn’t undo her tap');
  check((await all('ledger_notification_prefs')).find(p => p.id === abi).homeOversight === false, 'H9 …saved as off');
  await A.click('#ntOversight');
  check(await until(A, () => document.getElementById('ntOversight').getAttribute('aria-checked') === 'true'), 'H9 she turns it back on');
  await A.evaluate(() => window.__restorePrefsGet());
  await A.click('#ppSheet .sheet-close');
  await sleep(800);
  check((await all('ledger_notification_prefs')).find(p => p.id === abi).homeOversight === true, 'H9 …saved as on');
  await M.click('#ppNotify'); await M.waitForSelector('#ntPartner');
  check(!(await M.$('#ntOversight')) && !(await M.$('#ntFocus')) && /Requests &/.test(await txt(M, '#ntPartner')), 'H9 Maria: requests & updates only (she follows nobody else\'s)');
  await M.click('#ppSheet .sheet-close');

  // H10 — removing someone ends their access at once; adding them back restores it
  await openSettings(S); await S.waitForSelector('#setHomePeople'); await S.click('#setHomePeople');
  await S.evaluate(() => [...document.querySelectorAll('#hpeList .act-row')].find(r => /Maria/.test(r.innerText)).click());
  await S.waitForSelector('#hmmRemove'); await S.click('#hmmRemove');
  check(await until(M, () => document.getElementById('authCard').getAttribute('data-state') === 'home' && /no longer at Home/.test(document.getElementById('authCard').innerText), null, 15000), 'H10 Maria removed: "You’re no longer at Home"');
  check(await M.evaluate(async id => { try { await firebase.firestore().collection('ledger_home_requests').doc(id).get(); return 'ALLOWED'; } catch (e){ return e.code; } }, bath.id) === 'permission-denied', 'H10 …and the rules refuse her own requests now');
  await S.waitForSelector('#hpeList'); await S.evaluate(() => [...document.querySelectorAll('#hpeList .act-row')].find(r => /Maria/.test(r.innerText)).click());
  await S.waitForSelector('#hmmBack'); await S.click('#hmmBack');
  check(await until(M, () => !document.getElementById('partnerApp').hidden && [...document.querySelectorAll('#hpList .hs-row')].some(r => /Bins out/.test(r.innerText)), null, 15000), 'H10 added back: her Home returns');
  await M.click('#hsFilterClear').catch(() => {});
  await M.evaluate(() => { const h = document.getElementById('hsRecentAll'); if (h) h.click(); });
  check(await until(M, () => [...document.querySelectorAll('#hpList .hs-row')].some(r => /Bath at six/.test(r.innerText))), 'H10 …with its history (All activity)');
  await M.evaluate(() => { const x = document.getElementById('hsFilterClear'); if (x) x.click(); });
  await S.click('#sheetCloseBtn');

  // H12 — someone new creates an account from the sign-in screen (no link, no Console)
  const N = await session('newbie');
  await N.goto(APP); await N.waitForSelector('#authEmail', { timeout: 20000 });
  await N.fill('#authEmail', 'newbie@example.com'); await N.fill('#authPassword', 'whatever-123'); await N.click('#authSignIn');
  check(await until(N, () => /New here\? Create an account/.test(document.getElementById('authError').textContent)), 'H12 a sign-in with no account says "New here? Create an account"');
  await N.click('#authCreateGo');
  check(await until(N, () => document.getElementById('authCard').getAttribute('data-state') === 'create' && document.getElementById('authEmail').value === 'newbie@example.com'), 'H12 Create your account, with the email carried over');
  await N.screenshot({ path: `${shots}/${tag}-H12-create.png` });
  await N.fill('#authNewPassword', 'short'); await N.click('#authCreate');
  check(/at least 8/.test(await txt(N, '#authError')), 'H12 a short password is refused');
  await N.fill('#authNewPassword', 'a-good-password-9'); await N.click('#authCreate');
  check(await until(N, () => document.getElementById('authCard').getAttribute('data-state') === 'noaccess' && /\S{20,}/.test((document.querySelector('[data-role="auth-uid"]') || {}).textContent || ''), null, 20000),
    'H12 account created: "isn’t set up for Ledger" with the Account ID to send');
  check(await N.evaluate(() => /joining someone.s Ledger or Home/.test(document.getElementById('authCard').innerText)), 'H12 …and says what to do with it');
  const newbieProbe = await N.evaluate(async () => { try { await firebase.firestore().collection('ledger_home_requests').where('homeId', '==', 'x').get(); return 'ALLOWED'; } catch (e){ return e.code; } });
  check(newbieProbe === 'permission-denied', 'H12 a new account opens nothing on its own');
  await N.context().close();
  const N2 = await session('existing');
  await N2.goto(APP); await N2.waitForSelector('#authCreateGo', { timeout: 20000 });
  await N2.click('#authCreateGo'); await N2.waitForSelector('#authNewPassword');
  await N2.fill('#authEmail', ABI); await N2.fill('#authNewPassword', 'another-pass-9'); await N2.click('#authCreate');
  check(await until(N2, () => /already an account for this email/.test(document.getElementById('authError').textContent), null, 20000), 'H12 an email that already has an account: "Sign in instead"',
    await N2.evaluate(() => JSON.stringify({ err: (document.getElementById('authError') || {}).textContent, state: document.getElementById('authCard').getAttribute('data-state'), email: (document.getElementById('authEmail') || {}).value, btn: (document.getElementById('authCreate') || {}).textContent })));
  await N2.context().close();

  // H16 — Recent updates: shown or hidden (remembered), cleared with Undo, newer ones come back
  await goHome(S); await S.click('#hsFilterClear').catch(() => {});
  await S.waitForSelector('#hsRecentToggle');
  const recentRows = p => p.evaluate(() => [...document.querySelectorAll('#hsRecentBody .hs-row')].length);
  check(await S.evaluate(() => document.getElementById('hsRecentToggle').getAttribute('aria-expanded') === 'true' && !document.getElementById('hsRecentClear').hidden) && await recentRows(S) > 0,
    'H16 Recent updates: open, with Clear all');
  const tallest = await S.evaluate(() => Math.max(...[...document.querySelectorAll('#view-home .hs-row')].map(r => r.offsetHeight)));
  check(tallest < 100, 'H16 every Home row stays compact at this width (tallest ' + tallest + 'px)');
  const n0 = await S.evaluate(() => document.querySelector('#hsRecentToggle .cz-sec-count').textContent);
  await S.click('#hsRecentToggle');
  check(await until(S, () => !document.getElementById('hsRecentBody') && document.getElementById('hsRecentToggle').getAttribute('aria-expanded') === 'false' && document.getElementById('hsRecentClear').hidden)
    && await S.evaluate(n => document.querySelector('#hsRecentToggle .cz-sec-count').textContent === n && localStorage.getItem('ledger_home_recent_open') === '0', n0),
    'H16 hidden: only its header, with its count (' + n0 + '), remembered on this device');
  await S.screenshot({ path: `${shots}/${tag}-H16-hidden.png` });
  await backToToday(S); await goHome(S);
  check(await until(S, () => !document.getElementById('hsRecentBody')), 'H16 …still hidden on coming back');
  await S.click('#hsRecentToggle'); await S.waitForSelector('#hsRecentBody');
  await S.click('#hsRecentClear');
  check(await until(S, () => /You’re up to date/.test(document.getElementById('hsRecentBody').innerText) && !document.querySelector('#hsRecentBody .hs-row')) && /updates? cleared\s*Undo/.test(await toast(S)),
    'H16 Clear all: the list empties at once — "' + (await toast(S)).replace(/\s+/g, ' ') + '"');
  await S.screenshot({ path: `${shots}/${tag}-H16-cleared.png` });
  await S.click('.pin-toast-act');
  check(await until(S, () => document.querySelectorAll('#hsRecentBody .hs-row').length > 0) && await S.evaluate(() => !localStorage.getItem('ledger_home_recent_cleared')), 'H16 Undo: they are all back, nothing kept');
  await sleep(5600);
  check(await recentRows(S) > 0, 'H16 …and stay back after the Undo time');
  await S.click('#hsRecentClear'); await sleep(5800);
  check(await S.evaluate(o => { const m = JSON.parse(localStorage.getItem('ledger_home_recent_cleared') || '{}'); return typeof m[o] === 'string'; }, owner)
    && !(await recentRows(S)), 'H16 cleared for good once Undo has passed (for Shaun, on this device)');
  await S.click('#hsRecentAll');
  check(await until(S, () => [...document.querySelectorAll('#view-home .hs-row')].some(r => /Bath at six/.test(r.innerText))), 'H16 All activity still has everything');
  await S.click('#hsFilterClear');
  // something new afterwards shows again
  const later = (await all(HR)).find(r => r.text === 'Bath at six');
  const { id: laterId, ...laterData } = later;
  await put(`${HR}/${laterId}`, Object.assign({}, laterData, { latestUpdateAt: new Date(Date.now() + 60000).toISOString(), latestUpdateType: 'comment' }));
  check(await until(S, () => [...document.querySelectorAll('#hsRecentBody .hs-row')].some(r => /Bath at six/.test(r.innerText))), 'H16 a newer update appears again after clearing');

  // H17 — anyone adds a task for themselves: their own idea, or asked in person; everyone sees it
  await M.click('#hsFilterClear').catch(() => {});
  await M.click('#hsAdd'); await M.waitForSelector('#hamSelf'); await M.click('#hamSelf');
  await M.waitForSelector('#hnText');
  check(await M.evaluate(() => document.querySelector('#ppSheet .sheet-title').textContent === 'New task'
    && [...document.querySelectorAll('#hnFor .bk-filter-chip.sel')].map(b => b.textContent).join() === 'Me'
    && [...document.querySelectorAll('#hnFrom .bk-filter-chip.sel')].map(b => b.textContent).join() === 'Me'
    && document.getElementById('hnShare').getAttribute('aria-checked') === 'true'
    && document.getElementById('hnTextLabel').textContent === 'What will you do?' && document.getElementById('hnSave').textContent === 'Add to Home'),
    'H17 Maria: Add → Something I’ll do — for Me, asked by Me, everyone at Home can see it');
  await M.screenshot({ path: `${shots}/${tag}-H17-own-form.png` });
  await M.fill('#hnText', 'Sort the toy box'); await M.click('#hnSave');
  check(await until(M, () => /Added to Home — everyone can see it/.test((document.querySelector('.pin-toast') || {}).textContent || '')), 'H17 "Added to Home — everyone can see it"');
  await sleep(600);
  const own = await reqByText('Sort the toy box');
  check(own && own.requesterUid === maria && own.assigneeUid === maria && own.createdByUid === maria && JSON.stringify(own.participants) === JSON.stringify([maria]) && own.visibility === 'home',
    'H17 stored as hers: asked by, for and written by Maria; shared with Home', JSON.stringify(own));
  check(await rowHas(A, AH, 'Sort the toy box', 'Maria’s task'), 'H17 Abi sees it: "Maria’s task"');
  check(await rowHas(S, SH, 'Sort the toy box', 'Maria’s task'), 'H17 …and Shaun');
  check(await rowHas(M, MH, 'Sort the toy box', 'Your task'), 'H17 Maria: "Your task"');
  // asked in person
  await M.click('#hsAdd'); await M.waitForSelector('#hamSelf'); await M.click('#hamSelf'); await M.waitForSelector('#hnText');
  check(await chip(M, '#hnFrom', 'Abi'), 'H17 asked by Abi (in person)');
  check(await M.evaluate(() => document.getElementById('hnTextLabel').textContent === 'What did Abi ask you to do?' && /Abi asked you in person/.test(document.getElementById('hnFromNote').textContent)),
    'H17 "What did Abi ask you to do?" — "Abi asked you in person. It shows as from Abi, added by you."');
  await M.fill('#hnText', 'Fold the washing'); await M.click('#hnSave'); await sleep(900);
  const ip = await reqByText('Fold the washing');
  check(ip && ip.requesterUid === abi && ip.assigneeUid === maria && ip.createdByUid === maria && ip.visibility === 'home', 'H17 stored as from Abi, for Maria, written by Maria', JSON.stringify(ip));
  check(await rowHas(A, AH, 'Fold the washing', 'For Maria · added by Maria'), 'H17 Abi sees "For Maria · added by Maria"');
  // her own: no "Can't do"; she ticks it off
  await openRow(M, MH, 'Sort the toy box'); await M.waitForSelector('#hdAct');
  check(await until(M, () => !document.getElementById('hdCant') && !document.getElementById('hdWithdraw') && /Edit task/.test(document.getElementById('hdOwn').textContent) && /Added by you/.test(document.getElementById('hdTimeline').innerText)),
    'H17 her own task: no "Can’t do" or Withdraw; "Edit task"; history "Added by you"');
  await M.click('#hdDone');
  check(await rowDone(A, AH, 'Sort the toy box'), 'H17 she does it → Abi sees it done');
  await M.click('#ppSheet .sheet-close').catch(() => {});
  // several at once, for herself
  await M.click('#hsAdd'); await M.waitForSelector('#hamMany'); await M.click('#hamMany'); await M.waitForSelector('#hbText');
  check(await M.evaluate(() => [...document.querySelectorAll('#hbFor .bk-filter-chip.sel')].map(b => b.textContent).join() === 'Me'), 'H17 Add several tasks: for Me, to start with');
  await M.fill('#hbText', 'Wipe the high chair\nTidy the shoes'); await M.click('#hbPreview'); await M.waitForSelector('#hbpRows .hb-input');
  check(await M.evaluate(() => document.getElementById('hbpSave').textContent === 'Add 2 tasks'), 'H17 "Add 2 tasks"');
  await M.click('#hbpSave');
  check(await until(M, () => /2 tasks added to Home/.test((document.querySelector('.pin-toast') || {}).textContent || '')), 'H17 "2 tasks added to Home"');
  await sleep(600);
  const two = (await all(HR)).filter(r => ['Wipe the high chair', 'Tidy the shoes'].includes(r.text));
  check(two.length === 2 && two.every(r => r.requesterUid === maria && r.assigneeUid === maria && r.visibility === 'home'), 'H17 both hers, shared with Home');
  // recurring, for herself
  await M.click('#hsAdd'); await M.waitForSelector('#hamRecur'); await M.click('#hamRecur'); await M.waitForSelector('#rcText');
  check(await M.evaluate(() => [...document.querySelectorAll('#rcFor .bk-filter-chip.sel')].map(b => b.textContent).join() === 'Me' && document.getElementById('rcShare').getAttribute('aria-checked') === 'true'),
    'H17 Recurring responsibility: for Me, shared, to start with');
  await M.fill('#rcText', 'Water the plants'); await M.click('#rcSave');
  check(await until(M, () => /Set up/.test((document.querySelector('.pin-toast') || {}).textContent || '')), 'H17 set up');
  await sleep(600);
  const wt = (await all('ledger_home_recurring')).find(t => t.title === 'Water the plants');
  check(wt && wt.assigneeUid === maria && wt.createdByUid === maria && wt.visibility === 'home', 'H17 a recurring one of her own, shared');
  // Shaun's own task is not news to him: it never lands in his Inbox
  await addSelf(S, 'Call the boiler man');
  check(await rowHas(A, AH, 'Call the boiler man', 'Shaun’s task'), 'H17 Shaun adds his own → Abi sees "Shaun’s task"');
  await backToToday(S);
  check(!(await S.evaluate(() => /Call the boiler man/.test(document.querySelector('main').innerText))), 'H17 …and it isn\'t in his Inbox on Today');
  await goHome(S);

  // H18 — a request's checklist travels with the Action it became: shown and ticked from Today
  {
    const rid = 'cl18', aid = 'act18', now = new Date().toISOString();
    // the items first: in the app they arrive in the same batch as the request
    let i = 0;
    for (const t of ['Carrot cake', 'Lotus cake', 'Apple tart']){
      await put(`${HR}/${rid}/items/i${i}`, { text: t, done: false, order: ++i, createdByUid: abi, createdAt: now, doneByUid: null, doneAt: null, updatedByUid: abi, updatedAt: now });
    }
    await put(`${HR}/${rid}`, { homeId: owner, text: 'Grandiose shop', note: null, requestedTiming: 'today', requestedDate: null,
      requesterUid: abi, assigneeUid: owner, createdByUid: abi, participants: [abi, owner], visibility: 'private', status: 'planned',
      plannedDate: TODAY, linkedActionId: aid, linkedByUid: owner, hasChecklist: true, createdAt: now, updatedAt: now,
      latestUpdateAt: now, latestUpdateByUid: owner, latestUpdateType: 'planned', readAt: {} });
    await put(`ledger_commitments/${aid}`, { date: TODAY, originalDate: TODAY, title: 'Grandiose shop', category: 'family', status: 'planned',
      priorityId: null, minVersion: null, disruptionReason: null, createdAt: now, sourceType: 'home_request', sourceRequestId: rid, sourceLabel: 'Abi' });
    await backToToday(S);
    check(await until(S, () => [...document.querySelectorAll('#commitmentsList .commitment-item')].some(r => /Grandiose shop/.test(r.innerText) && /0 of 3 items/.test(r.innerText)), null, 15000),
      'H18 Today: the Action from Abi\'s request shows its checklist, "0 of 3 items"');
    await editRow(S, 'Grandiose shop');
    check(await until(S, () => { const l = document.getElementById('commitList'); return !!l && ['Carrot cake', 'Lotus cake', 'Apple tart'].every(t => l.innerText.indexOf(t) > -1); }),
      'H18 the Action\'s sheet shows the request\'s checklist');
    await S.screenshot({ path: `${shots}/${tag}-H18-action-checklist.png` });
    await S.evaluate(() => { const row = [...document.querySelectorAll('#commitList .hl-row')].find(r => /Lotus cake/.test(r.innerText)); row.querySelector('.commitment-status-dot').click(); });
    let ticked = false;
    for (let k = 0; k < 20 && !ticked; k++){ await sleep(300); ticked = (await all(`${HR}/${rid}/items`)).some(x => x.text === 'Lotus cake' && x.done === true && x.doneByUid === owner); }
    check(ticked, 'H18 ticking it there ticks the same item, as Shaun');
    check((await all(`${HR}/${rid}/items`)).filter(x => x.done).length === 1, 'H18 …one item, nothing else');
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); });
    check(await until(S, () => [...document.querySelectorAll('#commitmentsList .commitment-item')].some(r => /Grandiose shop/.test(r.innerText) && /1 of 3 items/.test(r.innerText))),
      'H18 and Today\'s row follows: "1 of 3 items"');
  }

  // H19 — "Why it matters": the asker says why; the person asked sees it wherever the request goes
  {
    await addOne(A);
    await A.waitForSelector('#hnWhy');
    check(await chip(A, '#hnFor', 'Shaun'), 'chose For Shaun');
    await A.fill('#hnText', 'Book the car service');
    await A.fill('#hnWhy', 'The MOT runs out on the 3rd');
    await A.screenshot({ path: `${shots}/${tag}-H19-new-why.png` });
    await A.click('#hnSave');
    await until(A, () => !document.getElementById('ppBackdrop').classList.contains('open'), null, 8000); await sleep(600);
    const wr = await reqByText('Book the car service');
    check(wr && wr.why === 'The MOT runs out on the 3rd', 'H19 stored with the request, as Abi wrote it');
    check(!('why' in (await reqByText('Weekly groceries'))), 'H19 a request without one carries no "why" at all (older rules accept it)');
    await backToToday(S);
    check(await until(S, () => [...document.querySelectorAll('#inboxSection .ib-row')].some(r => /Book the car service/.test(r.innerText) && /Why: The MOT runs out on the 3rd/.test(r.innerText)), null, 15000),
      'H19 Shaun\'s Inbox: "Why: The MOT runs out on the 3rd"');
    await goHome(S);
    check(await openRow(S, SH, 'Book the car service'), 'H19 Shaun opens it from Home');
    check(await until(S, () => { const w = document.getElementById('hdWhy'); return !!w && !w.hidden && /Why it matters/i.test(w.innerText) && /MOT runs out on the 3rd/.test(w.innerText); }), 'H19 the request: "Why it matters", first under the title');
    await S.screenshot({ path: `${shots}/${tag}-H19-detail-why.png` });
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    // Abi rewords it while it waits
    await goHome(A);
    check(await openRow(A, AH, 'Book the car service'), 'H19 Abi opens hers');
    await A.waitForSelector('#hdEdit'); await A.click('#hdEdit'); await A.waitForSelector('#heWhy');
    check(await A.evaluate(() => document.getElementById('heWhy').value) === 'The MOT runs out on the 3rd', 'H19 editing shows the reason');
    await A.fill('#heWhy', 'The MOT runs out on the 3rd of next month'); await A.click('#heSave'); await sleep(800);
    check((await reqByText('Book the car service')).why === 'The MOT runs out on the 3rd of next month', 'H19 …and saves the new wording');
    await A.evaluate(() => { const x = document.querySelector('#ppBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    // it becomes Shaun's Action: the reason goes with it
    const aid = 'act19', now = new Date().toISOString();
    await put(`ledger_commitments/${aid}`, { date: TODAY, originalDate: TODAY, title: 'Book the car service', category: 'family', status: 'planned',
      priorityId: null, minVersion: null, disruptionReason: null, createdAt: now, sourceType: 'home_request', sourceRequestId: wr.id, sourceLabel: 'Abi' });
    await backToToday(S);
    await until(S, () => [...document.querySelectorAll('#commitmentsList .commitment-item')].some(r => /Book the car service/.test(r.innerText)), null, 15000);
    await editRow(S, 'Book the car service');
    check(await until(S, () => { const w = document.getElementById('commitWhy'); return !!w && /MOT runs out on the 3rd of next month/.test(w.innerText); }), 'H19 the Action\'s sheet shows why it matters');
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    // several at once: one reason for all of them
    await goHome(A); await A.click('#hsAdd'); await A.waitForSelector('#hamMany'); await A.click('#hamMany');
    await A.waitForSelector('#hbWhy');
    await A.fill('#hbText', 'Make up the spare bed\nBuy flowers');
    await A.fill('#hbWhy', 'The in-laws arrive on Friday');
    await A.click('#hbPreview'); await A.waitForSelector('#hbpSave'); await A.click('#hbpSave');
    await until(A, () => !document.getElementById('ppBackdrop').classList.contains('open'), null, 15000); await sleep(800);
    const both = (await all(HR)).filter(r => ['Make up the spare bed', 'Buy flowers'].includes(r.text));
    check(both.length === 2 && both.every(r => r.why === 'The in-laws arrive on Friday'), 'H19 several at once: each carries the one reason');
    // recurring: the template keeps it (the server copies it onto each one)
    await goHome(A); await A.click('#hsAdd'); await A.waitForSelector('#hamRecur'); await A.click('#hamRecur');
    await A.waitForSelector('#rcWhy');
    await A.fill('#rcText', 'Recycling out'); await A.fill('#rcWhy', 'Collection is at 7am');
    await A.click('#rcSave'); await sleep(1000);
    const rt = (await all('ledger_home_recurring')).find(t => t.title === 'Recycling out');
    check(rt && rt.why === 'Collection is at 7am', 'H19 recurring: the template keeps why it matters');
    check(!('why' in (await all('ledger_home_recurring')).find(t => /School uniform/.test(t.title))), 'H19 …one set up without a reason has none');
  }

  // H20 — ongoing tasks: bigger than a day, with steps for different people
  {
    const OG = 'ledger_home_ongoing';
    const sheetOpen = (p, sel) => until(p, (sel) => { const e = document.querySelector(sel); return !!e && !!e.closest('.sheet-backdrop.open'); }, sel);
    const stepTitles = p => p.evaluate(() => [...document.querySelectorAll('#ogSteps .og-step .commitment-title')].map(e => e.textContent));
    // only admins start one
    await M.click('#hsAdd'); await M.waitForSelector('#hamOne');
    check(!(await M.$('#hamOngoing')), 'H20 Maria (not an admin) has no "Ongoing task" to add');
    await M.evaluate(() => { const x = document.querySelector('#ppBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    // Shaun starts one
    await goHome(S); await S.click('#hsAdd'); await S.waitForSelector('#hamOngoing'); await S.click('#hamOngoing');
    await S.waitForSelector('#ogText');
    await S.fill('#ogText', 'Kitchen refit'); await S.fill('#ogWhyIn', 'Before the baby arrives in March');
    await S.click('#ogSave');
    check(await sheetOpen(S, '#ogSteps'), 'H20 started: its sheet opens, ready for steps');
    check(await S.evaluate(() => /No steps yet/.test(document.getElementById('ogState').textContent) && /Before the baby/.test(document.getElementById('ogWhy').textContent)), 'H20 "No steps yet", and why it matters');
    // steps for himself, no date — two at once
    await S.click('#ogAdd'); await S.waitForSelector('#ogsText');
    await S.fill('#ogsText', 'Get three quotes\nChoose the worktop');
    check(await S.evaluate(() => document.getElementById('ogsSave').textContent) === 'Add 2 steps', 'H20 "Add 2 steps"');
    check(await S.evaluate(() => [...document.querySelectorAll('#ogsFor .bk-filter-chip.sel')].map(b => b.textContent).join() === 'Me' && [...document.querySelectorAll('#ogsWhen .bk-filter-chip.sel')].map(b => b.textContent).join() === 'No date'), 'H20 for Me, no date, to start with');
    await S.screenshot({ path: `${shots}/${tag}-H20-add-steps.png` });
    await S.click('#ogsSave');
    check(await until(S, () => [...document.querySelectorAll('#ogSteps .og-step')].length === 2), 'H20 two steps in the sheet');
    // and one for Maria, today
    await S.click('#ogAdd'); await S.waitForSelector('#ogsText');
    await S.fill('#ogsText', 'Empty the kitchen cupboards');
    check(await chip(S, '#ogsFor', 'Maria'), 'H20 for Maria'); check(await chip(S, '#ogsWhen', 'Today'), 'H20 today');
    await S.click('#ogsSave');
    check(await until(S, () => [...document.querySelectorAll('#ogSteps .og-step')].length === 3), 'H20 three steps');
    await sleep(500);
    const og = (await all(OG)).find(o => o.title === 'Kitchen refit');
    const steps = (await all(HR)).filter(r => og && r.ongoingId === og.id);
    check(og && og.createdByUid === owner && og.status === 'active' && og.why === 'Before the baby arrives in March' && og.participants.includes(maria) && og.stepOrder.length === 3,
      'H20 stored once: Shaun\'s, active, Maria among its people, three steps in order', JSON.stringify(og));
    check(steps.length === 3 && steps.every(r => r.requesterUid === owner && r.createdByUid === owner && r.status === 'requested')
      && steps.filter(r => r.assigneeUid === owner && r.requestedTiming === 'none').length === 2 && steps.find(r => r.assigneeUid === maria).requestedTiming === 'today',
      'H20 each step an ordinary request: two Shaun\'s (no date), Maria\'s today');
    check(JSON.stringify(await stepTitles(S)) === JSON.stringify(['Get three quotes', 'Choose the worktop', 'Empty the kitchen cupboards']), 'H20 in the order they were added');
    await S.screenshot({ path: `${shots}/${tag}-H20-ongoing-sheet.png` });
    // drag the last one to the top
    const box = async (sel) => S.evaluate((sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, sel);
    const from = await box('#ogSteps .og-step:nth-child(3) .hl-grip'), to = await box('#ogSteps .og-step:nth-child(1)');
    await S.mouse.move(from.x, from.y); await S.mouse.down(); await S.mouse.move(from.x, from.y - 20, { steps: 3 }); await S.mouse.move(from.x, to.y - 12, { steps: 8 }); await S.mouse.up();
    let reordered = false;
    for (let k = 0; k < 20 && !reordered; k++){ await sleep(250); const o = (await all(OG)).find(o => o.id === og.id); reordered = o.stepOrder[0] === steps.find(r => r.assigneeUid === maria).id; }
    check(reordered, 'H20 an admin drags a step to the top: the order is kept');
    check(await until(S, () => document.querySelector('#ogSteps .og-step .commitment-title').textContent === 'Empty the kitchen cupboards'), 'H20 …and the sheet shows it');
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    // Home: an Ongoing section; undated steps aren't in Upcoming; nothing new in the Inbox
    check(await until(S, () => [...document.querySelectorAll('#view-home .og-row')].some(r => /Kitchen refit/.test(r.innerText) && /0 of 3 steps · with you, Maria · next today/.test(r.innerText))),
      'H20 Shaun\'s Home → Ongoing: "0 of 3 steps · with you, Maria · next today"');
    check(!(await titles(S, SH)).includes('Get three quotes'), 'H20 an undated step waits in its task, not in Upcoming');
    await S.screenshot({ path: `${shots}/${tag}-H20-home.png`, fullPage: true });
    // Maria: her step, with what it's part of; not Shaun's private steps
    check(await until(M, () => [...document.querySelectorAll('#hpList .hs-row')].some(r => /Empty the kitchen cupboards/.test(r.innerText) && /Kitchen refit/.test(r.innerText)), null, 15000), 'H20 Maria: her step today, saying it\'s part of Kitchen refit');
    check(await until(M, () => [...document.querySelectorAll('#hpList .og-row')].some(r => /Kitchen refit/.test(r.innerText) && /1 for you · next today/.test(r.innerText))), 'H20 …and the task in her Ongoing: "1 for you · next today" (only her part)');
    await M.evaluate(() => [...document.querySelectorAll('#hpList .og-row')].find(r => /Kitchen refit/.test(r.innerText)).click());
    check(await sheetOpen(M, '#ogSteps'), 'H20 she opens it');
    check(JSON.stringify(await stepTitles(M)) === JSON.stringify(['Empty the kitchen cupboards']) && !(await M.$('#ogAdd')) && /Before the baby/.test(await M.evaluate(() => document.getElementById('ogWhy').textContent)),
      'H20 …her step only, why it matters, and no Add steps (not an admin)');
    check(await M.evaluate(() => document.getElementById('ogState').textContent === 'Your part · 0 of 1 done' && document.getElementById('ogStepsHead').textContent === 'Your steps'), 'H20 …said as her part: "Your part · 0 of 1 done"');
    await M.screenshot({ path: `${shots}/${tag}-H20-maria.png` });
    // she finishes hers from there
    await M.evaluate(() => document.querySelector('#ogSteps .og-step .commitment-status-dot').click());
    let mDone = false;
    for (let k = 0; k < 40 && !mDone; k++){ await sleep(300); mDone = (await reqByText('Empty the kitchen cupboards')).status === 'done'; }
    check(mDone, 'H20 Maria ticks her step: done');
    await M.evaluate(() => { const x = document.querySelector('#ppBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    check(await until(S, () => [...document.querySelectorAll('#view-home .og-row')].some(r => /Kitchen refit/.test(r.innerText) && /1 of 3 steps/.test(r.innerText)), null, 15000), 'H20 Shaun sees "1 of 3 steps"');
    // Shaun puts a step on his day: the ordinary Today, and the Action says what it's part of
    await S.evaluate(() => [...document.querySelectorAll('#view-home .og-row')].find(r => /Kitchen refit/.test(r.innerText)).click());
    await sheetOpen(S, '#ogSteps');
    await S.evaluate(() => [...document.querySelectorAll('#ogSteps .og-step .hs-row-body')].find(b => /Get three quotes/.test(b.innerText)).click());
    check(await until(S, () => { const p = document.getElementById('hdPartOf'); return !!p && /Kitchen refit/.test(p.innerText) && /1 of 3 steps/.test(p.innerText); }), 'H20 the step\'s sheet: "Part of Kitchen refit · 1 of 3 steps"');
    await S.click('#hdToday');
    let act = null;
    for (let k = 0; k < 30 && !act; k++){ await sleep(300); act = (await all('ledger_commitments')).find(c => c.title === 'Get three quotes'); }
    check(act && act.sourceType === 'home_request' && act.date === TODAY, 'H20 Today → an Action on today, from the step');
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    await backToToday(S);
    await until(S, () => [...document.querySelectorAll('#commitmentsList .commitment-item')].some(r => /Get three quotes/.test(r.innerText)), null, 15000);
    await editRow(S, 'Get three quotes');
    check(await until(S, () => /part of Kitchen refit/.test((document.getElementById('commitSourceNote') || {}).textContent || '')), 'H20 the Action\'s sheet: "From Shaun · part of Kitchen refit"');
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    // Move to Ongoing: something Abi asked, sitting in Shaun's Inbox
    await addOne(A); await A.waitForSelector('#hnText');
    check(await chip(A, '#hnFor', 'Shaun'), 'chose For Shaun');
    await A.fill('#hnText', 'Sort out the garden'); await A.fill('#hnWhy', 'So the kids can play out in spring');
    await A.click('#hnSave'); await until(A, () => !document.getElementById('ppBackdrop').classList.contains('open'), null, 8000); await sleep(600);
    check(await until(S, () => [...document.querySelectorAll('#inboxSection .ib-row')].some(r => /Sort out the garden/.test(r.innerText)), null, 15000), 'H20 Abi\'s request in Shaun\'s Inbox');
    await S.evaluate(() => [...document.querySelectorAll('#inboxSection .ib-row')].find(r => /Sort out the garden/.test(r.innerText)).querySelector('.ib-body, button, [data-hb-open]').click());
    if (!(await until(S, () => !!document.getElementById('hdOngoing'), null, 4000))){ await goHome(S); await openRow(S, SH, 'Sort out the garden'); }
    check(await until(S, () => !!document.getElementById('hdOngoing')), 'H20 its sheet offers "Move to Ongoing"');
    await S.click('#hdOngoing'); await S.waitForSelector('#ogText');
    check(await S.evaluate(() => document.getElementById('ogText').value === 'Sort out the garden' && document.getElementById('ogWhyIn').value === 'So the kids can play out in spring' && /becomes its first step, with no date of its own/.test(document.getElementById('ogFromNote').textContent) && /still Abi’s request/.test(document.getElementById('ogFromNote').textContent)),
      'H20 prefilled from the request; "becomes its first step, with no date of its own … still Abi\'s request"');
    await S.screenshot({ path: `${shots}/${tag}-H20-move.png` });
    await S.click('#ogSave');
    check(await sheetOpen(S, '#ogSteps'), 'H20 moved: the new ongoing task opens');
    check(JSON.stringify(await stepTitles(S)) === JSON.stringify(['Sort out the garden']), 'H20 …with the request as its first step');
    await sleep(500);
    const garden = (await all(OG)).find(o => o.title === 'Sort out the garden'), greq = await reqByText('Sort out the garden');
    check(greq.requestedTiming === 'none' && !greq.requestedDate, 'H20 moved: the request has no date of its own now (its steps carry the dates)', JSON.stringify({ t: greq.requestedTiming, d: greq.requestedDate }));
    check(garden && greq.ongoingId === garden.id && garden.fromRequestId === greq.id && garden.participants.includes(abi) && greq.requesterUid === abi && greq.status === 'requested',
      'H20 stored: the request filed under it, still Abi\'s and waiting; Abi among its people');
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    await backToToday(S);
    check(await until(S, () => ![...document.querySelectorAll('#inboxSection .ib-row')].some(r => /Sort out the garden/.test(r.innerText))), 'H20 it leaves the Inbox — it lives in Ongoing now');
    await goHome(A);
    check(await until(A, () => [...document.querySelectorAll('#ppHomeScreen .og-row')].some(r => /Sort out the garden/.test(r.innerText))), 'H20 Abi sees it in Ongoing');
    // finishing: by hand, asking first while steps are open
    await goHome(S);
    await S.evaluate(() => [...document.querySelectorAll('#view-home .og-row')].find(r => /Kitchen refit/.test(r.innerText)).click());
    await sheetOpen(S, '#ogFinish');
    const dl = S.dialogs.length;
    await S.click('#ogFinish');
    check(await until(S, () => /Finished/.test(document.getElementById('ogState').textContent)) && /2 steps are still open/.test(S.dialogs[dl] || ''), 'H20 Mark finished asks first ("2 steps are still open")');
    await sleep(400);
    check((await all(OG)).find(o => o.id === og.id).status === 'done', 'H20 stored as finished');
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    check(await until(S, () => !![...document.querySelectorAll('#view-home .og-row')].every(r => !/Kitchen refit/.test(r.innerText)) && /Finished · 1/.test((document.getElementById('ogDoneToggle') || {}).textContent || '')), 'H20 it moves under "Finished · 1"');
    check(S.errs.length === 0, 'H20 no page errors (Shaun)', S.errs.join(' | '));
  }

  // H21 — an admin corrects any open request (a typo, a date, or no date); the history says so
  {
    await goHome(S);
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); });
    check(await openRow(S, SH, 'Book the car service'), 'H21 Shaun opens what Abi asked him');
    check(await until(S, () => !!document.getElementById('hdEdit')), 'H21 an admin may edit it, though Abi wrote it');
    await S.click('#hdEdit'); await S.waitForSelector('#heText');
    check(await S.evaluate(() => [...document.querySelectorAll('#heTiming .bk-filter-chip')].map(b => b.textContent).join('|') === 'Today|This week|Choose date|No date'), 'H21 When: Today, This week, Choose date, No date');
    await S.fill('#heText', 'Book the car service at Halfords');
    await S.click('[data-he-timing="none"]');
    await S.screenshot({ path: `${shots}/${tag}-H21-edit.png` });
    await S.click('#heSave');
    let ed = null;
    for (let k = 0; k < 20 && !(ed && ed.text === 'Book the car service at Halfords'); k++){ await sleep(300); ed = await reqByText('Book the car service at Halfords'); }
    check(ed && ed.requestedTiming === 'none' && !ed.requestedDate && ed.latestUpdateType === 'edited' && ed.latestUpdateByUid === owner, 'H21 saved: new wording, no date, "edited" by Shaun');
    const ents = ed ? await all(`${HR}/${ed.id}/updates`) : [];
    check(ents.some(e => e.type === 'edited' && e.actorUid === owner && e.metadata && e.metadata.fromText === 'Book the car service'), 'H21 its history keeps what it said before');
    check(await until(S, () => /You edited it — it said “Book the car service”/.test((document.getElementById('hdTimeline') || {}).innerText || '')), 'H21 the timeline: "You edited it — it said “Book the car service”"');
    // a request on his day: off his day, and no date
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    await addOne(A); await A.waitForSelector('#hnText');
    check(await chip(A, '#hnFor', 'Shaun'), 'chose For Shaun');
    await A.fill('#hnText', 'Order the school photos'); await A.click('#hnSave');
    await until(A, () => !document.getElementById('ppBackdrop').classList.contains('open'), null, 8000); await sleep(600);
    await goHome(S);
    check(await openRow(S, SH, 'Order the school photos'), 'H21 Shaun opens Abi\'s new one');
    await S.waitForSelector('#hdToday'); await S.click('#hdToday');
    let photos = null;
    for (let k = 0; k < 30 && !(photos && photos.linkedActionId); k++){ await sleep(300); photos = await reqByText('Order the school photos'); }
    check(photos && photos.status === 'planned' && !!photos.linkedActionId, 'H21 planned on his day (an Action)');
    await until(S, () => !!document.getElementById('hdEdit'));
    await S.click('#hdEdit'); await S.waitForSelector('#heOffDay');
    check(await S.evaluate(() => /On your day: /.test(document.getElementById('heOnDay').textContent)), 'H21 the edit says it\'s on his day');
    await S.click('#heOffDay'); await S.click('[data-he-timing="none"]'); await S.click('#heSave');
    let back = null;
    for (let k = 0; k < 40 && !(back && back.status === 'requested' && !back.linkedActionId); k++){ await sleep(300); back = await reqByText('Order the school photos'); }
    check(back && back.status === 'requested' && !back.linkedActionId && back.requestedTiming === 'none', 'H21 "Take it off my day": the request waits again, with no date', JSON.stringify(back && { s: back.status, a: back.linkedActionId, t: back.requestedTiming }));
    check(!(await all('ledger_commitments')).some(c => c.id === photos.linkedActionId), 'H21 …and its Action has gone from his day');
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    // one on his day is still ticked from Home: through its Action, so the two agree (2026-11-02)
    await addOne(A); await A.waitForSelector('#hnText');
    await chip(A, '#hnFor', 'Shaun');
    await A.fill('#hnText', 'Collect the dry cleaning'); await A.click('#hnSave');
    await until(A, () => !document.getElementById('ppBackdrop').classList.contains('open'), null, 8000); await sleep(600);
    await goHome(S);
    check(await openRow(S, SH, 'Collect the dry cleaning'), 'H21b Shaun opens it');
    await S.waitForSelector('#hdToday'); await S.click('#hdToday');
    let dc = null;
    for (let k = 0; k < 30 && !(dc && dc.linkedActionId); k++){ await sleep(300); dc = await reqByText('Collect the dry cleaning'); }
    check(await until(S, () => !!document.getElementById('hdDone')), 'H21b on his day, its sheet still offers Done');
    await S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(400);
    await goHome(S);
    const ticked = await S.evaluate(() => {
      const row = [...document.querySelectorAll('#view-home .hs-row')].find(r => /Collect the dry cleaning/.test(r.innerText));
      const dot = row && row.querySelector('button.commitment-status-dot');
      if (dot) dot.click();
      return !!dot;
    });
    check(ticked, 'H21b the Home row has a circle to tick');
    let dcDone = null, dcAct = null;
    for (let k = 0; k < 40 && !(dcDone && dcDone.status === 'done' && dcAct && dcAct.status === 'completed'); k++){
      await sleep(300); dcDone = await reqByText('Collect the dry cleaning'); dcAct = dcDone && (await all('ledger_commitments')).find(c => c.id === dcDone.linkedActionId);
    }
    check(dcAct && dcAct.status === 'completed' && dcDone.status === 'done', 'H21b ticking it completes his Action, and the request is done', JSON.stringify({ a: dcAct && dcAct.status, r: dcDone && dcDone.status }));
    // Magda (not an admin) edits only what she wrote
    check(await openRow(M, MH, 'Wash and iron the school uniform'), 'H21 Magda opens what Abi asked her');
    await sleep(500);
    check(!(await M.$('#hdEdit')), 'H21 …and has no Edit: she didn\'t write it, and isn\'t an admin');
    await M.evaluate(() => { const x = document.querySelector('#ppBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    check(S.errs.length === 0, 'H21 no page errors (Shaun)', S.errs.join(' | '));
  }

  // H22 — passing a step to yourself; an ongoing task's updates; waiting on someone, with a chase date
  {
    const OG = 'ledger_home_ongoing';
    const sheetOpen = (p, sel) => until(p, (sel) => { const e = document.querySelector(sel); return !!e && !!e.closest('.sheet-backdrop.open'); }, sel);
    const closeS = () => S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); });
    const openGarden = async () => { await goHome(S); await S.evaluate(() => [...document.querySelectorAll('#view-home .og-row')].find(r => /Sort out the garden/.test(r.innerText)).click()); return sheetOpen(S, '#ogSteps'); };
    const garden = (await all(OG)).find(o => o.title === 'Sort out the garden');
    // a step Shaun wrote for Abi; he takes it on himself
    check(await openGarden(), 'H22 Shaun opens Sort out the garden');
    await S.click('#ogAdd'); await S.waitForSelector('#ogsText');
    await S.fill('#ogsText', 'Call the landscaper'); check(await chip(S, '#ogsFor', 'Abi'), 'H22 a step for Abi');
    await S.click('#ogsSave');
    check(await until(S, () => [...document.querySelectorAll('#ogSteps .og-step')].some(r => /Call the landscaper/.test(r.innerText))), 'H22 …in the task');
    await S.evaluate(() => [...document.querySelectorAll('#ogSteps .og-step .hs-row-body')].find(b => /Call the landscaper/.test(b.innerText)).click());
    await until(S, () => !!document.getElementById('hdPass')); await S.click('#hdPass');
    check(await until(S, () => { const r = [...document.querySelectorAll('#hpPassList .act-label')].map(e => e.textContent); return r[0] === 'Me' && r.indexOf('Abi') === -1; }),
      'H22 Pass it on offers Me first (he asked for it, so only he may take it back), never Abi again');
    await S.screenshot({ path: `${shots}/${tag}-H22-pass-me.png` });
    await S.evaluate(() => [...document.querySelectorAll('#hpPassList .act-row')].find(b => b.textContent === 'Me' || /Me/.test(b.innerText)).click());
    let land = null;
    for (let k = 0; k < 30 && !(land && land.assigneeUid === owner); k++){ await sleep(300); land = await reqByText('Call the landscaper'); }
    check(land && land.assigneeUid === owner && land.requesterUid === owner && land.status === 'requested', 'H22 stored: his now, still waiting to be done');
    check(await until(S, () => /You took it on from Abi/.test((document.getElementById('hdTimeline') || {}).innerText || '') && !!document.getElementById('hdToday')),
      'H22 its history: "You took it on from Abi"; Today is offered');
    await closeS(); await sleep(300);
    // waiting on someone, chase today
    check(await openGarden(), 'H22 back to the task');
    check(await until(S, () => !!document.getElementById('ogWaitBtn')), 'H22 an admin has "Waiting on…"');
    await S.click('#ogWaitBtn'); await S.waitForSelector('#owOn');
    await S.fill('#owOn', 'Tara at NAS'); check(await chip(S, '#owWhen', 'Today'), 'H22 chase today');
    await S.fill('#owNote', 'Sent the email on Monday');
    await S.screenshot({ path: `${shots}/${tag}-H22-waiting-form.png` });
    await S.click('#owSave');
    check(await sheetOpen(S, '.og-wait'), 'H22 the task shows what it\'s waiting on');
    check(await S.evaluate(() => /Tara at NAS/.test(document.querySelector('.og-wait-on').textContent) && /Since today · chase today/.test(document.querySelector('.og-wait-m').textContent) && document.querySelector('.og-wait').classList.contains('due') && !document.getElementById('ogWaitBtn')),
      'H22 "Waiting on Tara at NAS · Since today · chase today", marked due');
    await sleep(500);
    let g = (await all(OG)).find(o => o.id === garden.id);
    check(g.waiting && g.waiting.on === 'Tara at NAS' && g.waiting.since === TODAY && g.waiting.chaseBy === TODAY && g.waiting.byUid === owner && g.latestUpdateType === 'waiting',
      'H22 stored on the task: who, since, chase, by Shaun', JSON.stringify(g.waiting));
    let ents = await all(`${OG}/${garden.id}/updates`);
    check(ents.some(e => e.type === 'waiting' && e.actorUid === owner && e.text === 'Sent the email on Monday' && e.metadata.on === 'Tara at NAS'), 'H22 …and in its updates, with the note');
    check(await until(S, () => /Waiting on Tara at NAS · chase today/.test(document.getElementById('ogTimeline').innerText) && /Sent the email on Monday/.test(document.getElementById('ogTimeline').innerText)),
      'H22 its Updates: "Waiting on Tara at NAS · chase today" and the note');
    // an update
    await S.fill('#rqText', 'Two quotes are in'); await S.click('#rqSend');
    check(await until(S, () => /Two quotes are in/.test(document.getElementById('ogTimeline').innerText)), 'H22 Shaun adds an update');
    await S.screenshot({ path: `${shots}/${tag}-H22-ongoing.png`, fullPage: true });
    // chase today → an Action on his day
    await S.click('#ogChase');
    let chase = null;
    for (let k = 0; k < 20 && !chase; k++){ await sleep(300); chase = (await all('ledger_commitments')).find(c => c.title === 'Chase Tara at NAS — Sort out the garden'); }
    check(chase && chase.date === TODAY && chase.status === 'planned', 'H22 Chase today → "Chase Tara at NAS — Sort out the garden" on today');
    await S.click('#ogChase'); await sleep(500);
    check((await all('ledger_commitments')).filter(c => c.title === 'Chase Tara at NAS — Sort out the garden').length === 1, 'H22 …once');
    await closeS(); await sleep(300);
    // Home: due in Today, and the task row says so
    check(await until(S, () => [...document.querySelectorAll('#view-home .og-chase-row')].some(r => /Chase Tara at NAS/.test(r.innerText) && /Sort out the garden/.test(r.innerText))), 'H22 Home → Today: "Chase Tara at NAS · Sort out the garden"');
    check(await until(S, () => [...document.querySelectorAll('#view-home .og-sec .og-row')].some(r => /Sort out the garden/.test(r.innerText) && /Waiting on Tara at NAS · chase today/.test(r.innerText) && r.classList.contains('og-due'))),
      'H22 …and in Ongoing: "Waiting on Tara at NAS · chase today"');
    await S.screenshot({ path: `${shots}/${tag}-H22-home.png`, fullPage: true });
    // Abi (admin, on the task) sees it all and adds an update
    await goHome(A);
    await until(A, () => [...document.querySelectorAll('#ppHomeScreen .og-row')].some(r => /Sort out the garden/.test(r.innerText)), null, 15000);
    await A.evaluate(() => [...document.querySelectorAll('#ppHomeScreen .og-sec .og-row')].find(r => /Sort out the garden/.test(r.innerText)).click());
    check(await sheetOpen(A, '.og-wait'), 'H22 Abi sees it\'s waiting on Tara');
    check(await until(A, () => /Two quotes are in/.test(document.getElementById('ogTimeline').innerText) && /Shaun/.test(document.getElementById('ogTimeline').innerText) && /Waiting on Tara/.test(document.getElementById('ogTimeline').innerText)), 'H22 …and Shaun\'s updates');
    check(!(await A.$('#ogChase')), 'H22 "Chase today" is only on Shaun\'s day, not in Abi\'s portal');
    await A.fill('#rqText', 'I can call her tomorrow'); await A.click('#rqSend');
    check(await until(S, () => true) && await (async () => { for (let k = 0; k < 20; k++){ await sleep(300); g = (await all(OG)).find(o => o.id === garden.id); if (g.latestUpdateText === 'I can call her tomorrow') return true; } return false; })(),
      'H22 Abi\'s update reaches the task');
    await A.evaluate(() => { const x = document.querySelector('#ppBackdrop.open .sheet-close'); if (x) x.click(); }); await sleep(300);
    // they replied
    check(await openGarden(), 'H22 Shaun opens it again');
    check(await until(S, () => /I can call her tomorrow/.test(document.getElementById('ogTimeline').innerText)), 'H22 Abi\'s update is there');
    await S.click('#ogWaitDone');
    check(await until(S, () => !document.querySelector('#ogWait .og-wait') && !!document.getElementById('ogWaitBtn')), 'H22 They replied → no longer waiting; "Waiting on…" is back');
    check(await until(S, () => /No longer waiting on Tara at NAS/.test(document.getElementById('ogTimeline').innerText)), 'H22 its Updates say so');
    await sleep(400);
    g = (await all(OG)).find(o => o.id === garden.id);
    check(g.waiting === null && g.latestUpdateType === 'waiting_cleared', 'H22 stored: waiting cleared');
    await closeS(); await sleep(300);
    check(await until(S, () => ![...document.querySelectorAll('#view-home .og-chase-row')].length), 'H22 …and it leaves Today');
    // a notification's link opens the task
    await S.goto(APP + '?home=og-' + garden.id);
    check(await until(S, () => { const e = document.getElementById('ogSteps'); return !!e && !!e.closest('.sheet-backdrop.open') && /Sort out the garden/.test(document.getElementById('ogTitle').textContent); }, null, 25000),
      'H22 ?home=og-<id> (a notification) opens the ongoing task');
    await closeS(); await sleep(300);
    check(S.errs.length === 0 && A.errs.length === 0, 'H22 no page errors', S.errs.concat(A.errs).join(' | '));
  }

  // H23 — the title opens the edit; an admin ticks off a request between two others
  {
    const closeS = () => S.evaluate(() => { const x = document.querySelector('#sheetBackdrop.open .sheet-close'); if (x) x.click(); });
    await goHome(S); await closeS(); await sleep(300);
    const T = 'Wash and iron the school uniform';
    if (!(await openRow(S, SH, T))){ await S.click('[data-hs-filter="others"]'); await sleep(300); await openRow(S, SH, T); }
    check(await until(S, () => { const t = document.getElementById('hdTitle'); return !!t && t.classList.contains('rq-title-edit'); }), 'H23 Shaun opens Abi → Maria: its title can be tapped to edit');
    check(await S.evaluate(() => { const a = document.getElementById('hdShareWrap'), u = document.querySelector('#sheetBackdrop .rq-upd-title'); return !!a && !!u && (a.compareDocumentPosition(u) & Node.DOCUMENT_POSITION_FOLLOWING) > 0; }),
      'H23 who sees it comes before the Updates, so the update field ends the sheet');
    await S.click('#hdTitle'); await S.waitForSelector('#heText');
    await S.fill('#heText', 'Wash and iron the school uniform (both sets)'); await S.click('#heSave');
    let ren = null;
    for (let k = 0; k < 20 && !ren; k++){ await sleep(300); ren = await reqByText('Wash and iron the school uniform (both sets)'); }
    check(ren && ren.latestUpdateType === 'edited' && ren.assigneeUid === maria, 'H23 renamed by Shaun (admin): stored, history says edited');
    check(await until(S, () => !!document.getElementById('hdAdminDone')), 'H23 Shaun (admin, not doing it) has "Mark done"');
    await S.screenshot({ path: `${shots}/${tag}-H23-admin-done.png` });
    await S.click('#hdAdminDone');
    let dn = null;
    for (let k = 0; k < 20 && !(dn && dn.status === 'done'); k++){ await sleep(300); dn = await reqByText('Wash and iron the school uniform (both sets)'); }
    check(dn && dn.status === 'done' && dn.latestUpdateByUid === owner, 'H23 Mark done: stored done, by Shaun');
    const ents = await all(`${HR}/${dn.id}/updates`);
    check(ents.some(e => e.type === 'status' && e.actorUid === owner && e.metadata && e.metadata.status === 'done' && e.metadata.forUid === maria), 'H23 its history: done by Shaun, for Maria');
    check(await until(S, () => /You marked it done for Maria/.test((document.getElementById('hdTimeline') || {}).innerText || '')), 'H23 the timeline: "You marked it done for Maria ✓"',
      await S.evaluate(() => ((document.getElementById('hdTimeline') || {}).innerText || 'no timeline') + ' || open: ' + document.getElementById('sheetBackdrop').classList.contains('open')) + ' || logs: ' + S.logs.slice(-6).join(' / ') + ' || entries: ' + JSON.stringify((await all(`${HR}/${dn.id}/updates`)).map(e => e.type)));
    check(await until(M, () => [...document.querySelectorAll('#hpList .hs-row')].every(r => !/both sets/.test(r.innerText)) || [...document.querySelectorAll('#hpList .hs-row.done')].some(r => /both sets/.test(r.innerText))), 'H23 Maria sees it done');
    await until(S, () => !!document.getElementById('hdAdminReopen')); await S.click('#hdAdminReopen');
    let ro = null;
    for (let k = 0; k < 20 && !(ro && ro.status === 'requested'); k++){ await sleep(300); ro = await reqByText('Wash and iron the school uniform (both sets)'); }
    check(ro && ro.status === 'requested', 'H23 …and Reopen puts it back');
    await closeS(); await sleep(300);
    // an ongoing task's title opens its edit too
    await goHome(S);
    await S.evaluate(() => [...document.querySelectorAll('#view-home .og-row')].find(r => /Sort out the garden/.test(r.innerText)).click());
    await until(S, () => { const t = document.getElementById('ogTitle'); return !!t && t.classList.contains('rq-title-edit'); });
    check(await S.evaluate(() => document.getElementById('ogEdit').textContent === 'Edit task'), 'H23 the ongoing task says "Edit task"');
    await S.click('#ogTitle'); await S.waitForSelector('#ogText');
    await S.fill('#ogText', 'Sort out the garden before spring'); await S.click('#ogSave');
    let gt = null;
    for (let k = 0; k < 20 && !gt; k++){ await sleep(300); gt = (await all('ledger_home_ongoing')).find(o => o.title === 'Sort out the garden before spring'); }
    check(!!gt, 'H23 tapping the ongoing task\'s title renames it');
    await closeS(); await sleep(300);
    check(S.errs.length === 0, 'H23 no page errors', S.errs.join(' | '));
  }

  // H24 (2026-10-29) — a star on an item; what's left of a day's list to tomorrow; photos
  {
    const closeAny = p => p.evaluate(() => { const x = document.querySelector('.sheet-backdrop.open .sheet-close, #ppBackdrop.open .sheet-close'); if (x) x.click(); });
    const pad = n => String(n).padStart(2, '0'), dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const tmw = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return dstr(d); })();
    const itemsOf = async id => ((await (await fetch(`${FS}/${HR}/${id}/items?pageSize=100`, { headers: ADMIN })).json()).documents || []).map(d => Object.assign({ id: d.name.split('/').pop() }, dec({ mapValue: { fields: d.fields } })));
    const photosOf = async id => ((await (await fetch(`${FS}/${HR}/${id}/photos?pageSize=10`, { headers: ADMIN })).json()).documents || []).map(d => Object.assign({ id: d.name.split('/').pop() }, dec({ mapValue: { fields: d.fields } })));
    await goHome(M);
    await M.click('#hsAdd'); await M.waitForSelector('#hamList'); await M.click('#hamList'); await M.waitForSelector('#hnList');
    check(await chip(M, '#hnFor', 'Abi'), 'H24 Maria writes Abi a day\'s list');
    await M.fill('#hnText', 'Daily jobs'); await M.fill('#hnList', 'Hoover upstairs\nIron tops\nWater plants');
    await M.click('#hnSave');
    await until(M, () => !document.querySelector('.sheet-backdrop.open, #ppBackdrop.open'), null, 8000);
    const dj = await reqByText('Daily jobs');
    await goHome(A); await openRow(A, AH, 'Daily jobs'); await A.waitForSelector('#hlList .hl-row');
    const texts = () => A.evaluate(() => [...document.querySelectorAll('#hlList .hl-text')].map(x => x.textContent).join('|'));
    check(await A.evaluate(() => document.querySelectorAll('#hlList .hl-star').length === 3), 'H24 each open item has a star');
    await A.evaluate(() => [...document.querySelectorAll('#hlList .hl-row')].find(r => r.querySelector('.hl-text').textContent === 'Iron tops').querySelector('.hl-star').click());
    check(await until(A, () => [...document.querySelectorAll('#hlList .hl-text')].map(x => x.textContent).join('|') === 'Iron tops|Hoover upstairs|Water plants'
        && document.querySelector('#hlList .hl-row .hl-star').classList.contains('on')), 'H24 starred: gold, and first on the list — ' + await texts());
    // the row answers at once; the write follows — wait for it rather than read once
    let starredStored = false;
    for (let k = 0; k < 20 && !starredStored; k++){ starredStored = ((await itemsOf(dj.id)).find(i => i.text === 'Iron tops') || {}).starred === true; if (!starredStored) await sleep(300); }
    check(starredStored, 'H24 stored on the item');
    // the status, as a badge
    check(await A.evaluate(() => { const s = document.getElementById('hdState'); return s.classList.contains('st-requested') && getComputedStyle(s).borderRadius === '14px'; }), 'H24 the request\'s status is a badge');
    // photos: Abi adds one; Maria sees it; only Abi (or an admin) removes it
    check(await until(A, () => !!document.querySelector('#hdPhotos .ph-add')), 'H24 a request has "Add photo"');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDKgCjAAAEQ9BgK6x8b8AAAAAElFTkSuQmCC', 'base64');
    const [chooser] = await Promise.all([A.waitForEvent('filechooser'), A.click('#hdPhotos .ph-add')]);
    await chooser.setFiles({ name: 'list.png', mimeType: 'image/png', buffer: png });
    check(await until(A, () => document.querySelectorAll('#hdPhotos .ph-thumb').length === 1, null, 10000), 'H24 Abi\'s photo shows on the request');
    let ph = [];
    for (let k = 0; k < 20 && !ph.length; k++){ await sleep(300); ph = await photosOf(dj.id); }
    check(ph.length === 1 && ph[0].byUid === abi && ph[0].mediaType === 'image/jpeg' && /^\/9j\//.test(ph[0].data), 'H24 stored as a JPEG on the request, added by Abi', ph.length);
    await goHome(M); await openRow(M, MH, 'Daily jobs');
    check(await until(M, () => document.querySelectorAll('#hdPhotos .ph-thumb').length === 1, null, 8000), 'H24 Maria (who asked) sees it');
    await M.click('#hdPhotos .ph-thumb'); await M.waitForSelector('#photoView');
    check(await M.evaluate(() => /Added by Abi/.test(document.querySelector('.pv-who').textContent) && !document.querySelector('.pv-del')), 'H24 full screen, "Added by Abi" — and Maria can\'t delete it');
    await M.click('.pv-close'); await closeAny(M);
    await A.click('#hdPhotos .ph-thumb'); await A.waitForSelector('.pv-del');
    await A.click('.pv-del'); check(await A.evaluate(() => /Tap again/.test(document.querySelector('.pv-del').textContent)), 'H24 Delete asks twice');
    await A.click('.pv-del');
    check(await until(A, () => !document.querySelector('#hdPhotos .ph-thumb')), 'H24 Abi removes her own photo');
    // Abi ticks one; what's left goes to tomorrow
    await A.evaluate(() => [...document.querySelectorAll('#hlList .hl-row')].find(r => r.querySelector('.hl-text').textContent === 'Hoover upstairs').querySelector('.commitment-status-dot').click());
    check(await until(A, () => /Move what’s left \(2\) to tomorrow/.test((document.getElementById('hlMoveLeft') || {}).textContent || '')), 'H24 "Move what’s left (2) to tomorrow"');
    await A.click('#hlMoveLeft');
    let next = null;
    for (let k = 0; k < 30 && !next; k++){ await sleep(300); next = (await all(HR)).find(r => r.text === 'Daily jobs' && r.id !== dj.id); }
    let moved = [];
    for (let k = 0; k < 20 && moved.length < 2 && next; k++){ moved = await itemsOf(next.id); if (moved.length < 2) await sleep(300); }
    check(next && next.requestedTiming === 'date' && next.requestedDate === tmw && next.requesterUid === maria && next.assigneeUid === abi && next.hasChecklist === true,
      'H24 tomorrow\'s list: from Maria, for Abi, dated tomorrow', JSON.stringify(next && { t: next.requestedTiming, d: next.requestedDate }));
    check(moved.map(i => i.text).sort().join('|') === 'Iron tops|Water plants' && moved.find(i => i.text === 'Iron tops').starred === true && moved.every(i => !i.done),
      'H24 …with the two left (the star kept)', moved.map(i => i.text).join('|'));
    const left = await itemsOf(dj.id);
    check(left.length === 1 && left[0].text === 'Hoover upstairs' && left[0].done, 'H24 today\'s list keeps only what was done');
    check(await until(A, () => /Moved to tomorrow: /.test(document.getElementById('hdTimeline').innerText)), 'H24 its Updates say what went where');
    await A.screenshot({ path: `${shots}/${tag}-H24-moved.png` });
    await closeAny(A); await sleep(300);
    check(A.errs.length === 0 && M.errs.length === 0, 'H24 no page errors', A.errs.concat(M.errs).join(' | ').slice(0, 400));
  }

  // H25 (2026-10-30) — daily tasks: one list a day for Maria, tasks that repeat, moved on by hand
  {
    const closeAny = p => p.evaluate(() => { const x = document.querySelector('.sheet-backdrop.open .sheet-close, #ppBackdrop.open .sheet-close'); if (x) x.click(); });
    const pad = n => String(n).padStart(2, '0'), dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const today = dstr(new Date()), tmw = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return dstr(d); })();
    const lid = (uid, d) => 'D' + uid + d.replace(/-/g, '');
    const itemsOf = async id => ((await (await fetch(`${FS}/${HR}/${id}/items?pageSize=100`, { headers: ADMIN })).json()).documents || []).map(d => Object.assign({ id: d.name.split('/').pop() }, dec({ mapValue: { fields: d.fields } })));
    const getDoc = async path => { const r = await fetch(`${FS}/${path}`, { headers: ADMIN }); if (!r.ok) return null; const j = await r.json(); return dec({ mapValue: { fields: j.fields || {} } }); };
    // Abi switches them on for Maria
    await goHome(A); await A.click('#hsAdd'); await A.waitForSelector('#hamDaily'); await A.click('#hamDaily');
    await A.waitForSelector('#dsWho');
    check(await chip(A, '#dsWho', 'Maria'), 'H25 Abi: Add → Daily tasks → for Maria');
    await A.click('#dsSave');
    check(await until(A, () => !!document.getElementById('dlTitle') && document.getElementById('dlTitle').textContent === 'Maria' && /Today/.test(document.getElementById('dlDay').textContent), null, 10000),
      'H25 …and Maria’s day opens: "Today"');
    let cfg = null;
    for (let k = 0; k < 20 && !cfg; k++){ await sleep(250); cfg = await getDoc('ledger_home_daily/' + maria); }
    check(cfg && cfg.status === 'active' && cfg.uid === maria && cfg.notifyTime === '08:00' && cfg.createdByUid === abi && typeof cfg.timezone === 'string', 'H25 stored: on, a morning message at 8', cfg);
    // Abi adds two for today: the day's list is made with them
    await A.fill('#dlAdd', 'Hoover upstairs\nIron the tops'); await A.click('#dlAddBtn');
    check(await until(A, () => document.querySelectorAll('#dlList .hl-row').length === 2, null, 10000), 'H25 two tasks on today’s list');
    // the screen shows the rows from the device's copy first; the server's follows
    let tl = null;
    for (let k = 0; k < 20 && !(tl && tl.kind); k++){ tl = await getDoc(`${HR}/${lid(maria, today)}`); if (!(tl && tl.kind)) await sleep(250); }
    check(tl && tl.kind === 'daily' && tl.dailyUid === maria && tl.dailyDate === today && tl.assigneeUid === maria && tl.createdByUid === abi, 'H25 today’s list: one request, kind daily, Maria’s, from Abi', tl && { k: tl.kind, d: tl.dailyDate });
    // a repeating task, every day
    await A.click('#dlAddRep'); await A.waitForSelector('#drText');
    await A.fill('#drText', 'Water the plants'); await A.click('#drSave');
    check(await until(A, () => [...document.querySelectorAll('.dl-rep')].some(r => /Water the plants/.test(r.innerText) && /Every day/.test(r.innerText)), null, 10000), 'H25 a repeating task: "Water the plants · Every day"');
    await A.click('#dlNext');
    check(await until(A, () => /Tomorrow/.test(document.getElementById('dlDay').textContent) && /Water the plants/.test(document.getElementById('dlComing').innerText) && /added that morning/i.test(document.getElementById('dlComing').innerText)),
      'H25 tomorrow shows it coming: "Added that morning"');
    await A.screenshot({ path: `${shots}/${tag}-H25-abi-tomorrow.png` });
    await closeAny(A); await sleep(300);
    // Maria: her own list at the top of Home
    await goHome(M);
    check(await until(M, () => { const r = document.querySelector('.dl-row'); return !!r && /Your tasks/.test(r.innerText) && /0 of 2 done/.test(r.innerText); }, null, 10000), 'H25 Maria’s Home: "Your tasks · Today · 0 of 2 done"');
    check(await M.evaluate(() => ![...document.querySelectorAll('.hs-row:not(.dl-row) .commitment-title')].some(x => x.textContent === 'Daily tasks')), 'H25 the day’s list is never among the requests');
    await M.screenshot({ path: `${shots}/${tag}-H25-maria-home.png`, fullPage: true });
    await M.click('.dl-row'); await M.waitForSelector('#dlList .hl-row');
    check(await until(M, () => !document.getElementById('dlAddRep') && !document.querySelector('[data-dl-time]') && [...document.querySelectorAll('.dl-rep')].length === 1),
      'H25 she sees what repeats, but only an admin changes it');
    await M.evaluate(() => [...document.querySelectorAll('#dlList .hl-row')].find(r => r.querySelector('.hl-text').textContent === 'Hoover upstairs').querySelector('.commitment-status-dot').click());
    // her own task, for today
    await M.fill('#hlAdd', 'Buy nappies'); await M.click('#hlAddBtn');
    check(await until(M, () => [...document.querySelectorAll('#dlList .hl-text')].some(x => x.textContent === 'Buy nappies')), 'H25 Maria adds her own task');
    // the afternoon: what's left moves on, into tomorrow's one list
    check(await until(M, () => /Move what’s left \(2\) to tomorrow/.test((document.getElementById('hlMoveLeft') || {}).textContent || '')), 'H25 "Move what’s left (2) to tomorrow"');
    await M.screenshot({ path: `${shots}/${tag}-H25-maria-today.png` });
    await M.click('#hlMoveLeft');
    let moved = [];
    for (let k = 0; k < 30 && moved.length < 2; k++){ await sleep(300); moved = await itemsOf(lid(maria, tmw)); }
    check(moved.map(x => x.text).sort().join('|') === 'Buy nappies|Iron the tops' && moved.every(x => x.carriedFrom === today && !x.done), 'H25 tomorrow’s list has them, "from" today', moved.map(x => x.text + ':' + x.carriedFrom));
    const left = await itemsOf(lid(maria, today));
    check(left.length === 1 && left[0].text === 'Hoover upstairs' && left[0].done, 'H25 today keeps what was done');
    await M.click('#dlNext');
    check(await until(M, () => [...document.querySelectorAll('#dlList .hl-meta')].filter(x => /From yesterday|From /.test(x.textContent)).length === 2 && /Water the plants/.test(document.getElementById('dlComing').innerText)),
      'H25 tomorrow: the two say where they came from; the plants are still to come');
    await closeAny(M); await sleep(300);
    // Shaun (admin) sees Maria's, and Abi turns the morning message off
    await goHome(S);
    check(await until(S, () => [...document.querySelectorAll('.dl-row')].some(r => /Maria/.test(r.innerText) && /Today/.test(r.innerText)), null, 10000), 'H25 Shaun sees Maria’s daily tasks');
    await goHome(A); await A.click('.dl-row'); await A.waitForSelector('[data-dl-time="off"]');
    await A.click('[data-dl-time="off"]');
    for (let k = 0; k < 20; k++){ await sleep(250); cfg = await getDoc('ledger_home_daily/' + maria); if (cfg && cfg.notifyTime == null) break; }
    check(cfg && cfg.notifyTime == null && cfg.status === 'active' && cfg.createdByUid === abi, 'H25 the morning message off; nothing else changes', cfg);
    await closeAny(A); await sleep(300);
    check(A.errs.length === 0 && M.errs.length === 0 && S.errs.length === 0, 'H25 no page errors', A.errs.concat(M.errs, S.errs).join(' | ').slice(0, 400));
  }

  // H26 (2026-10-30) — Ask Claude at Home: Abi plans the week; Home only; applied as her
  {
    const closeAny = p => p.evaluate(() => { const x = document.querySelector('.sheet-backdrop.open .sheet-close, #ppBackdrop.open .sheet-close'); if (x) x.click(); });
    const pad = n => String(n).padStart(2, '0'), dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const tmw = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return dstr(d); })();
    const lid = (uid, d) => 'D' + uid + d.replace(/-/g, '');
    const itemsOf = async id => ((await (await fetch(`${FS}/${HR}/${id}/items?pageSize=100`, { headers: ADMIN })).json()).documents || []).map(d => Object.assign({ id: d.name.split('/').pop() }, dec({ mapValue: { fields: d.fields } })));
    const reps = async uid => ((await (await fetch(`${FS}/ledger_home_daily/${uid}/repeats?pageSize=50`, { headers: ADMIN })).json()).documents || []).map(d => dec({ mapValue: { fields: d.fields } }));
    const gro = await reqByText('Weekly groceries');
    const asked = [];
    await A.route(/cloudfunctions\.net\/assistant|127\.0\.0\.1:5001\/.*\/assistant/, async (r) => {
      asked.push({ auth: !!r.request().headers()['authorization'], body: JSON.parse(r.request().postData() || '{}') });
      await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ threadId: 'thr1', reply: 'Here is Maria’s week.', proposal: { id: 'prop1', summary: 'Maria’s week', changes: [
        { n: 1, kind: 'daily_add', uid: maria, name: 'Maria', date: tmw, tasks: ['Mop the kitchen', 'Change the sheets'] },
        { n: 2, kind: 'daily_repeat_add', uid: maria, name: 'Maria', text: 'Bins out', schedule: { freq: 'weekdays', days: [2], startDate: tmw }, starred: false },
        { n: 3, kind: 'home_request', assigneeUid: owner, name: 'Shaun', text: 'Pick up the dry cleaning', date: tmw, items: ['Shirts'] },
        { n: 4, kind: 'checklist_add', requestId: gro.id, before: { text: 'Weekly groceries' }, items: ['Oat milk'] }
      ] } }) });
    });
    await goHome(A);
    check(await until(A, () => !!document.getElementById('hsClaude')), 'H26 Abi (a Home admin) has "Plan" on her Home');
    await goHome(M);
    check(await M.evaluate(() => !document.getElementById('hsClaude')), 'H26 Maria (not an admin) has none');
    await goHome(S);
    check(await S.evaluate(() => !document.getElementById('hsClaude')), 'H26 Shaun has his own (the +), not this one');
    await A.click('#hsClaude'); await A.waitForSelector('#acInput');
    check(await A.evaluate(() => /Plan with Claude/.test(document.querySelector('#ppSheet .sheet-title').textContent)), 'H26 "Plan with Claude" opens in her own sheet');
    await A.fill('#acInput', 'Plan Maria’s week'); await A.click('#acSend');
    check(await until(A, () => document.querySelectorAll('.ac-change').length === 4, null, 10000), 'H26 the proposal: four changes to review');
    check(asked.length === 1 && asked[0].auth && asked[0].body.message === 'Plan Maria’s week', 'H26 her request goes signed in as her', asked[0] && asked[0].body);
    const rows = await A.evaluate(() => [...document.querySelectorAll('.ac-change')].map(r => r.innerText.replace(/\n/g, ' | ')));
    check(/Add to Maria’s/.test(rows[0]) && /Mop the kitchen/.test(rows[0]) && /Repeat Bins out/.test(rows[1]) && /Tue/.test(rows[1]) && /Ask Pick up the dry cleaning/.test(rows[2]) && /For Shaun/.test(rows[2]) && /Add to Weekly groceries/.test(rows[3]),
      'H26 each in words: added to Maria’s day, a repeat on Tue, a request for Shaun, an item on a list', rows.join(' || '));
    await A.screenshot({ path: `${shots}/${tag}-H26-abi-proposal.png` });
    await A.click('[data-ac="apply"]');
    let day = [], rp = [], dc = null, gi = [];
    for (let k = 0; k < 30; k++){
      await sleep(300);
      day = await itemsOf(lid(maria, tmw)); rp = await reps(maria); dc = (await all(HR)).find(r => r.text === 'Pick up the dry cleaning'); gi = await itemsOf(gro.id);
      if (day.some(x => x.text === 'Mop the kitchen') && rp.some(x => x.text === 'Bins out') && dc && gi.some(x => x.text === 'Oat milk')) break;
    }
    check(day.some(x => x.text === 'Mop the kitchen' && x.createdByUid === abi) && day.some(x => x.text === 'Change the sheets'), 'H26 applied: on Maria’s list for tomorrow, added by Abi');
    check(rp.some(x => x.text === 'Bins out' && x.createdByUid === abi && x.schedule.freq === 'weekdays'), 'H26 …a repeating task, hers');
    check(dc && dc.requesterUid === abi && dc.assigneeUid === owner && dc.requestedDate === tmw && dc.hasChecklist, 'H26 …a request to Shaun for tomorrow, from Abi');
    check(gi.some(x => x.text === 'Oat milk' && x.createdByUid === abi), 'H26 …and the item on the groceries list');
    // Undo puts it all back
    await A.click('[data-ac="undo"]');
    for (let k = 0; k < 30; k++){
      await sleep(300);
      day = await itemsOf(lid(maria, tmw)); rp = await reps(maria); dc = (await all(HR)).find(r => r.text === 'Pick up the dry cleaning'); gi = await itemsOf(gro.id);
      if (!day.some(x => x.text === 'Mop the kitchen') && !rp.some(x => x.text === 'Bins out') && dc && dc.deletedAt && !gi.some(x => x.text === 'Oat milk')) break;
    }
    check(!day.some(x => x.text === 'Mop the kitchen') && !rp.some(x => x.text === 'Bins out') && dc && dc.deletedAt && !gi.some(x => x.text === 'Oat milk'), 'H26 Undo takes each back off');
    await closeAny(A); await sleep(300);
    check(A.errs.length === 0, 'H26 no page errors', A.errs.join(' | ').slice(0, 400));
  }

  // H27 (2026-11-03) — standing lists: Abi pins "Food shopping"; Maria adds and ticks; Shaun
  // clears what's ticked and unpins it. The counts are one slim row of chips.
  {
    const closeAny = p => p.evaluate(() => { const x = document.querySelector('.sheet-backdrop.open .sheet-close, #ppBackdrop.open .sheet-close'); if (x) x.click(); });
    const itemsOf = async id => ((await (await fetch(`${FS}/${HR}/${id}/items?pageSize=100`, { headers: ADMIN })).json()).documents || []).map(d => Object.assign({ id: d.name.split('/').pop() }, dec({ mapValue: { fields: d.fields } })));
    const card = (p, scope, t) => p.evaluate(([s, t]) => { const c = [...document.querySelectorAll(s + ' .hs-pin.pin-list')].find(x => x.querySelector('.hs-pin-t').textContent === t); return c ? c.innerText.replace(/\n/g, ' | ') : null; }, [scope, t]);
    await goHome(A); await A.waitForSelector('#hsAdd'); await A.click('#hsAdd');
    check(await until(A, () => !!document.getElementById('hamPinList')), 'H27 Abi (admin): Add → "A list for everyone"');
    await A.click('#hamPinList'); await A.waitForSelector('#lnName');
    await A.fill('#lnName', 'Food shopping'); await A.fill('#lnItems', 'Milk\nEggs');
    await A.click('#lnSave');
    let L = null;
    for (let k = 0; k < 30 && !L; k++){ await sleep(250); L = (await all(HR)).find(r => r.kind === 'list' && r.text === 'Food shopping'); }
    check(L && /^L/.test(L.id) && L.pinned === true && L.visibility === 'home' && L.createdByUid === abi && L.requestedTiming === 'none', 'H27 one list: pinned, shared with the whole Home, Abi\'s', L);
    check(await until(A, () => /Milk/.test((document.getElementById('lsList') || {}).innerText || '') && document.getElementById('lsKicker').textContent === 'Pinned list'), 'H27 it opens on her phone, Milk and Eggs on it');
    await closeAny(A); await sleep(300);
    // Maria: it's at the top of her Home; she adds and ticks
    await goHome(M);
    check(await until(M, ([s]) => { const c = [...document.querySelectorAll(s + ' .hs-pin.pin-list')].find(x => /Food shopping/.test(x.innerText)); return c && /2 items/.test(c.innerText) && /Milk, Eggs/.test(c.innerText); }, [MH], 12000),
      'H27 Maria sees it pinned at the top: "2 items", "Milk, Eggs"', await card(M, MH, 'Food shopping'));
    await M.evaluate(([s]) => [...document.querySelectorAll(s + ' .hs-pin.pin-list')].find(x => /Food shopping/.test(x.innerText)).click(), [MH]);
    await M.waitForSelector('#hlAdd');
    await M.fill('#hlAdd', 'Bread'); await M.click('#hlAddBtn');
    check(await until(M, () => [...document.querySelectorAll('#lsList .hl-text')].some(x => x.textContent === 'Bread')), 'H27 Maria adds Bread');
    await M.evaluate(() => [...document.querySelectorAll('#lsList .hl-row')].find(r => /Milk/.test(r.innerText)).querySelector('.commitment-status-dot').click());
    let its = [];
    for (let k = 0; k < 30; k++){ await sleep(250); its = await itemsOf(L.id); if (its.some(x => x.text === 'Milk' && x.done)) break; }
    check(its.some(x => x.text === 'Bread' && x.createdByUid === maria) && its.some(x => x.text === 'Milk' && x.done && x.doneByUid === maria), 'H27 …and ticks Milk, as herself', its.map(x => x.text + (x.done ? '✓' : '')));
    check(await M.evaluate(() => !document.getElementById('lsPin') && !document.getElementById('lsRemove')), 'H27 she can\'t pin, rename or remove it');
    await closeAny(M); await sleep(300);
    // Shaun: the chips, the card, clearing what's ticked, unpinning
    await goHome(S);
    check(await until(S, ([s]) => { const c = [...document.querySelectorAll(s + ' .hs-pin.pin-list')].find(x => /Food shopping/.test(x.innerText)); return c && /2 items/.test(c.innerText) && /Eggs, Bread/.test(c.innerText); }, [SH], 12000),
      'H27 Shaun\'s Home: Food shopping pinned, 2 items still to get', await card(S, SH, 'Food shopping'));
    check(await S.evaluate(([s]) => { const sum = document.querySelector(s + ' .hs-top .hs-sum'), pins = document.querySelector(s + ' .hs-pins');
      return !!sum && sum.querySelectorAll('.hs-stat').length >= 2 && !!pins && (pins.compareDocumentPosition(sum) & Node.DOCUMENT_POSITION_FOLLOWING) && sum.getBoundingClientRect().height < 44 && sum.scrollWidth <= sum.clientWidth + 1; }, [SH]),
      'H27 the counts are one slim row of chips, under the pinned lists');
    await S.screenshot({ path: `${shots}/${tag}-H27-shaun-home.png` });
    await S.evaluate(([s]) => [...document.querySelectorAll(s + ' .hs-pin.pin-list')].find(x => /Food shopping/.test(x.innerText)).click(), [SH]);
    check(await until(S, () => /Clear the ticked item/.test((document.getElementById('hlClearTicked') || {}).textContent || '')), 'H27 "Clear the ticked item"');
    check(await S.evaluate(() => !!document.getElementById('lsPin') && !document.getElementById('lsRemove')), 'H27 Shaun (an admin) pins and renames; only Abi, who made it, removes it');
    await S.screenshot({ path: `${shots}/${tag}-H27-shaun-list.png` });
    await S.click('#hlClearTicked');
    for (let k = 0; k < 30; k++){ await sleep(250); its = await itemsOf(L.id); if (!its.some(x => x.text === 'Milk')) break; }
    check(its.map(x => x.text).sort().join() === 'Bread,Eggs', 'H27 cleared: Milk is gone; Eggs and Bread stay', its.map(x => x.text));
    await S.click('#lsPin');
    for (let k = 0; k < 30; k++){ await sleep(250); L = (await all(HR)).find(r => r.id === L.id); if (L.pinned === false) break; }
    check(L.pinned === false, 'H27 Shaun unpins it');
    await closeAny(S); await sleep(400);
    check(await until(S, ([s]) => !document.querySelector(s + ' .hs-pin.pin-list') && [...document.querySelectorAll(s + ' .ls-row')].some(r => /Food shopping/.test(r.innerText) && /2 items/.test(r.innerText)), [SH]),
      'H27 …it moves down, under Lists');
    check(await S.evaluate(([s]) => ![...document.querySelectorAll(s + ' .hs-row:not(.ls-row) .commitment-title')].some(x => x.textContent === 'Food shopping'), [SH]), 'H27 a list is never among the requests');
    // Abi, who made it, removes it
    await goHome(A);
    await A.evaluate(([s]) => [...document.querySelectorAll(s + ' .ls-row')].find(r => /Food shopping/.test(r.innerText)).click(), [AH]);
    await A.waitForSelector('#lsRemove');
    await A.click('#lsRemove');
    for (let k = 0; k < 30; k++){ await sleep(250); L = (await all(HR)).find(r => r.id === L.id); if (L.deletedAt) break; }
    check(!!L.deletedAt && L.deletedByUid === abi, 'H27 Abi removes it');
    check(await until(S, ([s]) => ![...document.querySelectorAll(s + ' .ls-row')].some(r => /Food shopping/.test(r.innerText)), [SH]), 'H27 …and it leaves Shaun\'s Home');
    check(A.errs.length === 0 && M.errs.length === 0 && S.errs.length === 0, 'H27 no page errors', A.errs.concat(M.errs, S.errs).join(' | ').slice(0, 400));
  }

  // H11 — the partner portal still does what it did
  await A.click('[data-pp-tab="today"]'); await sleep(300);
  check(await A.evaluate(() => /Nothing shared for today yet/.test(document.getElementById('partnerApp').innerText)), 'H11 Abi\'s shared day is untouched');
  // layout and errors
  check(await sx(M) && await sx(A), 'no horizontal scroll (Maria, Abi)');
  await A.screenshot({ path: `${shots}/${tag}-H11-abi-portal.png`, fullPage: true });
  await M.screenshot({ path: `${shots}/${tag}-H11-maria-home.png`, fullPage: true });
  await backToToday(S);
  // Settings keeps Home's administration, and "Open Home" goes to the tab
  await openSettings(S); await S.waitForSelector('#setHomeOpen'); await S.click('#setHomeOpen');
  check(await until(S, () => document.querySelector('.view.active').id === 'view-home' && !document.getElementById('sheetBackdrop').classList.contains('open')), 'H11 Settings → Open Home lands on the Home tab');
  await S.screenshot({ path: `${shots}/${tag}-H11-owner-home.png`, fullPage: true });
  check(await S.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal scroll (Shaun\'s Home)');
  await S.click('#hsPeople'); await S.waitForSelector('#hpeAdd');
  check(true, 'H11 People is on the Home screen, with Add someone for Shaun');
  await S.click('#sheetCloseBtn');
  await goHome(A); await A.click('#hsPeople'); await A.waitForSelector('#hpeList');
  check(await A.evaluate(() => !document.getElementById('hpeAdd') && [...document.querySelectorAll('#hpeList .act-row')].every(r => r.disabled)), 'H11 Abi sees who is at Home, but cannot add or remove');
  await A.click('#ppSheet .sheet-close');
  // the colour choice is in Maria's app and Abi's portal too, and works there
  for (const p of [M, A]){
    if (p === A) await goHome(A);
    check(await p.evaluate(() => document.querySelectorAll('#paletteSwitch [data-palette-set]').length === 3), p.name + ': Colour (Ledger · Ocean · Plum) in the footer');
    await p.locator('[data-palette-set="ocean"]').scrollIntoViewIfNeeded(); await p.click('[data-palette-set="ocean"]');
    check(await until(p, () => document.documentElement.dataset.palette === 'ocean' && localStorage.getItem('ledger_palette') === 'ocean' && document.querySelector('#paletteSwitch .sel .pal-name').textContent === 'Ocean'
      && getComputedStyle(document.body).backgroundColor === 'rgb(10, 18, 27)'), p.name + ': choosing Ocean recolours the app at once');
    await p.click('[data-palette-set="ledger"]');
  }
  for (const p of [S, A, M]) check(!p.errs.length, p.name + ': no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  await b.close(); server.close();
  console.log(`\n${ok.length} passed, ${bad.length} failed`);
  if (bad.length) console.log(bad.join('\n'));
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
