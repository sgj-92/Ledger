// The two-way calendar in the app (2026-12-11), end to end over the Auth and Firestore
// emulators, with the functions endpoint stood in: events in Today's Flow among Ledger's own
// things, all-day ones as chips, a read-only event sheet that links only to https, the first
// event on Plan's row, Settings → Calendars (accounts, which calendars show, Sync now), the
// days following the server live, and a partner who can't read any of it.
//
//   cd tests/e2e && npx firebase emulators:exec --only firestore,auth --project ledger-6aec3 \
//     --config ../../firebase.json "node calendar.test.js [shots-dir]"
const { chromium } = require('playwright');
const acceptConfirms = require('./confirm-sheet');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const shots = process.argv[2] || path.join(__dirname, 'shots');
fs.mkdirSync(shots, { recursive: true });
const PID = 'ledger-6aec3';
const PORT = 8965;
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
  const SHAUN = 'shaun@example.com', ABI = 'abi@example.com';
  const owner = await signUp(SHAUN), abi = await signUp(ABI);
  await put(`ledger_users/${owner}`, { role: 'owner', displayName: 'Shaun', email: SHAUN, createdAt: TODAY });
  await put(`ledger_users/${abi}`, { role: 'partner', displayName: 'Abi', email: ABI, createdAt: TODAY });
  await put('ledger_meta/presets', { prioritiesSeeded: true });
  // the day: two timed Actions of Ledger's, and the calendar's events around them
  await put('ledger_commitments/a1', { date: TODAY, originalDate: TODAY, title: 'Write the proposal', status: 'planned', category: 'work', time: '10:00', durationMin: 60, createdAt: TODAY + 'T07:00:00Z' });
  await put('ledger_commitments/a2', { date: TODAY, originalDate: TODAY, title: 'Gym', status: 'planned', category: 'training', time: '17:00', durationMin: 60, createdAt: TODAY + 'T07:01:00Z' });
  await put(`ledger_calendar_days/${TODAY}`, { date: TODAY, events: [
    { id: 'google:1', src: 'google', cal: 'Family', color: '#7aa561', title: 'Leo\'s sports day', allDay: true, start: null, end: null, location: null, link: 'https://calendar.google.com/e/1' },
    { id: 'microsoft:2', src: 'microsoft', cal: 'Calendar', color: null, title: 'Client call <b>bold</b>', allDay: false, start: '12:30', end: '13:15', location: 'Teams', link: 'https://outlook.office.com/e/2' },
    { id: 'google:3', src: 'google', cal: 'Shaun', color: '#5ea3cf', title: 'Dentist', allDay: false, start: '08:00', end: '08:30', location: 'High St', link: 'javascript:alert(1)' }
  ] });
  await put('ledger_meta/calendars', { lastSyncAt: new Date().toISOString(), lastError: null,
    google: { connected: true, account: 'shaun@gmail.example', calendars: [{ id: 'primary', name: 'Shaun', color: '#5ea3cf', primary: true, readOnly: false, show: true }, { id: 'family@group', name: 'Family', color: '#7aa561', primary: false, readOnly: true, show: true }] },
    microsoft: { connected: true, account: 'shaun@sj.example', calendar: true, calendars: [{ id: 'work', name: 'Calendar', primary: true, readOnly: false, show: true }] } });

  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  async function session(name, width){
    const mobile = width < 768;
    const ctx = await b.newContext({ viewport: { width, height: mobile ? 844 : 900 }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', timezoneId: 'Europe/London' });
    await ctx.route(/api\.github\.com/, r => r.abort());
    await ctx.route(/gstatic\.com\/firebasejs\/10\.12\.2\/(firebase-[a-z-]+\.js)/, r => {
      const f = r.request().url().match(/(firebase-[a-z-]+\.js)/)[1];
      r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(SDK + f) });
    });
    // the functions endpoint: a stand-in that records what the page asks
    await ctx.route(/cloudfunctions\.net\/connections|127\.0\.0\.1:5001\/.*\/connections/, async r => {
      const body = JSON.parse(r.request().postData() || '{}');
      calls.push(body.action);
      if (body.action === 'calendar_sync') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ accounts: ['google', 'microsoft'], days: 0, followed: 0, errors: [] }) });
      if (body.action === 'google_start') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: 'https://evil.example/steal' }) });
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    await ctx.addInitScript(() => { localStorage.setItem('ledger_emulator', '1'); });
    const p = await ctx.newPage(); p.errs = []; p.name = name;
    p.on('pageerror', e => p.errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|permission|Missing or insufficient|offline|net::ERR/i.test(m.text())) p.errs.push('console: ' + m.text()); });
    p.dialogs = []; await acceptConfirms(p, p.dialogs);
    return p;
  }
  const calls = [];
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

  const S = await session('shaun', 390);
  await signIn(S, SHAUN);
  await until(S, () => !!document.querySelector('.tab-btn[data-view="log"]'), null, 20000);
  await S.click('.tab-btn[data-view="log"]');
  await until(S, () => !!document.querySelector('[data-today-mode="flow"]'), null, 15000);
  await S.click('[data-today-mode="flow"]');
  check(await until(S, () => document.querySelectorAll('#todayFlow .tl-event').length === 2 && document.querySelectorAll('#flowList > .tl-row').length === 2, null, 15000), 'Flow: the two timed events are on the line, with Ledger\'s two Actions');
  const order = await S.evaluate(() => [...document.querySelectorAll('#flowList > .tl-row, #flowList > .tl-event')].map(e => e.classList.contains('tl-event') ? 'E:' + e.querySelector('.tl-title').textContent : 'A:' + (e.querySelector('[data-flow-title]') || {}).textContent));
  check(order.join(' | ') === 'E:Dentist | A:Write the proposal | E:Client call <b>bold</b> | A:Gym', 'Flow: events sit among Ledger\'s things in time order', order.join(' | '));
  check(await S.evaluate(() => !document.querySelector('#todayFlow b')), 'Flow: an event\'s title is text, never markup');
  check(await S.evaluate(() => { const c = document.querySelector('#todayFlow .tl-allday-chip'); return !!c && c.textContent === 'Leo\'s sports day'; }), 'Flow: an all-day event is a chip above the line');
  const meta = await S.evaluate(() => [...document.querySelectorAll('#todayFlow .tl-event .tl-meta')].map(e => e.textContent));
  check(meta[0] === 'Shaun · High St' && /12:30–13:15/.test(await S.evaluate(() => document.querySelectorAll('#todayFlow .tl-event .tl-when')[1].textContent)), 'Flow: its calendar, place and time', meta.join(' | '));
  // the focus block sits before the first event at or after its start, not after it (2026-12-14);
  // a long block, so it's still running whatever time the test runs
  await put(`ledger_plans/${TODAY}`, { date: TODAY, restDay: false, trainingTypes: [], meals: [], focusBlock: { time: '12:20', durationMin: 700, actionId: null, lockedAt: TODAY + 'T07:00:00Z' } });
  check(await until(S, () => {
    const rows = [...document.querySelectorAll('#flowList > .tl-row, #flowList > .tl-event, #flowList > .tl-block')];
    const b = rows.findIndex(e => e.classList.contains('tl-block')), c = rows.findIndex(e => e.classList.contains('tl-event') && /Client call/.test(e.textContent));
    return b > -1 && c === b + 1;
  }), 'Flow: the focus block sits before the event at or after its start');
  await put(`ledger_plans/${TODAY}`, { date: TODAY, restDay: false, trainingTypes: [], meals: [], focusBlock: null });
  await S.screenshot({ path: path.join(shots, 'cal-flow.png'), fullPage: false });
  // the event sheet: read only, a link only when it's https
  await tap(S, '#todayFlow .tl-event [data-cal-ev]');
  check(await until(S, () => document.getElementById('calEvTitle') && document.getElementById('calEvTitle').textContent === 'Dentist'), 'Event: tapping one opens it');
  check(await S.evaluate(() => !document.getElementById('calEvOpen')), 'Event: a link that isn\'t https is never offered');
  await tap(S, '#calEvClose'); await sleep(300);
  await S.evaluate(() => { const b = [...document.querySelectorAll('#todayFlow .tl-event [data-cal-ev]')][1]; b.click(); });
  check(await until(S, () => { const a = document.getElementById('calEvOpen'); return !!a && a.href === 'https://outlook.office.com/e/2' && a.textContent === 'Open in Outlook' && a.rel.indexOf('noopener') > -1; }),
    'Event: an Outlook one links to Outlook, safely');
  check(await S.evaluate(() => document.getElementById('calEvCal').textContent === 'Calendar · Outlook' && document.getElementById('calEvWhen').textContent === '12:30–13:15 · 45 min'), 'Event: its calendar and length');
  await S.screenshot({ path: path.join(shots, 'cal-event.png') });
  await tap(S, '#calEvClose'); await sleep(300);
  // Plan: the day's first event on its row
  await S.click('.tab-btn[data-view="plan"]');
  check(await until(S, d => { const e = document.querySelector('[data-pcal="' + d + '"]'); return !!e && e.textContent === '08:00 Dentist · +2 more'; }, TODAY), 'Plan: the day\'s row says its first event and how many more');
  await S.screenshot({ path: path.join(shots, 'cal-plan.png') });
  // Settings → Calendars
  await S.click('.tab-btn[data-view="me"]'); await S.click('[data-me-sub="focus"]');
  await S.locator('#openSettingsBtn').scrollIntoViewIfNeeded(); await S.click('#openSettingsBtn');
  await until(S, () => !!document.getElementById('setCalendars'));
  await tap(S, '#setCalendars');
  check(await until(S, () => document.getElementById('calGAcc') && document.getElementById('calGAcc').textContent === 'shaun@gmail.example' && document.getElementById('calMsAcc').textContent === 'shaun@sj.example'),
    'Settings: both accounts connected, with their names');
  const picks = await S.evaluate(() => [...document.querySelectorAll('[data-cal-pick]')].map(b => b.textContent.trim() + ':' + b.getAttribute('aria-checked')));
  check(picks.join(',') === 'Shaun:true,Family · read only:true,Calendar:true', 'Settings: each calendar with a switch, the family one marked read only', picks.join(','));
  await S.screenshot({ path: path.join(shots, 'cal-settings.png') });
  await tap(S, '[data-cal-pick="google|1"]');
  check(!!(await wait(async () => { const d = await get('ledger_meta/calendarPrefs'); return d && d.hidden && d.hidden['google:family@group'] === true; })), 'Settings: hiding a calendar is saved for the server');
  await tap(S, '[data-cal-pick="google|1"]');
  check(!!(await wait(async () => { const d = await get('ledger_meta/calendarPrefs'); return d && d.hidden && !d.hidden['google:family@group']; })), 'Settings: …and showing it again');
  await tap(S, '#calSync');
  check(await until(S, () => /Calendars synced/.test((document.querySelector('.pin-toast') || {}).textContent || '')) && calls.includes('calendar_sync'), 'Settings: Sync now asks the server and says so');
  // a hidden Google calendar disappears as soon as the server rewrites the day
  await put(`ledger_calendar_days/${TODAY}`, { date: TODAY, events: [] });
  await tap(S, '#sheetCloseBtn'); await sleep(400);
  await S.click('.tab-btn[data-view="log"]');
  await S.click('[data-today-mode="flow"]');
  check(await until(S, () => !document.querySelector('#todayFlow .tl-event') && !document.querySelector('#todayFlow .tl-allday-chip')), 'Flow: the events follow the server\'s day live');
  // a sign-in link that isn't Google's is never followed
  await put('ledger_meta/calendars', { google: { connected: false, calendars: [] }, microsoft: { connected: false } });
  await S.click('.tab-btn[data-view="me"]'); await S.click('[data-me-sub="focus"]');
  await S.locator('#openSettingsBtn').scrollIntoViewIfNeeded(); await S.click('#openSettingsBtn');
  await until(S, () => !!document.getElementById('setCalendars'));
  await tap(S, '#setCalendars');
  await until(S, () => !!document.getElementById('calGOn'));
  await tap(S, '#calGOn');
  check(await until(S, () => /Couldn/.test((document.querySelector('.pin-toast') || {}).textContent || '')) && /index\.html/.test(S.url()), 'Settings: a sign-in link that isn\'t Google\'s is refused');

  // the partner never reads the calendar
  const A = await session('abi', 390);
  await signIn(A, ABI);
  await sleep(4000);
  const abiCal = await A.evaluate(async (d) => {
    try { await firebase.firestore().collection('ledger_calendar_days').doc(d).get(); return 'read'; } catch (e){ return e.code || 'denied'; }
  }, TODAY);
  check(abiCal !== 'read', 'Partner: cannot read the calendar', abiCal);

  check(!S.errs.length, 'no page errors', S.errs.join(' | '));
  await b.close(); server.close();
  console.log(`\n${ok.length} passed, ${bad.length} failed`);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
