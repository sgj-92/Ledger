// The kitchen screen, life goals and the nanny's hours (2026-12-31), end to end over the
// Auth and Firestore emulators, which enforce ../../firestore.rules.
//
//   cd tests/e2e && npm install
//   npx firebase emulators:exec --only firestore,auth --project ledger-6aec3 \
//     --config ../../firebase.json "node kitchen.test.js [shots-dir] [dark|light] [width]"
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
const PORT = 8957;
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
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PID}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PID}/accounts`, { method: 'DELETE' });
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const SHAUN = 'shaun@example.com', MARIA = 'maria@example.com', ABI = 'abi@example.com', KIT = 'kitchen@example.com', KIT2 = 'kitchen2@example.com', KIT3 = 'kitchen3@example.com';
  const owner = await signUp(SHAUN), maria = await signUp(MARIA), abi = await signUp(ABI), kit = await signUp(KIT), kit2 = await signUp(KIT2), kit3 = await signUp(KIT3);
  const T0 = new Date().toISOString();
  await put(`ledger_users/${owner}`, { role: 'owner', displayName: 'Shaun', email: SHAUN, createdAt: TODAY });
  await put(`ledger_users/${maria}`, { role: 'household', displayName: 'Maria', email: MARIA, createdAt: TODAY });
  await put(`ledger_users/${abi}`, { role: 'partner', displayName: 'Abi', email: ABI, createdAt: TODAY });
  for (const [u, e] of [[kit, KIT], [kit2, KIT2], [kit3, KIT3]]) await put(`ledger_users/${u}`, { role: 'kitchen', displayName: 'Kitchen', email: e, createdAt: TODAY });
  await put(`ledger_share_members/${owner}_${abi}`, { ownerUid: owner, partnerUid: abi, role: 'partner', active: true, displayName: 'Abi', ownerName: 'Shaun', createdAt: TODAY });
  await put(`ledger_homes/${owner}`, { name: 'The Johnsons', ownerUid: owner, createdAt: T0, updatedAt: T0 });
  await put(`ledger_home_members/${owner}`, { homeId: owner, role: 'admin', status: 'active', displayName: 'Shaun', label: null, addedByUid: owner, addedAt: T0, updatedAt: T0 });
  await put(`ledger_home_members/${abi}`, { homeId: owner, role: 'admin', status: 'active', displayName: 'Abi', label: null, addedByUid: owner, addedAt: T0, updatedAt: T0 });
  await put(`ledger_home_members/${maria}`, { homeId: owner, role: 'member', status: 'active', displayName: 'Maria', label: 'Nanny', addedByUid: owner, addedAt: T0, updatedAt: T0 });
  // the kitchen screen (active), and one switched off; kit2 has the role but no screen yet
  await put(`ledger_home_screens/${kit}`, { homeId: owner, name: 'Home', status: 'active', dimFrom: null, dimTo: null, addedByUid: owner, addedAt: T0, updatedAt: T0 });
  await put(`ledger_home_screens/${kit3}`, { homeId: owner, name: 'Old tablet', status: 'removed', dimFrom: null, dimTo: null, addedByUid: owner, addedAt: T0, updatedAt: T0 });
  const req = (o) => Object.assign({ homeId: owner, note: null, requestedTiming: 'none', requestedDate: null, requesterUid: owner, assigneeUid: owner, createdByUid: owner,
    participants: [owner], visibility: 'home', status: 'requested', createdAt: T0, updatedAt: T0, latestUpdateAt: T0, latestUpdateByUid: owner, latestUpdateType: 'created', readAt: {} }, o);
  const item = (t, o, done) => ({ text: t, done: !!done, order: o, createdByUid: owner, createdAt: T0, doneByUid: done ? owner : null, doneAt: done ? T0 : null, updatedByUid: owner, updatedAt: T0 });
  const LID = 'Lfood1';
  await put(`ledger_home_requests/${LID}`, req({ text: 'Food shopping', hasChecklist: true, kind: 'list', pinned: true }));
  let o = 1;
  for (const t of ['Milk', 'Eggs', 'Bread', '<img src=x onerror=alert(7)>Calpol']) await put(`ledger_home_requests/${LID}/items/i${o}`, item(t, o++));
  for (const [uid, its] of [[owner, ['Bins out', 'Water the plants']], [maria, ['School run', 'Swimming kit', 'Tidy playroom']]]){
    await put(`ledger_home_daily/${uid}`, { homeId: owner, uid, status: 'active', notifyTime: null, createdByUid: owner, createdAt: T0, updatedAt: T0, updatedByUid: owner });
    const id = 'D' + uid + TODAY.replace(/-/g, '');
    await put(`ledger_home_requests/${id}`, req({ text: 'Daily tasks', requestedTiming: 'date', requestedDate: TODAY, requesterUid: uid, assigneeUid: uid, participants: uid === owner ? [owner] : [uid, owner],
      visibility: 'private', hasChecklist: true, kind: 'daily', dailyUid: uid, dailyDate: TODAY }));
    let k = 1; for (const t of its) await put(`ledger_home_requests/${id}/items/d${k}`, item(t, k++));
  }
  // a private request (never on the kitchen), and a shared one with a date today
  await put(`ledger_home_requests/Rsecret`, req({ text: 'Secret surprise party for Abi', requestedTiming: 'date', requestedDate: TODAY, visibility: 'private', participants: [owner, maria], assigneeUid: maria }));
  await put(`ledger_home_requests/Rparcel`, req({ text: 'Collect the parcel', requestedTiming: 'date', requestedDate: TODAY, assigneeUid: maria, participants: [owner, maria] }));
  const ev = (o) => Object.assign({ homeId: owner, endDate: null, time: null, endTime: null, note: null, source: 'home', createdByUid: owner, createdAt: T0, updatedByUid: owner, updatedAt: T0 }, o);
  await put(`ledger_home_events/Eswim`, ev({ title: 'Swimming lesson', date: plus(1), time: '16:00', endTime: '16:45' }));
  await put(`ledger_home_events/Egran`, ev({ title: 'Grandparents visiting', date: plus(3), endDate: plus(4) }));
  await put(`ledger_home_events/Ehost`, ev({ title: '<b>bold</b><img src=x onerror=alert(1)>', date: TODAY }));
  const MON = (() => { const d = new Date(TODAY + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); })();
  const DK = ['mon','tue','wed','thu','fri','sat','sun'][(new Date(TODAY + 'T12:00:00').getDay() + 6) % 7];
  const days = { mon: { meals: { p1: { d: 'Fish pie' } } }, tue: { meals: { p1: { d: 'Tacos' } } }, wed: { meals: { p1: { d: 'Lasagne' } } }, thu: { meals: { p1: { d: 'Stir fry' } } },
    fri: { meals: { p1: { d: 'Pizza night' } } }, sat: { meals: { p1: { d: 'Roast chicken' } } }, sun: { meals: {} } };
  days[DK] = { meals: { p1: { b: 'Porridge', d: 'Spaghetti bolognese' } }, cooks: { d: abi } };
  await put(`ledger_home_meals/${owner}_${MON}`, { homeId: owner, weekStart: MON, people: [{ id: 'p1', name: 'Abi' }], days, createdAt: T0, updatedAt: T0, updatedByUid: owner });
  // Maria's hours: every day 8–17:30, off tomorrow (Holiday)
  const wk = {}; ['mon','tue','wed','thu','fri','sat','sun'].forEach(k => { wk[k] = { start: '08:00', end: '17:30' }; });
  await put(`ledger_home_hours/${owner}_${maria}`, { homeId: owner, uid: maria, weekly: wk, days: { [plus(1)]: { off: true, note: 'Holiday' } }, createdAt: T0, updatedByUid: owner, updatedAt: T0 });
  // a child, and goals: Leo's with this week's sub-goal, Abi's with this month's, Shaun's achieved, one hostile
  const WEEK = MON, MONTH = TODAY.slice(0, 7);
  await put(`ledger_home_children/kLeo1`, { homeId: owner, name: 'Leo', order: 1, createdByUid: owner, createdAt: T0, updatedByUid: owner, updatedAt: T0 });
  const goal = (o) => Object.assign({ homeId: owner, why: null, by: null, order: 0, doneAt: null, createdByUid: owner, createdAt: T0, updatedByUid: owner, updatedAt: T0 }, o);
  await put(`ledger_home_goals/Gleo1`, goal({ ownerKind: 'child', ownerId: 'kLeo1', title: 'Swim a length on his own', why: 'So he is safe in the water', by: TODAY.slice(0, 4) + '-08',
    steps: [{ id: 's1', text: 'Float on his back', done: true, period: null, key: null }, { id: 's2', text: 'Swim 2 lengths with a float', done: false, period: 'week', key: WEEK },
      { id: 's3', text: 'Swim a width', done: false, period: 'month', key: MONTH }, { id: 's4', text: 'Put his face in', done: false, period: null, key: null }] }));
  await put(`ledger_home_goals/Gabi1`, goal({ ownerKind: 'member', ownerId: abi, title: 'Run a half marathon', createdByUid: abi, updatedByUid: abi,
    steps: [{ id: 'a1', text: 'Run 10k without stopping', done: false, period: 'month', key: MONTH }, { id: 'a2', text: 'Book the race', done: false, period: null, key: null }] }));
  await put(`ledger_home_goals/Gsh1`, goal({ ownerKind: 'member', ownerId: owner, title: 'Learn to make sourdough', doneAt: T0, steps: [] }));
  await put(`ledger_home_goals/Gsh2`, goal({ ownerKind: 'member', ownerId: owner, title: '<img src=x onerror=alert(2)>Read 20 books', steps: [{ id: 'b1', text: '<b>Dune</b>', done: false, period: 'year', key: TODAY.slice(0, 4) }] }));

  const items = async rid => all(`ledger_home_requests/${rid}/items`);
  const getDoc = async p => { const r = await fetch(`${FS}/${p}`, { headers: ADMIN }); if (!r.ok) return null; const j = await r.json(); return dec({ mapValue: { fields: j.fields || {} } }); };
  const soon = async fn => { for (let k = 0; k < 30; k++){ try { if (await fn()) return true; } catch(e){} await sleep(200); } return false; };

  const b = await chromium.launch();
  async function session(name, opts){
    opts = opts || {};
    const vw = opts.w || w, vh = opts.h || (vw < 768 ? 844 : 900), mob = vw < 768;
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: mob, hasTouch: mob || !!opts.touch, serviceWorkers: 'block', timezoneId: 'Europe/London' });
    await ctx.route(/api\.github\.com/, r => r.abort());
    await ctx.route(/gstatic\.com\/firebasejs\/10\.12\.2\/(firebase-[a-z-]+\.js)/, r => {
      const f = r.request().url().match(/(firebase-[a-z-]+\.js)/)[1];
      r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(SDK + f) });
    });
    await ctx.addInitScript(t => { localStorage.setItem('ledger_emulator', '1'); localStorage.setItem('ledger_theme', t); }, theme);
    const p = await ctx.newPage(); p.errs = []; p.alerts = 0; p.vw = vw; p.vh = vh;
    p.on('pageerror', e => p.errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/i.test(m.text())) p.errs.push('console: ' + m.text()); });
    p.on('dialog', d => { if (d.type() === 'alert') p.alerts++; });
    p.dialogs = []; await acceptConfirms(p, p.dialogs);
    return p;
  }
  async function signIn(p, email){
    await p.goto(APP);
    await p.waitForSelector('#authEmail', { timeout: 20000 });
    await p.fill('#authEmail', email); await p.click('#authSend');
    await p.waitForSelector('#authLink', { timeout: 15000 });
    await p.fill('#authLink', await oobLink(email));
    await p.click('#authPasteForm button[type=submit]');
  }
  const until = async (p, fn, arg, t) => { try { await p.waitForFunction(fn, arg, { timeout: t || 12000 }); return true; } catch (e){ return false; } };
  const shot = async (p, name) => { await sleep(600); await p.screenshot({ path: `${shots}/${tag}-${name}.png` }); };
  // the whole kitchen (or page), however long
  const fullKx = async (p, name) => {
    const h = await p.evaluate(() => { const k = document.getElementById('kitchenApp'); return k ? k.scrollHeight : document.documentElement.scrollHeight; });
    await p.setViewportSize({ width: p.vw, height: Math.min(6000, Math.max(h, p.vh)) }); await sleep(500);
    await p.screenshot({ path: `${shots}/${tag}-${name}.png` });
    await p.setViewportSize({ width: p.vw, height: p.vh }); await sleep(200);
  };
  const full = async (p, name) => {
    await p.evaluate(() => window.scrollTo(0, 0));
    const h = await p.evaluate(() => Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll('.partner-app')].filter(x => !x.hidden).map(x => x.scrollHeight)));
    await p.setViewportSize({ width: p.vw, height: Math.min(6000, Math.max(h, p.vh)) }); await sleep(500);
    await p.screenshot({ path: `${shots}/${tag}-${name}.png` });
    await p.setViewportSize({ width: p.vw, height: p.vh }); await sleep(200);
  };
  // close whatever sheet is open (portal sheets have no Escape)
  const closeIt = async p => { const did = await p.evaluate(() => { const bd = [...document.querySelectorAll('.sheet-backdrop.open')].pop(); const x = bd && bd.querySelector('.sheet-close'); if (x){ x.click(); return true; } return false; }); if (!did) await p.keyboard.press('Escape'); await sleep(350); };
  const sheetText = p => p.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].find(x => x.offsetParent && x.querySelector('.sheet-handle')); return s ? s.innerText : ''; });
  const noHScroll = p => p.evaluate(() => { const k = document.getElementById('kitchenApp'); return document.documentElement.scrollWidth <= innerWidth + 1 && (!k || k.scrollWidth <= k.clientWidth + 1); });
  const kxText = p => p.evaluate(() => (document.getElementById('kitchenApp') || {}).innerText || '');
  const tickIn = (p, sel, text) => p.evaluate(([s, t]) => { const r = [...document.querySelectorAll(s + ' .hd-item')].find(r => r.innerText.indexOf(t) > -1); if (!r) return false; r.querySelector('button').click(); return true; }, [sel, text]);

  // ---------- the kitchen screen ----------
  const kw = w >= 768 ? w : 390, kh = w >= 1400 ? 1024 : (w >= 768 ? 820 : 844);
  const K = await session('kitchen', { w: w >= 1400 ? 1366 : kw, h: kh, touch: true });
  await signIn(K, KIT);
  check(await until(K, () => !!document.querySelector('#kitchenApp .kx-clock'), null, 25000), 'Kitchen: the screen opens');
  check(await until(K, () => document.querySelectorAll('#kitchenApp .hd-box').length === 6 && /Swimming lesson/.test(document.querySelector('#kitchenApp .hd-cal').innerText) && /School run/.test(document.querySelector('#kitchenApp .hd-today').innerText) && /Milk/.test(document.querySelector('#kitchenApp .hd-lists').innerText), null, 20000),
    'Kitchen: six boxes, with what\'s in them', await K.evaluate(() => [...document.querySelectorAll('#kitchenApp .hd-box')].map(b => b.className).join()));
  await sleep(600);
  const clock = await K.evaluate(() => document.getElementById('kxClock').textContent);
  const nowHM = await K.evaluate(() => { const d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); });
  check(/^\d\d:\d\d$/.test(clock) && Math.abs(Number(clock.replace(':', '')) - Number(nowHM.replace(':', ''))) <= 1, 'a big clock, HH:MM', clock + ' vs ' + nowHM);
  const dateT = await K.evaluate(() => document.getElementById('kxDate').textContent);
  const wantDate = new Date(TODAY + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  check(dateT === wantDate, 'the full date', dateT + ' vs ' + wantDate);
  check(await K.evaluate(() => document.getElementById('kxHome').textContent === 'The Johnsons'), 'the Home\'s name, small');
  check(await K.evaluate(() => !document.querySelector('.tab-btn:not([hidden])') || document.body.classList.contains('auth-locked')), 'no tab bar: the app stays locked behind it');
  check(await K.evaluate(() => getComputedStyle(document.getElementById('kitchenApp')).position === 'fixed' && document.getElementById('authGate').hidden), 'full screen, over a locked app');
  const kt = await kxText(K);
  check(/Shaun/.test(kt) && /Maria/.test(kt) && /Bins out/.test(kt) && /School run/.test(kt), 'Today: everyone with daily tasks', kt.slice(0, 200));
  check(!/Secret surprise/.test(await K.evaluate(() => document.body.innerText)), 'no private request shows on the kitchen');
  check(/Collect the parcel/.test(await K.evaluate(() => document.getElementById('kitchenApp').textContent)), 'a shared request for today does');
  const hb = await K.evaluate(() => document.querySelector('#kitchenApp .hd-hours').textContent);
  check(/Maria’s hours/.test(hb) && /Maria today/.test(hb) && /8:00–17:30/.test(hb), 'Hours: "Maria today 8:00–17:30"', hb.slice(0, 160));
  check(/Holiday/.test(hb) && await K.evaluate(() => document.querySelectorAll('#kitchenApp .hd-hrs-day.off.changed').length >= 1), 'her holiday is marked, with its note');
  const gb = await K.evaluate(() => document.querySelector('#kitchenApp .hd-goals').textContent);
  check(/Leo/.test(gb) && /This week: Swim 2 lengths with a float/.test(gb) && /1\/4/.test(gb), 'Life goals: Leo\'s, "This week: …", 1/4', gb);
  check(/This month: Run 10k without stopping/.test(gb), 'Abi\'s shows this month\'s step (no week one)');
  check(/Achieved/.test(gb) && /Learn to make sourdough/.test(gb), 'an achieved goal collapses to "Achieved"');
  const ord = await K.evaluate(() => { const n = [...document.querySelectorAll('#kitchenApp .hd-gperson-n')].map(x => x.textContent); return n.join(','); });
  check(/Shaun|Abi/.test(ord.split(',')[0]) && ord.split(',').pop() === 'Leo', 'adults first, children after', ord);
  check(await K.evaluate(() => !document.querySelector('#kitchenApp .hd-goals .hd-icbtn, #kitchenApp .hd-hours .hd-textbtn, #kitchenApp .hd-invite, #kitchenApp #hdHoursChange, #kitchenApp #hdHoursSet, #kitchenApp .hd-lists .hd-icbtn')), 'no goals, hours or list controls on the kitchen');
  check(await K.evaluate(() => !!document.getElementById('kxAsk') && !!document.querySelector('#kitchenApp .hd-cal .hd-icbtn') && !!document.getElementById('kxMealsPlan') && document.getElementById('kxAs').hidden), 'but it can ask, add to the calendar and plan the meals (nobody at it yet)');
  check(await K.evaluate(() => !document.querySelector('#kitchenApp img, #kitchenApp b') && document.getElementById('kitchenApp').textContent.indexOf('<img src=x onerror=alert(2)>Read 20 books') > -1 && document.getElementById('kitchenApp').textContent.indexOf('<b>bold</b>') > -1), 'markup stays text (goal, event, item)');
  const big = await K.evaluate(() => { const r = document.querySelector('#kitchenApp .hd-item .commitment-status-dot').getBoundingClientRect(); const row = document.querySelector('#kitchenApp .hd-item').getBoundingClientRect(); const add = document.querySelector('#kitchenApp .hd-add').getBoundingClientRect(); return { row: row.height, add: add.height, fs: parseFloat(getComputedStyle(document.querySelector('#kitchenApp .hd-item-t')).fontSize) }; });
  check(big.row >= 48 && big.add >= 48 && big.fs >= 16, '48px+ targets and larger type', JSON.stringify(big));
  check(await noHScroll(K), 'no horizontal scroll (kitchen)');
  await K.evaluate(() => { document.getElementById('kitchenApp').scrollTop = 0; });
  await shot(K, 'k1-kitchen');
  await fullKx(K, 'k1-kitchen-full');

  // the kitchen ticks a daily task and a list item, and adds to the list
  check(await tickIn(K, '#kitchenApp .hd-today', 'School run'), 'tap: School run');
  check(await soon(async () => { const it = (await items('D' + maria + TODAY.replace(/-/g, ''))).find(i => i.text === 'School run'); return it.done && it.doneByUid === kit && it.updatedByUid === kit && it.createdByUid === owner; }), 'Kitchen ticks a daily task: only done/doneBy/updated change');
  check(await tickIn(K, '#kitchenApp .hd-lists', 'Milk'), 'tap: Milk');
  check(await soon(async () => { const it = (await items(LID)).find(i => i.text === 'Milk'); return it.done && it.doneByUid === kit; }), 'Kitchen ticks a list item');
  await K.evaluate(() => document.querySelector('#kitchenApp .hd-list .hd-add-in').scrollIntoView({ block: 'center' }));
  await K.click('#kitchenApp .hd-list .hd-add-in'); await K.keyboard.type('Kitchen roll'); await K.keyboard.press('Enter');
  check(await soon(async () => (await items(LID)).some(i => i.text === 'Kitchen roll' && i.createdByUid === kit)), 'Kitchen adds a list item');
  check(await until(K, () => /Kitchen roll/.test(document.querySelector('#kitchenApp .hd-lists').innerText)), '… and it shows');
  // the rules hold the kitchen to that
  const kDeny = await K.evaluate(async ([did]) => {
    const db = firebase.firestore(), me = firebase.auth().currentUser.uid, now = new Date().toISOString(), out = {};
    const tryW = async (k, f) => { try { await f(); out[k] = 'allowed'; } catch(e){ out[k] = /permission/i.test(String(e && (e.code || e.message))) ? 'denied' : String(e); } };
    await tryW('goal', () => db.collection('ledger_home_goals').doc('Gleo1').update({ title: 'x', updatedByUid: me, updatedAt: now }));
    await tryW('rename', () => db.collection('ledger_home_requests').doc(did).collection('items').doc('d2').update({ text: 'x', updatedByUid: me, updatedAt: now }));
    await tryW('hours', () => db.collection('ledger_home_hours').doc(did.slice(1, -8) + '_x').set({ x: 1 }));
    await tryW('event', () => db.collection('ledger_home_events').doc('Ek1').set({ homeId: 'x', title: 'x' }));
    await tryW('private', () => db.collection('ledger_home_requests').doc('Rsecret').get());
    return out;
  }, ['D' + maria + TODAY.replace(/-/g, '')]);
  check(Object.values(kDeny).every(v => v === 'denied'), 'the rules refuse the kitchen anything else (goal, rename, hours, event, a private request)', JSON.stringify(kDeny));
  // a goal opens, to look at only
  await K.evaluate(() => [...document.querySelectorAll('#kitchenApp .hd-goal')].find(g => /Swim a length/.test(g.textContent)).click());
  check(await until(K, () => /So he is safe in the water/.test((document.getElementById('hgBody') || {}).textContent || '')), 'a goal opens: its why, by, steps');
  const kg = await sheetText(K);
  check(!(await K.$('#hgEdit')) && !(await K.$('#hgAchieved')) && await K.evaluate(() => [...document.querySelectorAll('#hgBody .commitment-status-dot')].every(b => b.disabled)), 'view only on the kitchen', kg);
  check(/This week/i.test(kg) && /This month/i.test(kg) && /By August/.test(kg), 'sub-goals grouped by period', kg);
  await shot(K, 'k2-goal');
  await K.keyboard.press('Escape'); await sleep(300);
  check(await K.evaluate(() => !document.querySelector('#kxBackdrop.open')), 'Escape closes it');
  // dimming overnight: the clock says 23:30; a tap wakes it
  await K.clock.setFixedTime(new Date(TODAY + 'T23:30:00'));
  await K.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  check(await until(K, () => { const d = document.getElementById('kxDim'); return d && !d.hidden && document.getElementById('kxDimClock').textContent === '23:30'; }), 'overnight it dims, to a quiet clock');
  await shot(K, 'k3-dimmed');
  await K.click('#kxDim');
  check(await until(K, () => document.getElementById('kxDim').hidden), 'a tap wakes it');
  await K.clock.setFixedTime(new Date(TODAY + 'T12:00:00'));
  await K.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  check(await until(K, () => document.getElementById('kxDim').hidden && document.getElementById('kxClock').textContent === '12:00'), 'by day it doesn\'t dim');

  // ---------- the kitchen writes, once someone says who they are ----------
  const kxReqs = async () => (await all('ledger_home_requests')).filter(r => r.createdByUid === kit);
  await K.click('#kxAsk');
  check(await until(K, () => { const w = document.querySelector('.kx-who'); return w && w.querySelectorAll('.kx-who-p').length === 3; }), '"Ask someone": first, "Who\'s this?" with the three people at Home');
  const whoBig = await K.evaluate(() => { const r = document.querySelector('.kx-who-p').getBoundingClientRect(); return Math.min(r.width, r.height); });
  check(whoBig >= 96, 'big targets for the names', String(whoBig));
  await shot(K, 'k6-who');
  await K.evaluate(() => [...document.querySelectorAll('.kx-who-p')].find(b => /Abi/.test(b.textContent)).click());
  check(await until(K, () => !document.querySelector('.kx-who') && !!document.getElementById('kaText')), 'Abi taps her name: the ask opens');
  check(await K.evaluate(() => { const c = document.getElementById('kxAs'); return !c.hidden && /Abi/.test(c.textContent) && /Change/.test(c.textContent); }), 'the band says "Abi · Change"');
  check(await K.evaluate(() => /Abi/.test(document.querySelector('#kaFrom .sel').textContent)), 'From: Abi, by default');
  await K.evaluate(() => [...document.querySelectorAll('#kaTo button')].find(b => b.textContent === 'Maria').click());
  await K.fill('#kaText', 'Pick up Leo’s coat from school');
  await K.click('#kaShared');
  check(await K.evaluate(() => !document.getElementById('kaPrivNote').hidden), 'private: it says it leaves the screen');
  await shot(K, 'k7-ask');
  await K.click('#kaSend');
  check(await until(K, () => /Sent to Maria/.test((document.getElementById('pinToast') || document.body).textContent)), 'toast: "Sent to Maria"');
  let kreq = null;
  check(await soon(async () => { kreq = (await kxReqs()).find(r => /Leo’s coat/.test(r.text)); return !!kreq; }), 'the request is written');
  check(kreq && kreq.createdByUid === kit && kreq.requesterUid === abi && kreq.assigneeUid === maria && JSON.stringify(kreq.participants) === JSON.stringify([abi, maria]) && kreq.visibility === 'private' && Object.keys(kreq.readAt).length === 0 && kreq.status === 'requested',
    'written by the screen, from Abi to Maria, private, no readAt', JSON.stringify(kreq));
  const kc = kreq && await getDoc(`ledger_home_requests/${kreq.id}/updates/created`);
  check(kc && kc.actorUid === kit && kc.metadata && kc.metadata.asUid === abi, 'its "created" line names Abi beside the screen', JSON.stringify(kc));
  await sleep(800);
  check(!(await K.evaluate(() => /Leo’s coat/.test(document.getElementById('kitchenApp').textContent))), 'a private one leaves the kitchen\'s view');
  // Not Abi? Maria takes over
  await K.click('#kxAs');
  check(await until(K, () => /Not Abi\?/.test((document.querySelector('.kx-who-s') || {}).textContent || '') && !!document.getElementById('kxWhoClear')), '"Not Abi?" — change, or clear');
  await K.evaluate(() => [...document.querySelectorAll('.kx-who-p')].find(b => /Maria/.test(b.textContent)).click());
  check(await until(K, () => /Maria/.test(document.getElementById('kxAs').textContent)), 'now "Maria · Change"');
  // a comment on a shared request, as Maria
  await K.evaluate(() => [...document.querySelectorAll('#kitchenApp button.hd-tile.hd-req')].find(b => /Collect the parcel/.test(b.textContent)).click());
  await until(K, () => !!document.getElementById('krText'));
  await K.fill('#krText', 'On it after lunch');
  await K.click('#krSend');
  check(await soon(async () => { const r = await getDoc('ledger_home_requests/Rparcel'); return r.latestCommentText === 'On it after lunch' && r.latestCommentByUid === kit && r.latestUpdateByUid === kit && !(r.readAt || {})[kit]; }), 'a comment: the request\'s summary, in the screen\'s name');
  check(await soon(async () => { return (await all('ledger_home_requests/Rparcel/updates')).some(d => d.type === 'comment' && d.actorUid === kit && d.metadata && d.metadata.asUid === maria); }), '… and its line names Maria');
  check(await until(K, () => /On the kitchen screen: “On it after lunch”/.test(document.getElementById('krLast').textContent)), 'the sheet shows the latest update');
  await shot(K, 'k8-comment');
  await closeIt(K);
  // the calendar, as Maria
  await K.click('#kitchenApp .hd-cal .hd-icbtn');
  await until(K, () => !!document.getElementById('heT'));
  await K.fill('#heT', 'Leo’s party at the farm'); await K.fill('#heD', plus(2));
  await K.evaluate(() => { const a = document.getElementById('heAll'); if (a.getAttribute('aria-checked') !== 'true') a.click(); });
  await K.click('#heSave');
  let kev = null;
  check(await soon(async () => { kev = (await all('ledger_home_events')).find(e => e.createdByUid === kit); return !!kev; }), 'the screen adds an event');
  check(kev && kev.asUid === maria && kev.updatedByUid === kit && kev.source === 'home', '… for Maria, written by the screen', JSON.stringify(kev));
  check(await until(K, () => /Leo’s party/.test(document.querySelector('#kitchenApp .hd-cal').textContent)), '… and it shows');
  // the meals, as Maria
  await K.click('#kxMealsPlan');
  await until(K, () => !!document.querySelector('.mp-cell'));
  const dayName = new Date(TODAY + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long' });
  await K.click(`.mp-cell[aria-label^="${dayName} breakfast, Abi"]`);
  await K.waitForSelector('.mp-edit textarea');
  await K.fill('.mp-edit textarea', 'Toast and eggs');
  await K.click('.mp-edit .mp-save');
  check(await soon(async () => { const m = await getDoc(`ledger_home_meals/${owner}_${MON}`); return JSON.stringify(m.days).indexOf('Toast and eggs') > -1 && m.updatedByUid === kit && m.updatedAsUid === maria; }), 'the screen plans a meal, naming Maria');
  await shot(K, 'k9-meals');
  await closeIt(K);
  // a tick never asks
  await K.click('#kxAs'); await until(K, () => !!document.getElementById('kxWhoClear')); await K.click('#kxWhoClear');
  check(await until(K, () => document.getElementById('kxAs').hidden), 'cleared: nobody at it');
  check(await tickIn(K, '#kitchenApp .hd-lists', 'Eggs') && !(await K.$('.kx-who')), 'ticking needs no name');
  // it lapses after three minutes
  await K.click('#kitchenApp .hd-cal .hd-icbtn');
  await until(K, () => !!document.querySelector('.kx-who'));
  await K.evaluate(() => [...document.querySelectorAll('.kx-who-p')].find(b => /Shaun/.test(b.textContent)).click());
  await until(K, () => !!document.getElementById('heT')); await closeIt(K);
  check(await K.evaluate(() => !document.getElementById('kxAs').hidden), 'Shaun is at it');
  await K.clock.setFixedTime(new Date(TODAY + 'T12:04:00'));
  await K.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  check(await until(K, () => document.getElementById('kxAs').hidden), 'three minutes on, it forgets');
  await K.click('#kxAsk');
  check(await until(K, () => !!document.querySelector('.kx-who') && !document.getElementById('kxWhoClear')), '… and asks again');
  await K.evaluate(() => document.querySelector('.kx-who-cancel').click());
  check(await until(K, () => !document.querySelector('.kx-who')), 'Cancel closes it');
  // the rules: never as the person, never without one
  const kDeny2 = await K.evaluate(async ([abi, maria, H]) => {
    const db = firebase.firestore(), me = firebase.auth().currentUser.uid, now = new Date().toISOString(), out = {};
    const tryW = async (k, f) => { try { await f(); out[k] = 'allowed'; } catch(e){ out[k] = /permission/i.test(String(e && (e.code || e.message))) ? 'denied' : String(e); } };
    const base = { homeId: H, text: 'x', note: null, requestedTiming: 'none', requestedDate: null, requesterUid: abi, assigneeUid: maria, participants: [abi, maria], visibility: 'home', status: 'requested', plannedDate: null, linkedActionId: null, createdAt: now, updatedAt: now, latestUpdateAt: now, latestUpdateByUid: me, latestUpdateType: 'created', readAt: {} };
    await tryW('as Abi', () => db.collection('ledger_home_requests').doc('Kx1').set(Object.assign({}, base, { createdByUid: abi })));
    await tryW('kitchen a participant', () => db.collection('ledger_home_requests').doc('Kx2').set(Object.assign({}, base, { createdByUid: me, participants: [abi, maria, me] })));
    await tryW('event, nobody named', () => db.collection('ledger_home_events').doc('Kx3').set({ homeId: H, title: 'x', date: '2027-01-05', source: 'home', createdByUid: me, createdAt: now, updatedByUid: me, updatedAt: now }));
    return out;
  }, [abi, maria, owner]);
  check(Object.values(kDeny2).every(v => v === 'denied'), 'the rules refuse: writing as a person, joining a request, an event with nobody named', JSON.stringify(kDeny2));

  // ---------- a switched-off screen ----------
  const K3 = await session('kitchen3', { w: kw, h: kh });
  await signIn(K3, KIT3);
  check(await until(K3, () => /This screen isn’t set up yet/.test(document.getElementById('authCard').textContent), null, 20000), 'a switched-off screen: "This screen isn\'t set up yet"');
  check(await K3.evaluate(() => /Ask Shaun to add it in Settings → Home/.test(document.getElementById('authCard').textContent) && !!document.getElementById('authSignOut') && !document.getElementById('kitchenApp')), '… with Sign out, and nothing of Home');
  await shot(K3, 'k4-not-set-up');

  // ---------- Shaun adds a screen in Settings ----------
  const S = await session('shaun');
  await signIn(S, SHAUN);
  await until(S, () => !!document.querySelector('.tab-btn[data-view="me"]'), null, 20000);
  await S.click('.tab-btn[data-view="me"]'); await S.click('[data-me-sub="focus"]');
  await S.locator('#openSettingsBtn').scrollIntoViewIfNeeded(); await S.click('#openSettingsBtn');
  check(await until(S, () => !!document.getElementById('setHomeKitchen'), null, 15000), 'Settings → Home: "Kitchen screen"');
  await sleep(800); await S.evaluate(() => document.getElementById('setHomeKitchen').click());
  check(await until(S, () => /Home/.test((document.getElementById('hkList') || {}).textContent || '') && /Switched off/.test(document.getElementById('hkList').textContent)), 'it lists the screens');
  check(/role: kitchen/.test(await sheetText(S)), 'one line on the Kitchen role');
  await S.click('#hkAdd');
  check(await until(S, () => document.querySelectorAll('#hkaList .act-row').length === 2 && /kitchen2@example.com/.test(document.getElementById('hkaList').textContent) && !/kitchen@example.com/.test(document.getElementById('hkaList').textContent)), 'Add a screen lists logins with the Kitchen role (not one already on)', await S.evaluate(() => (document.getElementById('hkaList') || {}).textContent));
  await shot(S, 's1-add-screen');
  await S.evaluate(() => [...document.querySelectorAll('#hkaList .act-row')].find(r => /kitchen2@/.test(r.textContent)).click());
  await until(S, () => !!document.getElementById('hkN'));
  check(await S.evaluate(() => document.getElementById('hkN').value === 'Home' && document.getElementById('hkDim').getAttribute('aria-checked') === 'true'), 'named "Home" by default; dims overnight');
  await S.fill('#hkN', 'Kitchen'); await S.fill('#hkF', '21:30');
  await S.click('#hkSave');
  check(await soon(async () => { const d = await getDoc(`ledger_home_screens/${kit2}`); return d && d.homeId === owner && d.name === 'Kitchen' && d.status === 'active' && d.dimFrom === '21:30' && d.dimTo === '06:30' && d.addedByUid === owner; }), 'Shaun adds the screen');
  const K2 = await session('kitchen2', { w: kw, h: kh });
  await signIn(K2, KIT2);
  check(await until(K2, () => document.querySelectorAll('#kitchenApp .hd-box').length === 6, null, 25000), 'the new screen shows Home');
  await K2.close();
  await S.keyboard.press('Escape'); await sleep(300);

  // ---------- Shaun: Kitchen view; a child and their goal; Maria's hours; Claude ----------
  await S.click('.tab-btn[data-view="home"]');
  check(await until(S, () => document.querySelectorAll('#view-home .hd .hd-box').length === 6, null, 20000), 'Shaun\'s dashboard: six boxes (hours and goals beneath)');
  check(await until(S, () => /Maria today/.test(document.querySelector('#view-home .hd-hours').innerText)), 'Shaun sees Maria\'s hours');
  if (!mobile){
    check(await S.evaluate(() => !!document.getElementById('hdKitchen') && !!document.getElementById('hdKitchen').offsetParent), 'an admin sees "Kitchen view"');
    await S.click('#hdKitchen');
    check(await until(S, () => !!document.querySelector('#kitchenApp.kx-preview .kx-clock') && document.querySelectorAll('#kitchenApp .hd-box').length === 6), 'it opens the kitchen layout, full screen');
    check(await S.evaluate(() => !document.querySelector('#kitchenApp .hd-icbtn, #kitchenApp #hdHoursChange')), '… view only, as the kitchen');
    await shot(S, 's2-kitchen-view');
    await S.click('#kxClose');
    check(await until(S, () => !document.getElementById('kitchenApp')), 'Close takes it away');
  } else {
    check(await S.evaluate(() => !document.getElementById('hdKitchen') || !document.getElementById('hdKitchen').offsetParent), 'no "Kitchen view" on a phone');
  }
  await full(S, 's3-shaun-dash');
  // a child
  await S.evaluate(() => document.querySelector('#view-home .hd-goals .hd-icbtn[aria-label="Children"]').click());
  await until(S, () => !!document.getElementById('hcAdd'));
  await S.click('#hcAdd'); await until(S, () => !!document.getElementById('hcN'));
  await S.fill('#hcN', 'Mia'); await S.click('#hcSave');
  check(await soon(async () => (await all('ledger_home_children')).some(c => c.name === 'Mia' && c.homeId === owner && /^k[A-Za-z0-9]+$/.test(c.id) && c.createdByUid === owner)), 'an admin adds a child');
  await S.keyboard.press('Escape'); await sleep(300);
  // a goal for Mia, with a week sub-goal
  await S.evaluate(() => document.querySelector('#view-home .hd-goals .hd-icbtn[aria-label="Add a life goal"]').click());
  check(await until(S, () => !!document.getElementById('hgFor') && [...document.getElementById('hgFor').options].some(o => o.textContent === 'Mia')), 'an admin can choose a child');
  await S.evaluate(() => { const f = document.getElementById('hgFor'); f.value = [...f.options].find(o => o.textContent === 'Mia').value; f.dispatchEvent(new Event('change')); });
  await S.fill('#hgT', 'Read on her own');
  await S.click('#hgAddStep'); await S.fill('.hg-edit-step:nth-child(1) .hg-edit-t', 'Read a Biff and Chip book');
  await S.evaluate(() => { const s = document.querySelector('.hg-edit-step:nth-child(1) .hg-edit-p'); s.value = s.options[1].value; });
  await shot(S, 's4-goal-form');
  await S.click('#hgSave');
  const miaId = (await all('ledger_home_children')).find(c => c.name === 'Mia').id;
  check(await soon(async () => (await all('ledger_home_goals')).some(g => g.ownerKind === 'child' && g.ownerId === miaId && g.title === 'Read on her own' && g.steps.length === 1 && g.steps[0].period === 'week' && g.createdByUid === owner)), 'a child\'s goal, with a week sub-goal');
  check(await until(S, () => /This week: Read a Biff and Chip book/.test(document.querySelector('#view-home .hd-goals').innerText)), 'it shows "This week: …"');
  // Maria's hours: the usual week (Saturday and Sunday off) and a period off
  await S.click('#hdHoursChange');
  check(await until(S, () => document.querySelectorAll('#hhWeek .hh-day').length === 7), 'the hours sheet: the usual week');
  await S.evaluate(() => { const r = [...document.querySelectorAll('#hhWeek .hh-day')]; r[5].querySelector('.hh-day-sw').click(); r[6].querySelector('.hh-day-sw').click(); });
  await S.evaluate(() => { const t = document.querySelectorAll('#hhWeek .hh-day')[0].querySelectorAll('.hh-t')[0]; t.value = '07:45'; t.dispatchEvent(new Event('change')); });
  await shot(S, 's5-hours-sheet');
  await S.click('#hhSaveWeek');
  check(await soon(async () => { const h = await getDoc(`ledger_home_hours/${owner}_${maria}`); return h.weekly.sat === null && h.weekly.sun === null && h.weekly.mon.start === '07:45' && h.weekly.fri.end === '17:30' && h.days[plus(1)].note === 'Holiday' && h.updatedByUid === owner; }), 'Shaun sets the usual week (built on the record: the holiday stays)');
  await S.click('#hhSpan button[data-v="period"]');
  await S.fill('#hhFrom', plus(8)); await S.fill('#hhTo', plus(10)); await S.fill('#hhNote', 'Away');
  await S.click('#hhAdd');
  check(await soon(async () => { const h = await getDoc(`ledger_home_hours/${owner}_${maria}`); return [8, 9, 10].every(n => h.days[plus(n)] && h.days[plus(n)].off === true && h.days[plus(n)].note === 'Away'); }), 'and a period off');
  check(await until(S, () => /Away/.test(document.getElementById('hhUpcoming').textContent) && /Holiday/.test(document.getElementById('hhUpcoming').textContent)), 'upcoming changes listed');
  await S.keyboard.press('Escape'); await sleep(300);
  const sh2 = await S.evaluate(() => document.querySelector('#view-home .hd-hours').textContent);
  check(/Holiday/.test(sh2), 'the box shows the change', sh2.slice(0, 200));
  // Claude: "Maria is off on day +7 (Dentist)", applied, then Undo
  const D7 = plus(7);
  await S.context().route(/127\.0\.0\.1:5001\/.*\/assistant/, async route => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: h });
    route.fulfill({ status: 200, headers: h, contentType: 'application/json', body: JSON.stringify({ threadId: 'th1', reply: 'Done.', proposal: { id: 'pHours1', summary: 'Maria off', changes: [
      { n: 1, auto: true, kind: 'home_hours', uid: maria, name: 'Maria', weekly: null, days: { [D7]: { off: true, note: 'Dentist' } }, before: { exists: true, weekly: null, days: { [D7]: null } } }] } }) });
  });
  await S.click('#hdHoursChange');
  check(await until(S, () => !!document.getElementById('hhClaudeIn')), '"Tell Claude a change…" in the hours sheet');
  await S.fill('#hhClaudeIn', 'off a week today, dentist');
  await S.press('#hhClaudeIn', 'Enter');
  check(await until(S, () => /Maria: off/.test((document.getElementById('acThread') || {}).textContent || '') && /Dentist/.test(document.getElementById('acThread').textContent), null, 15000), 'the proposal is described: "Maria: off … (Dentist)"', await S.evaluate(() => (document.getElementById('acThread') || {}).textContent));
  check(await soon(async () => { const h = await getDoc(`ledger_home_hours/${owner}_${maria}`); return h.days[D7] && h.days[D7].off && h.days[D7].note === 'Dentist' && h.days[plus(8)].note === 'Away'; }), 'applied at once, on top of the record');
  await shot(S, 's6-claude-hours');
  await S.click('[data-ac="undo"]');
  check(await soon(async () => { const h = await getDoc(`ledger_home_hours/${owner}_${maria}`); return !h.days[D7] && h.days[plus(8)].note === 'Away' && h.weekly.mon.start === '07:45'; }), 'Undo takes just that day back');
  await S.keyboard.press('Escape'); await sleep(300);
  check(await noHScroll(S), 'no horizontal scroll (Shaun)');

  // ---------- Maria: her own goal; not Abi's ----------
  const M = await session('maria');
  await signIn(M, MARIA);
  check(await until(M, () => !!document.querySelector('#hpList .hd-goals') && !!document.querySelector('#hpList .hd-hours'), null, 25000), 'Maria: hours and life goals on her Home');
  check(await M.evaluate(() => !document.getElementById('hdKitchen') && !document.getElementById('hdHoursChange') && !document.querySelector('#hpList .hd-goals .hd-icbtn[aria-label="Children"]')), 'Maria: no Kitchen view, no hours Change, no Children');
  await M.evaluate(() => document.querySelector('#hpList .hd-goals .hd-icbtn[aria-label="Add a life goal"]').click());
  await until(M, () => !!document.getElementById('hgT'));
  check(await M.evaluate(() => !document.getElementById('hgFor')), 'Maria adds for herself only');
  await M.fill('#hgT', 'Pass my driving test'); await M.fill('#hgW', 'To do the school run myself');
  await M.click('#hgAddStep'); await M.fill('.hg-edit-step:nth-child(1) .hg-edit-t', 'Two lessons');
  await M.evaluate(() => { const s = document.querySelector('.hg-edit-step:nth-child(1) .hg-edit-p'); s.value = s.options[1].value; });
  await M.click('#hgAddStep'); await M.fill('.hg-edit-step:nth-child(2) .hg-edit-t', 'Book the theory test');
  await M.click('#hgSave');
  check(await soon(async () => (await all('ledger_home_goals')).some(g => g.ownerKind === 'member' && g.ownerId === maria && g.title === 'Pass my driving test' && g.why === 'To do the school run myself' && g.steps.length === 2 && g.steps[0].period === 'week' && g.steps[0].key === WEEK)), 'Maria adds her goal with a week sub-goal');
  check(await until(M, () => /This week: Two lessons/.test(document.querySelector('#hpList .hd-goals').innerText)), 'it shows "This week: Two lessons"');
  // tick it in the sheet: the plain step comes next
  await M.evaluate(() => [...document.querySelectorAll('#hpList .hd-goal')].find(g => /driving/.test(g.textContent)).click());
  await until(M, () => !!document.getElementById('hgEdit'));
  await M.evaluate(() => [...document.querySelectorAll('#hgBody .hg-step')].find(r => /Two lessons/.test(r.textContent)).querySelector('button').click());
  check(await until(M, () => /1 of 2 steps/.test(document.getElementById('hgBody').textContent)), 'ticked in the sheet: 1 of 2');
  await shot(M, 'm1-maria-goal');
  await closeIt(M);
  check(await until(M, () => /Next: Book the theory test/.test(document.querySelector('#hpList .hd-goals').innerText)), 'ticked: the next plain step shows');
  await M.evaluate(() => [...document.querySelectorAll('#hpList .hd-goal')].find(g => /half marathon/.test(g.textContent)).click());
  await until(M, () => /Abi’s life goal/.test((document.getElementById('hgKicker') || {}).textContent || ''));
  check(!(await M.$('#hgEdit')) && await M.evaluate(() => [...document.querySelectorAll('#hgBody .commitment-status-dot')].every(b => b.disabled)), 'Maria can\'t edit Abi\'s goal');
  const mDeny = await M.evaluate(async () => { try { await firebase.firestore().collection('ledger_home_goals').doc('Gabi1').update({ title: 'x', updatedByUid: firebase.auth().currentUser.uid, updatedAt: new Date().toISOString() }); return false; } catch(e){ return /permission/i.test(String(e && (e.code || e.message))); } });
  check(mDeny, 'the rules refuse it too');
  await closeIt(M);
  const mh = await M.evaluate(() => document.querySelector('#hpList .hd-hours').textContent);
  check(/Maria today|Maria is off today/.test(mh), 'Maria sees her hours', mh.slice(0, 100));
  check(await noHScroll(M), 'no horizontal scroll (Maria)');
  await full(M, 'm2-maria-home');

  // Maria: the request from the screen, and the event she was named on
  check(await until(M, () => [...document.querySelectorAll('#hpList .hs-row')].some(r => /Leo’s coat/.test(r.innerText) && /From Abi · on the kitchen screen/.test(r.innerText))), 'Maria: "From Abi · on the kitchen screen"',
    await M.evaluate(() => [...document.querySelectorAll('#hpList .hs-row')].map(r => r.innerText.replace(/\s+/g, ' ')).join(' | ').slice(0, 400)));
  await M.evaluate(() => [...document.querySelectorAll('#hpList .hd-cal button.hd-tile')].find(b => /Leo’s party/.test(b.textContent)).click());
  check(await until(M, () => /Added by Maria, on the kitchen screen/.test(document.body.innerText) && !!document.getElementById('heEdit')), 'the event: "Added by Maria, on the kitchen screen", and hers to change');
  await shot(M, 'm3-maria-event');
  await M.click('#heEdit'); await until(M, () => !!document.getElementById('heT'));
  await M.fill('#heT', 'Leo’s party at the farm, 2pm');
  await M.click('#heSave');
  check(await soon(async () => { const e = await getDoc('ledger_home_events/' + kev.id); return e.title === 'Leo’s party at the farm, 2pm' && e.updatedByUid === maria && e.createdByUid === kit && e.asUid === maria; }), 'Maria edits it from her own login');
  await sleep(300);

  // ---------- Abi (partner, admin): a child's goal edit, and the hours ----------
  const A = await session('abi');
  await signIn(A, ABI);
  await until(A, () => !!document.querySelector('[data-pp-tab="home"]'), null, 25000);
  await A.click('[data-pp-tab="home"]');
  check(await until(A, () => !!document.querySelector('#partnerApp .hd-goals') && !!document.querySelector('#partnerApp #hdHoursChange'), null, 15000), 'Abi: goals, and "Change" on the hours');
  await A.evaluate(() => [...document.querySelectorAll('#partnerApp .hd-goal')].find(g => /Swim a length/.test(g.textContent)).click());
  await until(A, () => !!document.getElementById('hgEdit'));
  await A.evaluate(() => [...document.querySelectorAll('#hgBody .hg-step')].find(r => /Swim 2 lengths/.test(r.textContent)).querySelector('button').click());
  check(await soon(async () => { const g = await getDoc('ledger_home_goals/Gleo1'); return g.steps.find(s => s.id === 's2').done && g.updatedByUid === abi && g.why === 'So he is safe in the water' && g.createdByUid === owner; }), 'Abi ticks a child\'s step (built on the record)');
  await closeIt(A);
  check(await until(A, () => /This month: Swim a width/.test(document.querySelector('#partnerApp .hd-goals').innerText)), 'the week done: this month\'s shows');
  await A.click('#partnerApp #hdHoursChange');
  await until(A, () => document.querySelectorAll('#hhWeek .hh-day').length === 7);
  await A.fill('#hhFrom', plus(2)); await A.click('#hhKind button[data-v="times"]'); await A.fill('#hhS', '10:00'); await A.fill('#hhE', '15:00');
  await A.click('#hhAdd');
  check(await soon(async () => { const h = await getDoc(`ledger_home_hours/${owner}_${maria}`); return h.days[plus(2)] && h.days[plus(2)].off === false && h.days[plus(2)].start === '10:00' && h.updatedByUid === abi; }), 'Abi changes one day\'s times');
  await closeIt(A);
  check(await noHScroll(A), 'no horizontal scroll (Abi)');

  // the kitchen saw all of it, live
  check(await until(K, () => /Pass my driving test/.test(document.querySelector('#kitchenApp .hd-goals').textContent) && /Mia/.test(document.querySelector('#kitchenApp .hd-goals').textContent)), 'the kitchen shows the new goals, live');
  await K.evaluate(() => { document.getElementById('kitchenApp').scrollTop = 0; });
  await fullKx(K, 'k5-kitchen-after');

  for (const [p, n] of [[K, 'kitchen'], [K3, 'switched-off screen'], [S, 'Shaun'], [M, 'Maria'], [A, 'Abi']]) { const es = p.errs.filter(e => !/update time that is in the future/.test(e)); check(!es.length && !p.alerts, 'no page errors (' + n + ')', es.join(' ; ')); }
  console.log(`\n${ok.length} passed, ${bad.length} failed`);
  await b.close(); server.close();
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
