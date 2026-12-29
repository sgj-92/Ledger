// Ledger — the two-way calendar, the server half (functions/calendar.js), against the
// Firestore emulator with a stand-in Google and Microsoft that keep calendars in memory.
// Google sign-in (owner only, one-time state, tokens on the server); the events he shows
// land by day, in his time zone, without the Ledger calendar's own; Ledger's timed things go
// to a "Ledger" calendar in both accounts and follow every change; a move, rename or delete
// in a Ledger calendar comes back to Ledger; nothing is written twice; a Microsoft connection
// made before calendars is left alone and says it needs connecting again.
//
//   cd functions && npx firebase emulators:exec --only firestore --project demo-ledger --config ../firebase.json "node ../tests/functions/calendar.test.js"

const path = require('path');
const fnDir = path.join(__dirname, '../../functions');
const admin = require(path.join(fnDir, 'node_modules/firebase-admin'));
const { createCalendar, localToUtc, utcToLocal } = require(path.join(fnDir, 'calendar.js'));

admin.initializeApp({ projectId: 'demo-ledger' });
const db = admin.firestore();

let passed = 0, failed = 0;
function check(cond, name, extra) {
  if (cond) { passed++; console.log('PASS ' + name); }
  else { failed++; console.log('FAIL ' + name + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); }
}
const OWNER = 'owner-1', PARTNER = 'abi-1';
const GID = '123-abc.apps.googleusercontent.com', MSID = '11111111-2222-3333-4444-555555555555';
let NOW = new Date('2026-06-10T08:00:00Z');       // summer: London is UTC+1

// ---- the stand-ins ----
const G = { cals: { primary: { id: 'primary', summary: 'Shaun', primary: true, accessRole: 'owner', events: {} },
                    family: { id: 'family@group', summary: 'Family', accessRole: 'reader', events: {} } }, n: 0, writes: 0 };
