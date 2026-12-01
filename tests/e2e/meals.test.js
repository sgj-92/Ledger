// The week's meals at Home (2026-12-01, Abi), end to end over the Auth and Firestore
// emulators: Shaun (owner), Abi (partner, admin at Home) and Maria (household, member).
//   - a "Meals this week" card pinned at the top of Home;
//   - this week and next, side by side; days down, people across on a phone;
//   - breakfast, lunch and dinner per person; "Same for…" writes a meal for others too;
//   - a note a day; who it's for, renamed and added to;
//   - Abi and Shaun plan, live on each other's screens; Maria sees it but can't change it;
//   - a wider screen gets the week as Monday–Sunday columns.
//
//   cd tests/e2e && npm install
//   npx firebase emulators:exec --only firestore,auth --project ledger-6aec3 \
//     --config ../../firebase.json "node meals.test.js [shots-dir]"
const { chromium } = require('playwright');
const acceptConfirms = require('./confirm-sheet');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const shots = process.argv[2] || path.join(__dirname, 'shots');
fs.mkdirSync(shots, { recursive: true });
const PID = 'ledger-6aec3';
const PORT = 8963;
const APP = `http://127.0.0.1:${PORT}/index.html`;
const SDK = path.dirname(require.resolve('firebase/package.json')) + '/';
const ok = [], bad = [];
const check = (c, m, why) => { (c ? ok : bad).push(m); console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && why ? ' — ' + why : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function ymd(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const now = new Date(), TODAY = ymd(now);
const monday = (() => { const d = new Date(now); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); })();
const nextMonday = (() => { const d = new Date(monday + 'T12:00:00'); d.setDate(d.getDate() + 7); return ymd(d); })();
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const todayKey = DAYS[(now.getDay() + 6) % 7];

const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel.endsWith('/')) rel += 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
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
async function get(docPath){
  const r = await fetch(`${FS}/${docPath}`, { headers: ADMIN });
  if (!r.ok) return null;
  const j = await r.json();
  return dec({ mapValue: { fields: j.fields || {} } });
}
async function wait(fn){ for (let i = 0; i < 30; i++){ const v = await fn(); if (v) return v; await sleep(300); } return null; }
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
  const SHAUN = 'shaun@example.com', ABI = 'abi@example.com', MARIA = 'maria@example.com';
  const owner = await signUp(SHAUN), abi = await signUp(ABI), maria = await signUp(MARIA);
  await put(`ledger_users/${owner}`, { role: 'owner', displayName: 'Shaun', email: SHAUN, createdAt: TODAY });
  await put(`ledger_users/${abi}`, { role: 'partner', displayName: 'Abi', email: ABI, createdAt: TODAY });
  await put(`ledger_users/${maria}`, { role: 'household', displayName: 'Maria', email: MARIA, createdAt: TODAY });
  await put('ledger_meta/presets', { prioritiesSeeded: true });
  await put(`ledger_share_members/${owner}_${abi}`, { ownerUid: owner, partnerUid: abi, role: 'partner', active: true, displayName: 'Abi', ownerName: 'Shaun', createdAt: TODAY });
  await put(`ledger_homes/${owner}`, { name: 'Home', ownerUid: owner, createdAt: TODAY, updatedAt: TODAY });
  const mem = (role, name) => ({ homeId: owner, role, status: 'active', displayName: name, addedByUid: owner, addedAt: TODAY });
  await put(`ledger_home_members/${owner}`, mem('admin', 'Shaun'));
  await put(`ledger_home_members/${abi}`, mem('admin', 'Abi'));
  await put(`ledger_home_members/${maria}`, mem('member', 'Maria'));

  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  async function session(name, width){
    const mobile = width < 768;
    const ctx = await b.newContext({ viewport: { width, height: mobile ? 844 : 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', timezoneId: 'Europe/London' });
    await ctx.route(/api\.github\.com/, r => r.abort());
    await ctx.route(/gstatic\.com\/firebasejs\/10\.12\.2\/(firebase-[a-z-]+\.js)/, r => {
      const f = r.request().url().match(/(firebase-[a-z-]+\.js)/)[1];
      r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(SDK + f) });
    });
    await ctx.addInitScript(() => { localStorage.setItem('ledger_emulator', '1'); });
    const p = await ctx.newPage(); p.errs = []; p.name = name;
    p.on('pageerror', e => p.errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|permission|Missing or insufficient|offline|net::ERR/i.test(m.text())) p.errs.push('console: ' + m.text()); });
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
  const tap = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel);
  // a cell, by its label: "Tuesday dinner, Leo"
  const cellSel = label => `.mp-cell[aria-label^="${label}"]`;

  const S = await session('shaun', 390), A = await session('abi', 390), M = await session('maria', 390);
  await signIn(S, SHAUN); await signIn(A, ABI); await signIn(M, MARIA);
  await until(S, () => !!document.querySelector('.tab-btn[data-view="home"]'), null, 20000);
  await S.click('.tab-btn[data-view="home"]');
  await until(A, () => !!document.querySelector('[data-pp-tab="home"]'), null, 20000);
  await A.click('[data-pp-tab="home"]');

  // the pin
  check(await until(A, () => !!document.getElementById('hsMeals'), null, 20000), 'Abi: "Meals this week" pinned at the top of Home');
  check(await A.evaluate(() => /Plan the week/.test(document.getElementById('hsMeals').innerText)), 'Nothing planned yet: "Plan the week"');
  check(await until(S, () => !!document.getElementById('hsMeals'), null, 20000), 'Shaun: the same pin');
  check(await until(M, () => !!document.getElementById('hpList') || !!document.querySelector('.hs'), null, 20000) && !(await M.$('#hsMeals')),
    'Maria: no pin while nothing is planned');

  // open it
  await tap(A, '#hsMeals');
  check(await until(A, () => !!document.getElementById('mpWrap') && document.querySelectorAll('.mp-weeks [data-mp-week]').length === 2), 'The planner opens, This week and Next week');
  check(await A.evaluate(() => /This week/.test(document.querySelector('.mp-weeks .sel').textContent)), 'This week first');
  check(await A.evaluate(() => /Abi · Older son · Younger son/.test(document.querySelector('.mp-for-n').textContent)), 'For: Abi and the two boys, to start');
  const days = await A.evaluate(() => [...document.querySelectorAll('.mp-day')].length);
  check(days >= 1 && days === 7 - ['mon','tue','wed','thu','fri','sat','sun'].indexOf(['sun','mon','tue','wed','thu','fri','sat'][new Date().getDay()]),
    'Phone: today and the days still to come; earlier days fold away', String(days));
  check(await A.evaluate(() => { const d = document.querySelector('.mp-day.today'); return !!d && d.querySelectorAll('.mp-who').length === 3 && d.querySelectorAll('.mp-slot').length === 3 && d.querySelectorAll('.mp-cell:not(.note)').length === 9; }),
    'A day: three people across, breakfast, lunch and dinner down');
  check(await A.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.getElementById('ppSheet').scrollWidth <= document.getElementById('ppSheet').clientWidth + 1), 'Nothing scrolls sideways at 390px');

  // rename the boys, then plan
  await tap(A, '.mp-for-edit');
  await A.waitForSelector('.mp-pe-row input');
  const ins = await A.$$('.mp-pe-row input');
  await ins[1].fill('Leo'); await ins[2].fill('Sam');
  await A.click('.mp-panel .mp-save');
  const w1 = await wait(async () => { const d = await get(`ledger_home_meals/${owner}_${monday}`); return d && d.people ? d : null; });
  check(w1 && w1.people.map(p => p.name).join(',') === 'Abi,Leo,Sam' && w1.homeId === owner && w1.weekStart === monday && w1.updatedByUid === abi,
    'Who it\'s for saved on this week\'s record', JSON.stringify(w1));
  await until(A, () => /Abi · Leo · Sam/.test(document.querySelector('.mp-for-n').textContent));

  // tonight's dinner for Abi, the same for Leo; Sam his own
  const T = (await A.evaluate(() => document.querySelector('.mp-day.today .mp-day-n').textContent));
  const dayName = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }[todayKey];
  await A.click(cellSel(dayName + ' dinner, Abi'));
  await A.waitForSelector('.mp-edit textarea');
  check(await A.evaluate(() => /Dinner · Abi/.test(document.querySelector('.mp-edit .mp-panel-h').textContent)), 'The editor says which meal and whose');
  await A.fill('.mp-edit textarea', 'Salmon and rice');
  await A.evaluate(() => [...document.querySelectorAll('.mp-also .bk-filter-chip')].find(c => c.textContent === 'Leo').click());
  await A.click('.mp-edit .mp-save');
  await A.click(cellSel(dayName + ' dinner, Sam'));
  await A.fill('.mp-edit textarea', 'Fish fingers');
  await A.press('.mp-edit textarea', 'Enter');
  await A.click(cellSel(dayName + ' breakfast, Sam'));
  await A.fill('.mp-edit textarea', 'Porridge');
  await A.click('.mp-edit .mp-save');
  await A.click(`.mp-day.today .mp-cell.note`);
  await A.fill('.mp-edit textarea', 'Swimming after school');
  await A.click('.mp-edit .mp-save');
  const pid = n => w1.people.find(p => p.name === n).id;
  const w2 = await wait(async () => { const d = await get(`ledger_home_meals/${owner}_${monday}`); const x = d && d.days && d.days[todayKey]; return x && x.note && x.meals[pid('Sam')] && x.meals[pid('Sam')].b ? d : null; });
  const td = w2 && w2.days[todayKey];
  check(td && td.meals[pid('Abi')].d === 'Salmon and rice' && td.meals[pid('Leo')].d === 'Salmon and rice', '"Same for Leo": one tap writes his dinner too', JSON.stringify(td));
  check(td && td.meals[pid('Sam')].d === 'Fish fingers' && td.meals[pid('Sam')].b === 'Porridge', 'Sam\'s own meals, kept apart', JSON.stringify(td && td.meals[pid('Sam')]));
  check(td && td.note === 'Swimming after school', 'A note on the day');
  check(await until(A, () => /Salmon and rice/.test(document.querySelector('.mp-day.today').innerText) && /Fish fingers/.test(document.querySelector('.mp-day.today').innerText)), 'Abi sees it in place');
  await A.screenshot({ path: `${shots}/meals-390-abi.png` });

  // live on Shaun's phone, from the pin
  check(await until(S, () => { const e = document.getElementById('hsMeals'); return e && /Salmon and rice|Fish fingers|Porridge/.test(e.innerText) || /today/i.test(e.innerText); }), 'Shaun: the pin shows today\'s meals, live');
  await tap(S, '#hsMeals');
  check(await until(S, () => /Salmon and rice/.test((document.querySelector('.mp-day.today') || {}).innerText || '')), 'Shaun: the planner, with Abi\'s plan');
  await S.click(cellSel(dayName + ' lunch, Leo'));
  await S.fill('.mp-edit textarea', 'Ham sandwich');
  await S.click('.mp-edit .mp-save');
  check(await until(A, () => /Ham sandwich/.test(document.querySelector('.mp-day.today').innerText)), 'Shaun\'s change reaches Abi\'s open planner, live');
  check(await A.evaluate(() => /Salmon and rice/.test(document.querySelector('.mp-day.today').innerText)), '…without losing hers (each meal is written on its own)');
  // clear one
  await S.click(cellSel(dayName + ' lunch, Leo'));
  await S.click('.mp-edit .mp-clear');
  const w3 = await wait(async () => { const d = await get(`ledger_home_meals/${owner}_${monday}`); return d && d.days[todayKey].meals[pid('Leo')].l === '' ? d : null; });
  check(!!w3 && w3.days[todayKey].meals[pid('Leo')].d === 'Salmon and rice', 'Clear empties that meal only');
  await tap(S, '.sheet-close');

  // who's cooking (2026-12-01): under the meal's name; Abi chooses Maria for tonight's dinner
  check(await A.evaluate((d) => { const b = document.querySelector('.mp-day.today button.mp-slot-c[aria-label^="' + d + ' dinner"]'); return !!b && /\+ Cook/.test(b.innerText); }, dayName),
    'each meal says who\'s cooking — "+ Cook" while nobody is');
  await A.click(`.mp-day.today button.mp-slot-c[aria-label^="${dayName} dinner"]`);
  await A.waitForSelector('.mp-cook-edit');
  const cookOpts = await A.evaluate(() => [...document.querySelectorAll('.mp-cooks .bk-filter-chip')].map((c) => c.textContent));
  check(cookOpts.join(',') === 'Me,Maria,Shaun,Eating out,Takeaway' || (cookOpts[0] === 'Me' && cookOpts.indexOf('Maria') > -1 && cookOpts.indexOf('Shaun') > -1 && cookOpts.slice(-2).join() === 'Eating out,Takeaway'),
    'the choice: everyone at Home (her first, as "Me"), Eating out, Takeaway', cookOpts.join(','));
  await A.evaluate(() => [...document.querySelectorAll('.mp-cooks .bk-filter-chip')].find((c) => c.textContent === 'Maria').click());
  const ck = await wait(async () => { const d = await get(`ledger_home_meals/${owner}_${monday}`); return d.days[todayKey].cooks && d.days[todayKey].cooks.d ? d : null; });
  check(ck && ck.days[todayKey].cooks.d === maria && ck.days[todayKey].meals[pid('Abi')].d === 'Salmon and rice', 'saved: Maria cooks tonight, the meals untouched', ck && ck.days[todayKey]);
  check(await until(A, (d) => { const b = document.querySelector('.mp-day.today button.mp-slot-c[aria-label^="' + d + ' dinner"]'); return b && /Maria/.test(b.innerText); }, dayName), 'Abi sees "Maria" under Dinner');
  await A.click(`.mp-day.today button.mp-slot-c[aria-label^="${dayName} lunch"]`);
  await A.waitForSelector('.mp-cook-edit');
  await A.evaluate(() => [...document.querySelectorAll('.mp-cooks .bk-filter-chip')].find((c) => c.textContent === 'Eating out').click());
  check(!!(await wait(async () => { const d = await get(`ledger_home_meals/${owner}_${monday}`); return d.days[todayKey].cooks.l === 'out'; })), 'lunch: eating out');
  await A.screenshot({ path: `${shots}/meals-390-cook.png` });

  // next week, while this one runs
  await A.click('[data-mp-week="1"]');
  check(await until(A, () => /Next week/.test(document.querySelector('.mp-weeks .sel').textContent) && document.querySelectorAll('.mp-day').length === 7 && !document.querySelector('.mp-day.today')),
    'Next week: all seven days, Monday first');
  check(await A.evaluate(() => /Abi · Leo · Sam/.test(document.querySelector('.mp-for-n').textContent)), 'Next week starts with the same people');
  await A.click(cellSel('Monday dinner, Sam'));
  await A.fill('.mp-edit textarea', 'Pasta');
  await A.click('.mp-edit .mp-save');
  const n1 = await wait(async () => { const d = await get(`ledger_home_meals/${owner}_${nextMonday}`); return d && d.days ? d : null; });
  check(n1 && n1.weekStart === nextMonday && n1.days.mon.meals[pid('Sam')].d === 'Pasta' && n1.people.length === 3, 'Next week is its own record', JSON.stringify(n1));
  const thisStill = await get(`ledger_home_meals/${owner}_${monday}`);
  check(thisStill.days[todayKey].meals[pid('Sam')].d === 'Fish fingers', 'This week is untouched');
  await A.click('[data-mp-week="0"]');

  // Maria: sees it, can't change it
  check(await until(M, () => !!document.getElementById('hsMeals'), null, 20000), 'Maria: the pin appears once something is planned');
  await tap(M, '#hsMeals');
  check(await until(M, () => /Fish fingers/.test((document.querySelector('.mp-day.today') || {}).innerText || '')), 'Maria sees the week');
  check(await M.evaluate(() => !document.querySelector('button.mp-cell') && !document.querySelector('.mp-for-edit') && !document.querySelector('button.mp-slot-c')), 'Maria: nothing to tap to change it, cooks included');
  check(await M.evaluate((d) => { const e = document.querySelector('.mp-day.today .mp-slot-c[aria-label^="' + d + ' dinner"]'); return !!e && /You/.test(e.innerText); }, dayName), 'Maria sees she\'s cooking dinner ("You")');
  check(await M.evaluate(() => /Planned by Shaun and Abi|by Shaun and Abi/.test(document.getElementById('ppSheet') ? document.getElementById('ppSheet').innerText : document.body.innerText)), 'Maria: it says who plans it');
  await M.click('#ppSheet .sheet-close').catch(() => {});
  check(await until(M, () => { const e = document.getElementById('hsMeals'); return e && /You\u2019re cooking dinner today/.test(e.innerText); }), 'Maria\'s Home: "You\'re cooking dinner today"');
  await M.screenshot({ path: `${shots}/meals-390-maria.png` });

  // a wider screen: Monday to Sunday as columns
  const W = await session('abi-mac', 1440);
  await signIn(W, ABI);
  await until(W, () => !!document.querySelector('[data-pp-tab="home"]'), null, 20000);
  await W.click('[data-pp-tab="home"]');
  await until(W, () => !!document.getElementById('hsMeals'), null, 20000);
  await tap(W, '#hsMeals');
  check(await until(W, () => { const g = document.querySelector('.mp-grid'); return g && g.querySelectorAll('.mp-day-h').length === 7 && g.querySelectorAll('.mp-grid-who').length === 4; }), 'Mac: the week as Monday–Sunday columns, a band per person (and one for who\'s cooking)');
  check(await W.evaluate(() => { const g = document.querySelector('.mp-grid'); return [...g.querySelectorAll('.mp-grid-who')].some((x) => x.textContent === 'Cooking') && g.querySelectorAll('.mp-cook-cell').length === 21 && [...g.querySelectorAll('.mp-cook-cell')].some((x) => /Maria/.test(x.innerText)); }),
    'Mac: a Cooking band, Monday–Sunday, with Maria on tonight\'s dinner');
  check(await W.evaluate(() => { const s = document.getElementById('ppSheet'); return s.getBoundingClientRect().width > 900 && s.scrollWidth <= s.clientWidth + 1; }), 'Mac: the planner gets the width it needs, without sideways scrolling');
  await sleep(800);
  await W.screenshot({ path: `${shots}/meals-1440-abi.png` });

  for (const p of [S, A, M, W]) check(!p.errs.length, p.name + ': no page errors ' + p.errs.join(' | ').slice(0, 300));
  await b.close(); server.close();
  console.log(`\n${ok.length} passed, ${bad.length} failed`);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