const M = { cals: { work: { id: 'work', name: 'Calendar', isDefaultCalendar: true, canEdit: true, events: {} } }, n: 0, writes: 0 };
let gRevoked = false, gDown = '';
const json = (status, j) => ({ ok: status < 300, status, json: async () => j });
function inWindow(ev, min, max) { const s = ev.start.dateTime || ev.start.date; return s < max && (ev.end.dateTime || ev.end.date) > min; }
async function fakeFetch(url, init) {
  init = init || {};
  const u = new URL(url), method = init.method || 'GET';
  const form = init.body && /urlencoded/.test((init.headers || {})['content-type'] || '') ? Object.fromEntries(new URLSearchParams(init.body)) : null;
  const body = init.body && !form ? JSON.parse(init.body) : null;
  // Google
  if (u.host === 'oauth2.googleapis.com' && gDown === 'token') return json(503, { error: 'unavailable' });
  if (u.host === 'oauth2.googleapis.com') {
    if (form.client_secret !== 'gsecret') return json(401, { error: 'invalid_client' });
    if (form.grant_type === 'authorization_code') {
      if (form.code !== 'good-code') return json(400, { error: 'invalid_grant' });
      const idt = 'x.' + Buffer.from(JSON.stringify({ email: 'shaun@gmail.example' })).toString('base64') + '.y';
      return json(200, { access_token: 'gat', refresh_token: 'grt', id_token: idt });
    }
    if (gRevoked) return json(400, { error: 'invalid_grant' });
    return json(200, { access_token: 'gat' });
  }
  if (u.host === 'www.googleapis.com') {
    const p = decodeURIComponent(u.pathname.replace('/calendar/v3', ''));
    if (p === '/users/me/calendarList' && gDown === 'list') return json(500, { error: 'oops' });
    if (p === '/users/me/calendarList') return json(200, { items: Object.values(G.cals).map((c) => ({ id: c.id, summary: c.summary, primary: c.primary, accessRole: c.accessRole, backgroundColor: c.color })) });
    if (p === '/calendars' && method === 'POST') { const id = 'ledger@group'; G.cals.ledger = { id, summary: body.summary, accessRole: 'owner', events: {} }; return json(200, { id }); }
    let m = /^\/calendars\/([^/]+)\/events$/.exec(p);
    if (m) {
      const cal = Object.values(G.cals).find((c) => c.id === m[1]);
      if (!cal) return json(404, {});
      if (method === 'POST') { G.writes++; const id = 'g' + (++G.n); cal.events[id] = Object.assign({ id, status: 'confirmed', htmlLink: 'https://calendar.google.com/e/' + id }, body); return json(200, { id }); }
      const min = u.searchParams.get('timeMin'), max = u.searchParams.get('timeMax');
      return json(200, { items: Object.values(cal.events).filter((e) => inWindow(e, min, max)) });
    }
    m = /^\/calendars\/([^/]+)\/events\/([^/]+)$/.exec(p);
    if (m) {
      const cal = Object.values(G.cals).find((c) => c.id === m[1]);
      const ev = cal && cal.events[m[2]];
      if (!ev) return json(404, {});
      G.writes++;
      if (method === 'DELETE') { delete cal.events[m[2]]; return { ok: true, status: 204, json: async () => ({}) }; }
      Object.assign(ev, body); return json(200, ev);
    }
  }
  // Microsoft
  if (u.host === 'login.microsoftonline.com') return json(200, { access_token: 'mat', refresh_token: 'mrt2' });
  if (u.host === 'graph.microsoft.com') {
    const p = decodeURIComponent(u.pathname.replace('/v1.0', ''));
    if (p === '/me/calendars' && method === 'GET') return json(200, { value: Object.values(M.cals).map((c) => ({ id: c.id, name: c.name, isDefaultCalendar: c.isDefaultCalendar, canEdit: c.canEdit })) });
    if (p === '/me/calendars' && method === 'POST') { M.cals.ledger = { id: 'mledger', name: body.name, canEdit: true, events: {} }; return json(200, { id: 'mledger' }); }
    let m = /^\/me\/calendars\/([^/]+)\/(events|calendarView)$/.exec(p);
    if (m) {
      const cal = Object.values(M.cals).find((c) => c.id === m[1]);
      if (m[2] === 'events') { M.writes++; const id = 'm' + (++M.n); cal.events[id] = Object.assign({ id, webLink: 'https://outlook.office.com/e/' + id }, body); return json(200, { id }); }
      const min = u.searchParams.get('startDateTime').replace('.000Z', ''), max = u.searchParams.get('endDateTime').replace('.000Z', '');
      return json(200, { value: Object.values(cal.events).filter((e) => e.start.dateTime < max && e.end.dateTime > min) });
    }
    m = /^\/me\/events\/([^/]+)$/.exec(p);
    if (m) {
      const cal = Object.values(M.cals).find((c) => c.events[m[1]]);
      if (!cal) return json(404, {});
      M.writes++;
      if (method === 'DELETE') { delete cal.events[m[1]]; return { ok: true, status: 204, json: async () => ({}) }; }
      Object.assign(cal.events[m[1]], body); return json(200, {});
    }
  }
  return json(404, { error: 'unknown ' + url });
}
const cal = createCalendar({ db, fetch: fakeFetch, now: () => NOW, appUrl: 'https://ledger.sgj.luxe/',
  google: { clientId: GID, clientSecret: 'gsecret', redirectUri: 'https://x.cloudfunctions.net/googleCallback' }, msClientId: MSID });
const day = async (d) => ((await db.collection('ledger_calendar_days').doc(d).get()).data() || {}).events || [];
const act = async (id) => (await db.collection('ledger_commitments').doc(id).get()).data();
const ledgerEvents = (who) => Object.values((who === 'g' ? G.cals.ledger : M.cals.ledger || {}).events || {});

(async () => {
  await db.collection('ledger_users').doc(OWNER).set({ role: 'owner' });
  await db.collection('ledger_users').doc(PARTNER).set({ role: 'partner' });
  await db.collection('ledger_meta').doc('reminders').set({ tz: 'Europe/London' });

  // ---- time zone ----
  check(localToUtc('2026-06-10', '10:00', 'Europe/London').toISOString() === '2026-06-10T09:00:00.000Z', 'time: 10:00 in London in June is 09:00Z');
  check(localToUtc('2026-12-10', '10:00', 'Europe/London').toISOString() === '2026-12-10T10:00:00.000Z', 'time: …and 10:00Z in December');
  check(utcToLocal(new Date('2026-06-10T23:30:00Z'), 'Europe/London').date === '2026-06-11', 'time: 23:30Z in June is the next day in London');

  // ---- Google sign-in ----
  let out = await cal.googleStart(PARTNER);
  check(out.status === 403, 'Google: only the owner can connect');
  out = await cal.googleStart(OWNER);
  const auth = new URL(out.body.url);
  check(out.status === 200 && auth.host === 'accounts.google.com' && auth.searchParams.get('access_type') === 'offline' && /auth\/calendar/.test(auth.searchParams.get('scope')) && !/gsecret/.test(out.body.url),
    'Google: a sign-in link, offline, with the calendar scope and no secret in it');
  const state = auth.searchParams.get('state');
  out = await cal.googleCallback({ state: 'x'.repeat(24), code: 'good-code', scope: 'email https://www.googleapis.com/auth/calendar' });
  check(/connected=failed/.test(out.redirect), 'Google: an unknown state is refused');
  out = await cal.googleCallback({ state, code: 'good-code', scope: 'openid email https://www.googleapis.com/auth/calendar' });
  const gconn = (await db.collection('ledger_connections').doc('google').get()).data();
  check(/connected=google/.test(out.redirect) && gconn.refreshToken === 'grt' && gconn.account === 'shaun@gmail.example', 'Google: connected, the token on the server, the account named', out.redirect);
  out = await cal.googleCallback({ state, code: 'good-code' });
  check(/connected=failed/.test(out.redirect), 'Google: a state works once');
  const m1 = (await db.collection('ledger_meta').doc('calendars').get()).data();
  check(m1.google.connected && !JSON.stringify(m1).includes('grt'), 'Google: the app sees connected and the account, never the token');

  // a Microsoft connection from before calendars: left alone
  await db.collection('ledger_connections').doc('microsoft').set({ uid: OWNER, refreshToken: 'mrt', account: 'shaun@sj.example', scopes: 'offline_access User.Read Mail.Read Chat.Read' });

  // ---- what he shows comes in, by day ----
  G.cals.primary.events.e1 = { id: 'e1', summary: 'Dentist', status: 'confirmed', start: { dateTime: '2026-06-10T13:00:00Z' }, end: { dateTime: '2026-06-10T13:45:00Z' }, location: 'High St', htmlLink: 'https://calendar.google.com/e1' };
  G.cals.primary.events.e2 = { id: 'e2', summary: 'Declined thing', status: 'confirmed', attendees: [{ self: true, responseStatus: 'declined' }], start: { dateTime: '2026-06-10T15:00:00Z' }, end: { dateTime: '2026-06-10T16:00:00Z' } };
  G.cals.family.events.f1 = { id: 'f1', summary: 'Leo\'s party', status: 'confirmed', start: { date: '2026-06-13' }, end: { date: '2026-06-15' } };
  G.cals.primary.events.e3 = { id: 'e3', summary: 'Red-eye', status: 'confirmed', start: { dateTime: '2026-06-11T21:00:00Z' }, end: { dateTime: '2026-06-12T05:00:00Z' } };
  out = await cal.sync();
  let d10 = await day('2026-06-10');
  check(out.accounts.join() === 'google' && d10.length === 1 && d10[0].title === 'Dentist' && d10[0].start === '14:00' && d10[0].end === '14:45' && d10[0].cal === 'Shaun' && d10[0].location === 'High St',
    'In: an event lands on its day in London time, with its calendar and place; a declined one does not', d10);
  const d13 = await day('2026-06-13'), d14 = await day('2026-06-14'), d15 = await day('2026-06-15');
  check(d13.length === 1 && d13[0].allDay && d14.length === 1 && !d15.length && d13[0].cal === 'Family', 'In: an all-day event on each of its days, from the shared calendar');
  const d11 = await day('2026-06-11'), d12 = await day('2026-06-12');
  check(d11.length === 1 && d11[0].start === '22:00' && d11[0].end === '24:00' && d12.length === 1 && d12[0].start === '00:00' && d12[0].end === '06:00' && d12[0].cont,
    'In: an event over midnight is split across the two days', [d11, d12]);
  const m2 = (await db.collection('ledger_meta').doc('calendars').get()).data();
  check(m2.google.calendars.length === 2 && m2.google.calendars.every((c) => c.show) && m2.google.calendars.find((c) => c.name === 'Family').readOnly,
    'In: the calendars listed for Settings, all shown, the family one read only (the Ledger calendar not listed)', m2.google.calendars);
  check(m2.microsoft && m2.microsoft.calendar === false && m2.microsoft.needsReconnect, 'Microsoft: connected before calendars, so it says to connect again', m2.microsoft);
  check(!!G.cals.ledger && G.cals.ledger.summary === 'Ledger', 'Out: a "Ledger" calendar is made in Google');

  // hidden calendar
  await db.collection('ledger_meta').doc('calendarPrefs').set({ hidden: { 'google:family@group': true } });
  await cal.sync();
  check(!(await day('2026-06-13')).length, 'In: a hidden calendar\'s events leave Ledger');
  await db.collection('ledger_meta').doc('calendarPrefs').set({ hidden: {} });

  // ---- calendars shared with Home (2026-12-28) ----
  const homeEvs = async () => (await db.collection('ledger_home_events').where('homeId', '==', OWNER).get()).docs.map((d) => Object.assign({ id: d.id }, d.data()));
  await db.collection('ledger_home_members').doc(OWNER).set({ homeId: OWNER, role: 'admin', status: 'active' });
  // other suites leave owners behind in the same emulator (the Deploy Firebase run, 2026-12-29): Home follows whoever connected
  await db.collection('ledger_users').doc('another-owner').set({ role: 'owner' });
  await db.collection('ledger_home_members').doc('another-owner').set({ homeId: 'another-home', role: 'admin', status: 'active' });
  await db.collection('ledger_home_events').doc('mine1').set({ homeId: OWNER, title: 'Netball kit', date: '2026-06-12', source: 'home', createdByUid: PARTNER });
  await cal.sync();
  check(!(await homeEvs()).some((e) => e.source === 'calendar'), 'Home: nothing is shared until he chooses a calendar');
  await db.collection('ledger_meta').doc('calendarPrefs').set({ hidden: {}, homeShared: { 'google:family@group': true } });
  G.cals.family.events.f2 = { id: 'f2', summary: 'Swimming', status: 'confirmed', location: 'Leisure centre', start: { dateTime: '2026-06-11T16:00:00Z' }, end: { dateTime: '2026-06-11T17:00:00Z' } };
  out = await cal.sync();
  let he = await homeEvs();
  const party = he.find((e) => e.title === 'Leo\'s party'), swim = he.find((e) => e.title === 'Swimming');
  check(party && party.source === 'calendar' && party.date === '2026-06-13' && party.endDate === '2026-06-14' && party.time === null && party.calendarName === 'Family',
    'Home: a shared calendar\'s all-day event, with its last day', party);
  check(swim && swim.date === '2026-06-11' && swim.time === '17:00' && swim.endTime === '18:00' && !('location' in swim) && !('link' in swim),
    'Home: a timed one in London time, title and time only (no place, no link)', swim);
  check(!he.some((e) => e.title === 'Dentist'), 'Home: a calendar not shared stays private');
  check(he.some((e) => e.id === 'mine1'), 'Home: events added at Home are left alone');
  const hw0 = out.home;
  out = await cal.sync();
  check(out.home === 0 && hw0 > 0, 'Home: the same again writes nothing', [hw0, out.home]);
  G.cals.family.events.f2.summary = 'Swimming lesson';
  delete G.cals.family.events.f1;
  await cal.sync();
  he = await homeEvs();
  check(he.some((e) => e.title === 'Swimming lesson') && !he.some((e) => e.title === 'Leo\'s party'), 'Home: a change follows, and a deleted event goes');
  gDown = 'list';
  await cal.sync();
  check((await homeEvs()).some((e) => e.title === 'Swimming lesson'), 'Home: a sync that fails keeps what Home has');
  gDown = 'token';
  await cal.sync();
  check((await homeEvs()).some((e) => e.title === 'Swimming lesson'), 'Home: …and so does Google being out of reach');
  gDown = '';
  await db.collection('ledger_meta').doc('calendarPrefs').set({ hidden: { 'google:family@group': true }, homeShared: { 'google:family@group': true } });
  await cal.sync();
  check((await homeEvs()).some((e) => e.title === 'Swimming lesson') && !(await day('2026-06-11')).some((e) => e.title === 'Swimming lesson'),
    'Home: hidden from his Ledger but shared, it still reaches Home');
  await db.collection('ledger_meta').doc('calendarPrefs').set({ hidden: {}, homeShared: {} });
  await cal.sync();
  he = await homeEvs();
  check(!he.some((e) => e.source === 'calendar') && he.some((e) => e.id === 'mine1'), 'Home: unshared, its events leave Home; Home\'s own stay');
  delete G.cals.family.events.f2;
  G.cals.family.events.f1 = { id: 'f1', summary: 'Leo\'s party', status: 'confirmed', start: { date: '2026-06-13' }, end: { date: '2026-06-15' } };

  // ---- Microsoft, now with calendars ----
  await db.collection('ledger_connections').doc('microsoft').set({ scopes: 'offline_access User.Read Mail.Read Chat.Read Calendars.ReadWrite' }, { merge: true });
  M.cals.work.events.w1 = { id: 'w1', subject: 'Client call', start: { dateTime: '2026-06-10T10:00:00.0000000' }, end: { dateTime: '2026-06-10T11:00:00.0000000' }, isAllDay: false, location: { displayName: 'Teams' }, webLink: 'https://outlook.office.com/w1' };
  out = await cal.sync();
  d10 = await day('2026-06-10');
  check(out.accounts.join() === 'google,microsoft' && d10.length === 2 && d10[0].title === 'Client call' && d10[0].start === '11:00' && d10[0].src === 'microsoft',
    'In: Outlook\'s events too, in order, in London time', d10);
  check(!!M.cals.ledger, 'Out: a "Ledger" calendar is made in Outlook');
  const msConn = (await db.collection('ledger_connections').doc('microsoft').get()).data();
  check(msConn.refreshToken === 'mrt2', 'Microsoft: a rotated refresh token is kept');

  // ---- Ledger's timed things go out ----
  const A1 = { date: '2026-06-10', title: 'Send the proposal', time: '09:30', durationMin: 45, status: 'planned', category: 'work' };
  await db.collection('ledger_commitments').doc('a1').set(A1);
  out = await cal.pushAction('a1', A1);
  let ge = ledgerEvents('g'), me = ledgerEvents('m');
  check(out.google === 'created' && out.microsoft === 'created' && ge.length === 1 && me.length === 1, 'Out: an Action with a time becomes an event in both Ledger calendars', out);
  check(ge[0].summary === 'Send the proposal' && ge[0].start.dateTime === '2026-06-10T08:30:00.000Z' && ge[0].end.dateTime === '2026-06-10T09:15:00.000Z' && /openAction=a1/.test(ge[0].description),
    'Out: its title, its time in London (08:30Z), its length, and a link back', ge[0]);
  check(me[0].start.dateTime === '2026-06-10T08:30:00.000' && me[0].start.timeZone === 'UTC', 'Out: Outlook gets it in UTC', me[0].start);
  const writes = G.writes + M.writes;
  out = await cal.pushAction('a1', A1);
  check(out.google === 'same' && out.microsoft === 'same' && G.writes + M.writes === writes, 'Out: the same again writes nothing');
  const A1b = Object.assign({}, A1, { time: '11:00', title: 'Send the Henderson proposal' });
  await db.collection('ledger_commitments').doc('a1').set(A1b);
  out = await cal.pushAction('a1', A1b);
  ge = ledgerEvents('g');
  check(out.google === 'updated' && ge.length === 1 && ge[0].start.dateTime === '2026-06-10T10:00:00.000Z' && ge[0].summary === 'Send the Henderson proposal', 'Out: a new time and name update the same event', out);
  await db.collection('ledger_commitments').doc('a2').set({ date: '2026-06-10', title: 'No time', status: 'planned' });
  out = await cal.pushAction('a2', { date: '2026-06-10', title: 'No time', status: 'planned' });
  check(out.skipped, 'Out: an Action with no time stays out of the calendars');
  out = await cal.pushAction('a1', Object.assign({}, A1b, { status: 'completed' }));
  check(ledgerEvents('g')[0].summary === '✓ Send the Henderson proposal', 'Out: done shows as ✓');
  await db.collection('ledger_commitments').doc('a1').set(A1b);
  await cal.pushAction('a1', A1b);

  // the focus block and training
  const P = { focusBlock: { time: '14:30', durationMin: 90, actionId: 'a1' }, trainingTypes: ['resistance', 'padel'],
    trainingDetails: { resistance: { activityTime: '18:00', durationMin: 60 }, padel: {} } };
  await db.collection('ledger_plans').doc('2026-06-10').set(P);
  out = await cal.pushPlan('2026-06-10', P);
  ge = ledgerEvents('g');
  check(ge.some((e) => e.summary === 'Focus block · Send the Henderson proposal' && e.start.dateTime === '2026-06-10T13:30:00.000Z') &&
        ge.some((e) => e.summary === 'Strength' && e.start.dateTime === '2026-06-10T17:00:00.000Z') && !ge.some((e) => e.summary === 'Padel'),
    'Out: the focus block and timed training go out; training with no time does not', ge.map((e) => e.summary));
  const P2 = Object.assign({}, P, { focusBlock: null });
  await db.collection('ledger_plans').doc('2026-06-10').set(P2);
  out = await cal.pushPlan('2026-06-10', P2);
  check(!ledgerEvents('g').some((e) => /Focus block/.test(e.summary)) && !ledgerEvents('m').some((e) => /Focus block/.test(e.subject)), 'Out: clearing the focus block removes its events');

  // ---- a change in a Ledger calendar comes back ----
  const gA1 = ledgerEvents('g').find((e) => /Henderson/.test(e.summary));
  gA1.start = { dateTime: '2026-06-11T12:00:00.000Z' }; gA1.end = { dateTime: '2026-06-11T13:00:00.000Z' }; gA1.summary = 'Send the final proposal';
  out = await cal.sync();
  let a1 = await act('a1');
  check(a1.date === '2026-06-11' && a1.time === '13:00' && a1.durationMin === 60 && a1.title === 'Send the final proposal' && a1.moveCount === 1 && a1.originalDate === '2026-06-10',
    'Back: moved and renamed in Google, the Action follows (day, time, length, name, a counted move)', a1);
  await cal.pushAction('a1', a1);           // the trigger the Ledger write fires
  const mA1 = ledgerEvents('m').find((e) => /final|Henderson/.test(e.subject));
  check(mA1 && mA1.subject === 'Send the final proposal' && mA1.start.dateTime === '2026-06-11T12:00:00.000', 'Back: …and Outlook\'s copy follows Ledger', mA1);
  const w0 = G.writes;
  await cal.sync();
  check(G.writes === w0 && (await act('a1')).moveCount === 1, 'Back: the next sync changes nothing (no echo)');
  // deleted in Outlook: the Action loses its time, and the Google copy goes
  delete M.cals.ledger.events[mA1.id];
  await cal.sync();
  a1 = await act('a1');
  check(a1.time === null && a1.title === 'Send the final proposal', 'Back: deleted in Outlook, the Action keeps going without a time', a1);
  await cal.pushAction('a1', a1);
  check(!ledgerEvents('g').some((e) => /final/.test(e.summary)), 'Back: …and its Google event is removed');
  // training moved to another day keeps its Ledger day, at the new time
  const gT = ledgerEvents('g').find((e) => e.summary === 'Strength');
  gT.start = { dateTime: '2026-06-12T06:00:00.000Z' }; gT.end = { dateTime: '2026-06-12T06:45:00.000Z' };
  await cal.sync();
  const p10 = (await db.collection('ledger_plans').doc('2026-06-10').get()).data();
  const gT2 = ledgerEvents('g').find((e) => e.summary === 'Strength');
  check(p10.trainingDetails.resistance.activityTime === '07:00' && p10.trainingDetails.resistance.durationMin === 45 && gT2.start.dateTime === '2026-06-10T06:00:00.000Z',
    'Back: training dragged to another day takes the new time but stays on its Ledger day, and the event goes back', [p10.trainingDetails.resistance, gT2.start]);

  // ---- reconcile: something Ledger has that never went out ----
  await db.collection('ledger_commitments').doc('a3').set({ date: '2026-06-12', title: 'Gym bag', time: '07:15', status: 'planned' });
  await cal.sync();
  check(ledgerEvents('g').some((e) => e.summary === 'Gym bag') && ledgerEvents('m').some((e) => e.subject === 'Gym bag'), 'Sync: anything timed in Ledger that wasn\'t out yet goes out');
  await db.collection('ledger_commitments').doc('a3').delete();
  await cal.sync();
  check(!ledgerEvents('g').some((e) => e.summary === 'Gym bag'), 'Sync: …and a deleted Action\'s event is removed');

  // ---- Sync now, and revoked Google ----
  out = await cal.sync({ uid: PARTNER });
  check(out.status === 403, 'Sync now: only the owner');
  gRevoked = true;
  out = await cal.sync({ uid: OWNER });
  const m3 = (await db.collection('ledger_meta').doc('calendars').get()).data();
  check(out.status === 200 && out.body.accounts.join() === 'microsoft' && m3.google.connected === false && m3.google.expired, 'Google revoked: disconnected cleanly, Outlook carries on', m3.google);
  out = await cal.googleDisconnect(OWNER);
  check(out.status === 200 && !(await db.collection('ledger_connections').doc('google').get()).exists, 'Google: disconnect removes the token');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
