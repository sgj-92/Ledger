// Ledger — the two-way calendar (2026-12-11, docs/CALENDAR.md).
//
// Shaun: "Ledger is becoming like a mission control … a 2-way calendar would be beneficial".
// His answers: both ways, with a calendar called "Ledger"; Google (personal), Microsoft 365
// (work) and a shared family calendar (read only).
//
// - IN: the events of the calendars he shows, from today − 7 to today + 60 days, become
//   ledger_calendar_days/<date> (owner read only; only this server writes). Today's Flow
//   and Plan read them. Nothing is written back to those calendars.
// - OUT: Ledger's timed things go to a "Ledger" calendar in each connected account:
//   Actions with a time, the day's focus block, and planned training with a time. Each one
//   is remembered in ledger_sync/cal_<provider>_<key> (server only): its event id and what
//   was last written, so a write is never repeated and nothing echoes.
// - BACK: an event in a Ledger calendar moved or renamed there moves or renames the Ledger
//   thing; deleted there, the thing loses its time (it isn't deleted).
// - When: Ledger → calendars at once (Firestore triggers); calendars → Ledger every five
//   minutes, and on "Sync now".
//
// Sign-in: Google is OAuth 2.0 for a web server (its client secret is in Secret Manager);
// the refresh token lives only in ledger_connections/google. Microsoft reuses the Comms
// connection (connect.js), once it has been granted Calendars.ReadWrite. The app sees only
// ledger_meta/calendars: what's connected, the calendars, and when it last synced. Its one
// setting is ledger_meta/calendarPrefs.hidden: { "<provider>:<calendar id>": true }.

const crypto = require('crypto');
const { FieldPath } = require('firebase-admin/firestore');

const G_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const G_TOKEN = 'https://oauth2.googleapis.com/token';
const GCAL = 'https://www.googleapis.com/calendar/v3';
const G_SCOPES = 'openid email https://www.googleapis.com/auth/calendar';
const MS_AUTH = 'https://login.microsoftonline.com/common/oauth2/v2.0';
const GRAPH = 'https://graph.microsoft.com/v1.0';
const MS_CAL = 'Calendars.ReadWrite';
const CONN = 'ledger_connections', SYNC = 'ledger_sync', DAYS = 'ledger_calendar_days', HOME_EVENTS = 'ledger_home_events';
const STATE_TTL_MS = 10 * 60 * 1000;
const PAST_DAYS = 7, AHEAD_DAYS = 60, OUT_PAST_DAYS = 1;
const LEDGER_NAME = 'Ledger';
const TYPE_LABEL = { padel: 'Padel', resistance: 'Strength', cardio: 'Cardio', hiit: 'HIIT', yoga: 'Yoga' };
const MAX_EVENTS_DAY = 60;

const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hhmm = (t) => (typeof t === 'string' && /^\d{2}:\d{2}$/.test(t) ? t : null);
const clip = (t, n) => { const s = String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// ---- time: Ledger's times are local "HH:MM" in Shaun's time zone ----
function partsIn(tz, d) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const o = {};
  f.formatToParts(d).forEach((p) => { o[p.type] = p.value; });
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour, mi: +o.minute, s: +o.second };
}
function offsetMin(tz, d) {
  const p = partsIn(tz, d);
  return Math.round((Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - d.getTime()) / 60000);
}
// "2026-06-01" + "10:00" in Europe/London → the instant (09:00Z in summer)
function localToUtc(dateStr, time, tz) {
  const [y, m, d] = dateStr.split('-').map(Number), [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let t = guess - offsetMin(tz, new Date(guess)) * 60000;
  t = guess - offsetMin(tz, new Date(t)) * 60000;
  return new Date(t);
}
function utcToLocal(d, tz) {
  const p = partsIn(tz, d), z = (n) => String(n).padStart(2, '0');
  return { date: p.y + '-' + z(p.m) + '-' + z(p.d), time: z(p.h) + ':' + z(p.mi) };
}
function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function createCalendar(deps) {
  const db = deps.db;
  const http = deps.fetch;
  const clock = deps.now || (() => new Date());
  const log = deps.log || (() => {});
  const random = deps.random || ((n) => b64url(crypto.randomBytes(n)));
  const appUrl = deps.appUrl || 'https://ledger.sgj.luxe/';
  const google = deps.google || {};
  const msClientId = deps.msClientId || '';
  const googleReady = () => !!(google.clientId && google.clientSecret && /\.apps\.googleusercontent\.com$/.test(google.clientId));

  async function isOwner(uid) {
    if (!uid) return false;
    const d = await db.collection('ledger_users').doc(uid).get();
    return d.exists && (d.data() || {}).role === 'owner';
  }
  const meta = (patch) => db.collection('ledger_meta').doc('calendars').set(patch, { merge: true });
  async function ownerTz() {
    const r = await db.collection('ledger_meta').doc('reminders').get();
    const tz = r.exists ? (r.data() || {}).tz : null;
    try { if (tz) { new Intl.DateTimeFormat('en-GB', { timeZone: tz }); return tz; } } catch (e) { /* fall through */ }
    return 'Europe/London';
  }

  async function form(url, fields) {
    const r = await http(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error_description || j.error || ('token ' + r.status)); e.code = j.error; throw e; }
    return j;
  }
  async function api(token, method, url, body, headers) {
    const init = { method, headers: Object.assign({ authorization: 'Bearer ' + token }, headers || {}) };
    if (body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(body); }
    const r = await http(url, init);
    if (r.status === 204) return {};
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error((j.error && (j.error.message || j.error)) || (method + ' ' + r.status)); e.status = r.status; throw e; }
    return j;
  }

  // ---- Google sign-in ----
  async function googleStart(uid) {
    if (!(await isOwner(uid))) return { status: 403, body: { error: 'Only Ledger\'s owner can connect a calendar.' } };
    if (!googleReady()) return { status: 503, body: { error: 'Google Calendar isn\'t set up for Ledger yet.' } };
    const state = random(24);
    await db.collection(CONN).doc('_gstate_' + state).set({ uid, createdAt: clock().toISOString() });
    const q = new URLSearchParams({
      client_id: google.clientId, response_type: 'code', redirect_uri: google.redirectUri, scope: G_SCOPES,
      access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state
    });
    return { status: 200, body: { url: G_AUTH + '?' + q.toString() } };
  }
  async function googleCallback(query) {
    const back = (v) => ({ redirect: appUrl + (appUrl.indexOf('?') === -1 ? '?' : '&') + 'connected=' + v });
    const state = String((query && query.state) || '');
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(state)) return back('failed');
    const ref = db.collection(CONN).doc('_gstate_' + state);
    const snap = await ref.get();
    if (!snap.exists) return back('failed');
    const st = snap.data() || {};
    await ref.delete();
    if (clock().getTime() - Date.parse(st.createdAt || 0) > STATE_TTL_MS) return back('failed');
    if (query.error || !query.code) return back(query.error === 'access_denied' ? 'cancelled' : 'failed');
    if (!(await isOwner(st.uid))) return back('failed');
    if (String(query.scope || G_SCOPES).indexOf('auth/calendar') === -1) return back('failed');
    try {
      const t = await form(G_TOKEN, { client_id: google.clientId, client_secret: google.clientSecret, grant_type: 'authorization_code',
        code: String(query.code), redirect_uri: google.redirectUri });
      if (!t.refresh_token || !t.access_token) return back('failed');
      let account = 'Google';
      try {
        const payload = JSON.parse(Buffer.from(String(t.id_token || '').split('.')[1] || '', 'base64').toString('utf8') || '{}');
        if (payload.email) account = String(payload.email).slice(0, 120);
      } catch (e) { /* the account's name is a nicety */ }
      const now = clock().toISOString();
      await db.collection(CONN).doc('google').set({ uid: st.uid, refreshToken: t.refresh_token, account, connectedAt: now, ledgerCalendarId: null });
      await meta({ google: { connected: true, account, connectedAt: now, expired: false } });
      return back('google');
    } catch (e) {
      log('google connect failed', e && e.message);
      return back('failed');
    }
  }
  async function googleDisconnect(uid) {
    if (!(await isOwner(uid))) return { status: 403, body: { error: 'Only Ledger\'s owner can do that.' } };
    await db.collection(CONN).doc('google').delete();
    await dropLinks('google');
    await meta({ google: { connected: false, account: null, calendars: [] } });
    return { status: 200, body: { ok: true } };
  }
  async function dropLinks(provider) {
    const snap = await db.collection(SYNC).where('provider', '==', provider).where('kind', 'in', ['action', 'focusBlock', 'training']).get();
    const b = db.batch();
    snap.docs.forEach((d) => b.delete(d.ref));
    if (!snap.empty) await b.commit();
  }

  // ---- the accounts ----
  // Each provider: { name, cal(id), calendars(), ledgerCalendar(list), events(calId, from, to),
  // create(calId, ev), update(calId, id, ev), remove(calId, id) }, or null when not usable.
  async function googleProvider() {
    if (!googleReady()) return null;
    const ref = db.collection(CONN).doc('google');
    const snap = await ref.get();
    if (!snap.exists) return null;
    const c = snap.data() || {};
    let t;
    try {
      t = await form(G_TOKEN, { client_id: google.clientId, client_secret: google.clientSecret, grant_type: 'refresh_token', refresh_token: c.refreshToken });
    } catch (e) {
      if (e.code === 'invalid_grant') {
        await ref.delete();
        await meta({ google: { connected: false, account: c.account || null, expired: true } });
        return null;
      }
      throw e;
    }
    const tok = t.access_token;
    const enc = encodeURIComponent;
    const body = (ev) => ({
      summary: ev.title, description: ev.note,
      start: { dateTime: ev.start.toISOString() }, end: { dateTime: ev.end.toISOString() },
      extendedProperties: { private: { ledgerKey: ev.key } }
    });
    return {
      name: 'google', account: c.account, uid: c.uid,
      async calendars() {
        const out = [];
        let page = '';
        do {
          const j = await api(tok, 'GET', GCAL + '/users/me/calendarList?maxResults=250' + (page ? '&pageToken=' + enc(page) : ''));
          (j.items || []).forEach((x) => out.push({ id: x.id, name: clip(x.summaryOverride || x.summary || 'Calendar', 80),
            color: x.backgroundColor || null, primary: !!x.primary, readOnly: !(x.accessRole === 'owner' || x.accessRole === 'writer') }));
          page = j.nextPageToken || '';
        } while (page);
        return out;
      },
      async ledgerCalendar(list, tz) {
        let id = c.ledgerCalendarId;
        if (id && list.some((x) => x.id === id)) return id;
        const named = list.find((x) => x.name === LEDGER_NAME && !x.readOnly);
        if (named) id = named.id;
        else id = (await api(tok, 'POST', GCAL + '/calendars', { summary: LEDGER_NAME, description: 'Ledger\'s timed things: Actions, the focus block, training.', timeZone: tz })).id;
        await ref.set({ ledgerCalendarId: id }, { merge: true });
        c.ledgerCalendarId = id;
        return id;
      },
      async events(calId, from, to) {
        const out = [];
        let page = '';
        do {
          const j = await api(tok, 'GET', GCAL + '/calendars/' + enc(calId) + '/events?singleEvents=true&maxResults=2500&timeMin=' +
            enc(from.toISOString()) + '&timeMax=' + enc(to.toISOString()) + (page ? '&pageToken=' + enc(page) : ''));
          (j.items || []).forEach((e) => {
            if (e.status === 'cancelled') return;
            const me = (e.attendees || []).find((a) => a.self);
            if (me && me.responseStatus === 'declined') return;
            const allDay = !!(e.start && e.start.date);
            out.push({ id: e.id, title: clip(e.summary || '(No title)', 200), allDay,
              start: allDay ? e.start.date : (e.start && e.start.dateTime), end: allDay ? e.end.date : (e.end && e.end.dateTime),
              location: clip(e.location || '', 160) || null, link: /^https:\/\//.test(e.htmlLink || '') ? e.htmlLink : null });
          });
          page = j.nextPageToken || '';
        } while (page);
        return out;
      },
      async create(calId, ev) { return (await api(tok, 'POST', GCAL + '/calendars/' + enc(calId) + '/events', body(ev))).id; },
      async update(calId, id, ev) { await api(tok, 'PATCH', GCAL + '/calendars/' + enc(calId) + '/events/' + enc(id), body(ev)); },
      async remove(calId, id) {
        try { await api(tok, 'DELETE', GCAL + '/calendars/' + enc(calId) + '/events/' + enc(id)); }
        catch (e) { if (e.status !== 404 && e.status !== 410) throw e; }
      }
    };
  }

  async function msProvider() {
    if (!/^[0-9a-f-]{36}$/i.test(msClientId)) return null;
    const ref = db.collection(CONN).doc('microsoft');
    const snap = await ref.get();
    if (!snap.exists) return null;
    const c = snap.data() || {};
    if (String(c.scopes || '').indexOf(MS_CAL) === -1) return null;    // connected before calendars: connect again
    let t;
    try {
      t = await form(MS_AUTH + '/token', { client_id: msClientId, grant_type: 'refresh_token', refresh_token: c.refreshToken, scope: c.scopes });
    } catch (e) {
      if (e.code === 'invalid_grant') return null;                     // connect.js says so on its next use
      throw e;
    }
    if (t.refresh_token) await ref.set({ refreshToken: t.refresh_token }, { merge: true });
    const tok = t.access_token;
    const enc = encodeURIComponent;
    const utc = { prefer: 'outlook.timezone="UTC"' };
    const noZ = (d) => d.toISOString().replace(/Z$/, '');
    const body = (ev) => ({
      subject: ev.title, body: { contentType: 'text', content: ev.note },
      start: { dateTime: noZ(ev.start), timeZone: 'UTC' }, end: { dateTime: noZ(ev.end), timeZone: 'UTC' }
    });
    const iso = (x) => (x && x.dateTime ? (/[zZ]|[+-]\d\d:\d\d$/.test(x.dateTime) ? x.dateTime : x.dateTime.replace(/\.\d+$/, '') + 'Z') : null);
    return {
      name: 'microsoft', account: c.account, uid: c.uid,
      async calendars() {
        const j = await api(tok, 'GET', GRAPH + '/me/calendars?$top=100&$select=id,name,hexColor,isDefaultCalendar,canEdit');
        return (j.value || []).map((x) => ({ id: x.id, name: clip(x.name || 'Calendar', 80), color: x.hexColor || null,
          primary: !!x.isDefaultCalendar, readOnly: x.canEdit === false }));
      },
      async ledgerCalendar(list) {
        let id = c.ledgerCalendarId;
        if (id && list.some((x) => x.id === id)) return id;
        const named = list.find((x) => x.name === LEDGER_NAME && !x.readOnly);
        id = named ? named.id : (await api(tok, 'POST', GRAPH + '/me/calendars', { name: LEDGER_NAME })).id;
        await ref.set({ ledgerCalendarId: id }, { merge: true });
        c.ledgerCalendarId = id;
        return id;
      },
      async events(calId, from, to) {
        const out = [];
        let url = GRAPH + '/me/calendars/' + enc(calId) + '/calendarView?startDateTime=' + enc(from.toISOString()) + '&endDateTime=' +
          enc(to.toISOString()) + '&$top=500&$select=id,subject,start,end,isAllDay,location,webLink,isCancelled,responseStatus';
        while (url) {
          const j = await api(tok, 'GET', url, undefined, utc);
          (j.value || []).forEach((e) => {
            if (e.isCancelled) return;
            if (e.responseStatus && e.responseStatus.response === 'declined') return;
            const allDay = !!e.isAllDay;
            out.push({ id: e.id, title: clip(e.subject || '(No title)', 200), allDay,
              start: allDay ? String((e.start || {}).dateTime || '').slice(0, 10) : iso(e.start),
              end: allDay ? String((e.end || {}).dateTime || '').slice(0, 10) : iso(e.end),
              location: clip((e.location || {}).displayName || '', 160) || null, link: /^https:\/\//.test(e.webLink || '') ? e.webLink : null });
          });
          url = j['@odata.nextLink'] || '';
        }
        return out;
      },
      async create(calId, ev) { return (await api(tok, 'POST', GRAPH + '/me/calendars/' + enc(calId) + '/events', body(ev))).id; },
      async update(calId, id, ev) { await api(tok, 'PATCH', GRAPH + '/me/events/' + enc(id), body(ev)); },
      async remove(calId, id) {
        try { await api(tok, 'DELETE', GRAPH + '/me/events/' + enc(id)); }
        catch (e) { if (e.status !== 404 && e.status !== 410) throw e; }
      }
    };
  }
  async function providers() {
    const out = [];
    for (const make of [googleProvider, msProvider]) {
      try { const p = await make(); if (p) out.push(p); }
      catch (e) { log('calendar account unavailable', e && e.message); }
    }
    return out;
  }

  // ---- what Ledger wants in its calendars ----
  function today(tz) { return utcToLocal(clock(), tz).date; }
  function inOutWindow(date, tz) {
    const t = today(tz);
    return date >= addDays(t, -OUT_PAST_DAYS) && date <= addDays(t, AHEAD_DAYS);
  }
  function actionWant(id, c, tz) {
    if (!c || !c.date || !hhmm(c.time) || c.category === 'roadblock' || !inOutWindow(c.date, tz)) return null;
    return { key: 'a_' + id, kind: 'action', ledgerId: id, date: c.date, time: c.time, dur: Number(c.durationMin) || 30,
      title: clip((c.status === 'completed' ? '✓ ' : '') + (c.title || 'Action'), 200), link: appUrl + '?openAction=' + encodeURIComponent(id) };
  }
  async function planWants(date, plan, tz) {
    const out = {};
    if (!plan || !inOutWindow(date, tz)) return out;
    const fb = plan.focusBlock;
    if (fb && hhmm(fb.time)) {
      let title = 'Focus block';
      if (fb.actionId) {
        const a = await db.collection('ledger_commitments').doc(String(fb.actionId)).get();
        if (a.exists && (a.data() || {}).title) title = 'Focus block · ' + clip(a.data().title, 160);
      }
      out['fb_' + date] = { key: 'fb_' + date, kind: 'focusBlock', ledgerId: date, date, time: fb.time, dur: Number(fb.durationMin) || 60,
        title, link: appUrl + '?open=focus-block' };
    }
    if (!plan.restDay) {
      (plan.trainingTypes || []).forEach((type) => {
        const det = (plan.trainingDetails && plan.trainingDetails[type]) || {};
        if (!TYPE_LABEL[type] || !hhmm(det.activityTime)) return;
        const name = det.className ? 'Class · ' + clip(det.className, 80) : TYPE_LABEL[type];
        out['t_' + date + '_' + type] = { key: 't_' + date + '_' + type, kind: 'training', ledgerId: date, type, date, time: det.activityTime,
          dur: Number(det.durationMin) || 60, title: clip((det.completed ? '✓ ' : '') + name, 200), link: appUrl + '?view=today' };
      });
    }
    return out;
  }
  function shape(want, tz) {
    const start = localToUtc(want.date, want.time, tz);
    const end = new Date(start.getTime() + want.dur * 60000);
    return { key: want.key, title: want.title, start, end, note: 'From Ledger · ' + want.link };
  }
  const fingerprint = (ev) => crypto.createHash('sha1').update(JSON.stringify([ev.title, ev.start.toISOString(), ev.end.toISOString(), ev.note])).digest('hex');
  const linkRef = (provider, key) => db.collection(SYNC).doc('cal_' + provider + '_' + key);

  // One thing, in one account: create, update or remove its event. Claimed in a transaction
  // first, so two triggers at once never make two events.
  async function putOne(p, calId, key, want, tz) {
    const ref = linkRef(p.name, key);
    if (!want) {
      const s = await ref.get();
      if (!s.exists) return 'none';
      const l = s.data() || {};
      if (l.eventId) await p.remove(l.calendarId || calId, l.eventId);
      await ref.delete();
      return 'removed';
    }
    const ev = shape(want, tz), fp = fingerprint(ev);
    const claim = await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      const l = s.exists ? s.data() || {} : null;
      if (l && l.fp === fp && l.eventId) return { skip: true };
      if (l && !l.eventId && l.claimedAt && clock().getTime() - Date.parse(l.claimedAt) < 60000) return { skip: true };
      if (!l) tx.set(ref, { provider: p.name, key, kind: want.kind, claimedAt: clock().toISOString() });
      return { link: l };
    });
    if (claim.skip) return 'same';
    const l = claim.link;
    let eventId = l && l.eventId, made = 'updated';
    if (eventId) {
      try { await p.update(l.calendarId || calId, eventId, ev); }
      catch (e) { if (e.status === 404 || e.status === 410) eventId = null; else throw e; }
    }
    if (!eventId) { eventId = await p.create(calId, ev); made = 'created'; }
    await ref.set({ provider: p.name, key, kind: want.kind, ledgerId: want.ledgerId, type: want.type || null, date: want.date,
      calendarId: (l && l.eventId && l.calendarId) || calId, eventId, fp, title: ev.title, start: ev.start.toISOString(), end: ev.end.toISOString(),
      claimedAt: null, writtenAt: clock().toISOString() });
    return made;
  }
  async function putEverywhere(list, key, want, tz) {
    const out = {};
    for (const x of list) {
      try { out[x.p.name] = await putOne(x.p, x.calId, key, want, tz); }
      catch (e) { out[x.p.name] = 'error'; log('calendar write failed', x.p.name, key, e && e.message); }
    }
    return out;
  }
  async function ready(tz) {
    const list = [];
    for (const p of await providers()) {
      try { list.push({ p, calId: await p.ledgerCalendar(await p.calendars(), tz) }); }
      catch (e) { log('calendar unavailable', p.name, e && e.message); }
    }
    return list;
  }

  // ---- the triggers: an Action or a day's plan changed ----
  async function pushAction(id, after) {
    const tz = await ownerTz();
    const want = actionWant(id, after, tz);
    if (!want) {
      const any = await db.collection(SYNC).where('key', '==', 'a_' + id).limit(1).get();
      if (any.empty) return { skipped: 'nothing to do' };
    }
    const list = await ready(tz);
    if (!list.length) return { skipped: 'no calendar' };
    return putEverywhere(list, 'a_' + id, want, tz);
  }
  async function pushPlan(date, after) {
    const tz = await ownerTz();
    const wants = await planWants(date, after, tz);
    // every key this day could have: a wanted one is written, an unwanted one removed if it exists
    const keys = new Set(Object.keys(wants).concat(['fb_' + date], Object.keys(TYPE_LABEL).map((t) => 't_' + date + '_' + t)));
    const live = [];
    for (const k of keys) {
      if (wants[k]) { live.push(k); continue; }
      const any = await db.collection(SYNC).where('key', '==', k).limit(1).get();
      if (!any.empty) live.push(k);
    }
    if (!live.length) return { skipped: 'nothing to do' };
    const list = await ready(tz);
    if (!list.length) return { skipped: 'no calendar' };
    const out = {};
    for (const k of live) out[k] = await putEverywhere(list, k, wants[k] || null, tz);
    return out;
  }

  // ---- an event in a Ledger calendar changed there: Ledger follows ----
  async function followMove(l, ev, tz) {
    const s = new Date(ev.start), e = new Date(ev.end);
    if (isNaN(s) || isNaN(e)) return null;
    const loc = utcToLocal(s, tz), dur = Math.max(5, Math.round((e - s) / 60000));
    const title = String(ev.title || '').replace(/^✓\s*/, '');
    if (l.kind === 'action') {
      const ref = db.collection('ledger_commitments').doc(l.ledgerId);
      const snap = await ref.get();
      if (!snap.exists) return null;
      const c = snap.data() || {};
      const patch = { time: loc.time, durationMin: dur };
      if (loc.date !== c.date) {
        patch.date = loc.date;
        patch.moveCount = (Number(c.moveCount) || 0) + 1;
        if (!c.originalDate) patch.originalDate = c.date;
        if (c.isKeyTask) patch.isKeyTask = false;
      }
      const shown = (c.status === 'completed' ? '✓ ' : '') + (c.title || '');
      if (title && clip(ev.title, 200) !== clip(shown, 200) && title !== '(No title)') patch.title = clip(title, 200);
      await ref.update(patch);
      return actionWant(l.ledgerId, Object.assign({}, c, patch), tz);
    }
    const planRef = db.collection('ledger_plans').doc(l.date);
    const ps = await planRef.get();
    const plan = ps.exists ? ps.data() || {} : null;
    if (!plan) return null;
    if (l.kind === 'focusBlock') {
      if (!plan.focusBlock) return null;
      const fb = Object.assign({}, plan.focusBlock, { time: loc.time, durationMin: dur });
      if (loc.date !== l.date) {
        // moved to another day: the block goes with it, and keeps its event (the link is re-keyed)
        const want = (await planWants(loc.date, { focusBlock: fb }, tz))['fb_' + loc.date] || null;
        if (!want) return null;
        await linkRef(l.provider, want.key).set(Object.assign({}, l, { key: want.key, ledgerId: loc.date, date: loc.date }));
        await linkRef(l.provider, l.key).delete();
        await planRef.update({ focusBlock: null });
        await db.collection('ledger_plans').doc(loc.date).set({ focusBlock: fb }, { merge: true });
        return Object.assign({ rekeyed: true }, want);
      }
      await planRef.update({ focusBlock: fb });
      return (await planWants(l.date, Object.assign({}, plan, { focusBlock: fb }), tz))[l.key] || null;
    }
    if (l.kind === 'training') {
      // a session keeps its day in Ledger; only its time and length follow
      const det = Object.assign({}, (plan.trainingDetails || {})[l.type] || {}, { activityTime: loc.time, durationMin: dur });
      await planRef.update({ ['trainingDetails.' + l.type]: det });
      const td = Object.assign({}, plan.trainingDetails || {}, { [l.type]: det });
      return (await planWants(l.date, Object.assign({}, plan, { trainingDetails: td }), tz))[l.key] || null;
    }
    return null;
  }
  async function followDelete(l) {
    if (l.kind === 'action') {
      const ref = db.collection('ledger_commitments').doc(l.ledgerId);
      if ((await ref.get()).exists) await ref.update({ time: null });
    } else if (l.kind === 'focusBlock') {
      const ref = db.collection('ledger_plans').doc(l.date);
      if ((await ref.get()).exists) await ref.update({ focusBlock: null });
    } else if (l.kind === 'training') {
      const ref = db.collection('ledger_plans').doc(l.date);
      const s = await ref.get();
      if (s.exists && ((s.data() || {}).trainingDetails || {})[l.type]) await ref.update({ ['trainingDetails.' + l.type + '.activityTime']: null });
    }
  }

  // ---- the events he shows, by day ----
  function spread(src, cal, ev, tz, from, to, days) {
    const base = { src, cal: cal.name, color: cal.color || null, title: ev.title, location: ev.location || null, link: ev.link || null };
    const add = (date, item) => { if (date >= from && date <= to) (days[date] = days[date] || []).push(item); };
    const id = src + ':' + crypto.createHash('sha1').update(cal.id + '|' + ev.id).digest('hex').slice(0, 16);
    if (ev.allDay) {
      let d = String(ev.start || '').slice(0, 10);
      const end = String(ev.end || '').slice(0, 10) || addDays(d, 1);
      for (let n = 0; d && d < end && n < 62; n++, d = addDays(d, 1)) add(d, Object.assign({ id: id + '_' + d, allDay: true, start: null, end: null }, base));
      return;
    }
    const s = new Date(ev.start), e = new Date(ev.end || ev.start);
    if (isNaN(s)) return;
    const a = utcToLocal(s, tz), b = utcToLocal(isNaN(e) ? s : e, tz);
    if (a.date === b.date || (b.time === '00:00' && b.date === addDays(a.date, 1))) {
      add(a.date, Object.assign({ id, allDay: false, start: a.time, end: b.date === a.date ? b.time : '24:00' }, base));
      return;
    }
    // over midnight: a piece on each day
    for (let d = a.date, n = 0; d <= b.date && n < 14; d = addDays(d, 1), n++) {
      const st = d === a.date ? a.time : '00:00', en = d === b.date ? b.time : '24:00';
      if (st !== en) add(d, Object.assign({ id: id + '_' + d, allDay: false, start: st, end: en, cont: d !== a.date }, base));
    }
  }

  // ---- calendars shared with Home (2026-12-28, Shaun) ----
  // One event as Home's calendar keeps it: its title and when, nothing else (no place, no link,
  // no attendees). All day: its first day, and its last when it runs longer. Timed: its start,
  // and its end that day; over midnight, the day it ends.
  function homeEventOf(homeId, src, cal, ev, tz) {
    const id = 'c' + crypto.createHash('sha1').update(src + '|' + cal.id + '|' + ev.id).digest('hex').slice(0, 24);
    const out = { homeId, title: clip(ev.title, 120) || 'Busy', note: null, source: 'calendar', calendarKey: src + ':' + cal.id, calendarName: clip(cal.name, 60) || null };
    if (ev.allDay) {
      const d = String(ev.start || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
      const endEx = String(ev.end || '').slice(0, 10) || addDays(d, 1), last = addDays(endEx, -1);
      return Object.assign(out, { id, date: d, endDate: last > d ? last : null, time: null, endTime: null });
    }
    const st = new Date(ev.start), en = new Date(ev.end || ev.start);
    if (isNaN(st)) return null;
    const a = utcToLocal(st, tz), b = utcToLocal(isNaN(en) ? st : en, tz);
    const sameDay = a.date === b.date, toMidnight = b.time === '00:00' && b.date === addDays(a.date, 1);
    return Object.assign(out, { id, date: a.date, endDate: sameDay || toMidnight ? null : b.date, time: a.time, endTime: sameDay ? b.time : null });
  }
  // Home's copies made to match: written only where they changed; one whose calendar is no
  // longer shared, or whose event is gone, is removed. A provider that failed this time keeps
  // its copies as they were, so a bad sync never empties Home's calendar.
  async function shareWithHome(homeId, want, failed, fromD) {
    const have = await db.collection(HOME_EVENTS).where('homeId', '==', homeId).where('source', '==', 'calendar').get();
    const now = clock().toISOString(), ops = [];
    const seen = {};
    have.docs.forEach((d) => {
      const x = d.data() || {}, w = want[d.id];
      seen[d.id] = true;
      if (w) {
        const same = ['title', 'date', 'endDate', 'time', 'endTime', 'calendarKey', 'calendarName'].every((k) => (x[k] == null ? null : x[k]) === (w[k] == null ? null : w[k]));
        if (!same) ops.push(['set', d.ref, w]);
        return;
      }
      const prov = String(x.calendarKey || '').split(':')[0];
      const stillShared = want.__keys[x.calendarKey];
      if (stillShared && failed[prov]) return;
      // an event before the window is left to age out quietly; one in it that's gone, goes
      if (stillShared && String(x.endDate || x.date || '') < fromD) return;
      ops.push(['delete', d.ref]);
    });
    Object.keys(want).forEach((id) => { if (id !== '__keys' && !seen[id]) ops.push(['set', db.collection(HOME_EVENTS).doc(id), want[id]]); });
    for (let i = 0; i < ops.length; i += 400) {
      const b = db.batch();
      ops.slice(i, i + 400).forEach((o) => {
        if (o[0] === 'delete') b.delete(o[1]);
        else { const v = Object.assign({}, o[2], { updatedAt: now }); delete v.id; b.set(o[1], v); }
      });
      await b.commit();
    }
    return ops.length;
  }
  // The Home the calendars are shared with: that of whoever connected them (the connection
  // keeps their uid), else of Ledger's one owner.
  async function ownerHome() {
    const uids = [];
    for (const name of ['google', 'microsoft']) {
      const c = await db.collection(CONN).doc(name).get();
      const uid = c.exists && (c.data() || {}).uid;
      if (uid && uids.indexOf(uid) === -1) uids.push(uid);
    }
    if (!uids.length) {
      const s = await db.collection('ledger_users').where('role', '==', 'owner').limit(2).get();
      if (s.size === 1) uids.push(s.docs[0].id);
    }
    for (const uid of uids) {
      if (!(await isOwner(uid))) continue;
      const m = await db.collection('ledger_home_members').doc(uid).get();
      const x = m.exists ? (m.data() || {}) : {};
      if (x.homeId && x.status === 'active') return x.homeId;
    }
    return null;
  }

  // ---- Sync now / every five minutes ----
  async function sync(opts) {
    opts = opts || {};
    if (opts.uid && !(await isOwner(opts.uid))) return { status: 403, body: { error: 'Only Ledger\'s owner can do that.' } };
    const tz = await ownerTz();
    const t = today(tz);
    const fromD = addDays(t, -PAST_DAYS), toD = addDays(t, AHEAD_DAYS);
    const from = localToUtc(fromD, '00:00', tz), to = localToUtc(addDays(toD, 1), '00:00', tz);
    const prefsSnap = await db.collection('ledger_meta').doc('calendarPrefs').get();
    const hidden = (prefsSnap.exists && (prefsSnap.data() || {}).hidden) || {};
    const homeShared = (prefsSnap.exists && (prefsSnap.data() || {}).homeShared) || {};
    const homeId = Object.keys(homeShared).some((k) => homeShared[k]) ? await ownerHome() : null;
    const homeWant = { __keys: {} }, homeFailed = {};
    const msSnap = await db.collection(CONN).doc('microsoft').get();
    const msNeedsCal = msSnap.exists && String((msSnap.data() || {}).scopes || '').indexOf(MS_CAL) === -1;
    const list = await providers();
    const days = {}, errors = [], metaPatch = {}, usable = [];
    let followed = 0;
    for (const p of list) {
      try {
        const cals = await p.calendars();
        const ledgerId = await p.ledgerCalendar(cals, tz);
        usable.push({ p, calId: ledgerId });
        metaPatch[p.name] = { connected: true, account: p.account || null, calendar: true,
          calendars: cals.filter((c) => c.id !== ledgerId).map((c) => ({ id: c.id, name: c.name, color: c.color || null, primary: c.primary, readOnly: c.readOnly,
            show: !hidden[p.name + ':' + c.id], home: !!homeShared[p.name + ':' + c.id] })) };
        for (const cal of cals) {
          const key = p.name + ':' + cal.id, toHome = !!homeId && !!homeShared[key];
          if (cal.id === ledgerId || (hidden[key] && !toHome)) continue;
          const evs = await p.events(cal.id, from, to);
          if (!hidden[key]) evs.forEach((ev) => spread(p.name, cal, ev, tz, fromD, toD, days));
          if (toHome) {
            homeWant.__keys[key] = true;
            evs.forEach((ev) => { const h = homeEventOf(homeId, p.name, cal, ev, tz); if (h && (h.endDate || h.date) >= fromD && h.date <= toD) homeWant[h.id] = h; });
          }
        }
        // the Ledger calendar: what changed there comes back to Ledger
        const mine = {};
        (await p.events(ledgerId, from, to)).forEach((ev) => { mine[ev.id] = ev; });
        const links = await db.collection(SYNC).where('provider', '==', p.name).where('kind', 'in', ['action', 'focusBlock', 'training']).get();
        for (const d of links.docs) {
          const l = d.data() || {};
          if (!l.eventId || !l.start || l.start < from.toISOString() || l.start >= to.toISOString()) continue;
          const ev = mine[l.eventId];
          if (!ev) { await followDelete(l); await d.ref.delete(); followed++; continue; }
          const sIso = new Date(ev.start).toISOString(), eIso = new Date(ev.end).toISOString();
          if (sIso === l.start && eIso === l.end && clip(ev.title, 200) === clip(l.title, 200)) continue;
          const want = await followMove(l, ev, tz);
          followed++;
          if (want && want.key) {
            // the event matches Ledger now: remember it as written. Where Ledger kept its own
            // answer (a session keeps its day), the next write puts the event back.
            const shaped = shape(want, tz), same = shaped.start.toISOString() === sIso && shaped.end.toISOString() === eIso;
            await linkRef(p.name, want.key).set({ fp: same ? fingerprint(shaped) : 'stale', title: ev.title, start: sIso, end: eIso, date: want.date }, { merge: true });
          }
        }
      } catch (e) {
        errors.push(p.name + ': ' + clip(e && e.message, 120));
        homeFailed[p.name] = true;
        log('calendar sync failed', p.name, e && e.message);
      }
    }
    // the calendars shared with Home, copied into Home's calendar (or taken out of it)
    let homeWrites = 0;
    try {
      const hid = homeId || (await ownerHome());
      if (hid) {
        // an account still connected that couldn't be reached this time counts as failed
        for (const name of ['google', 'microsoft']) {
          if (!list.some((p) => p.name === name) && (await db.collection(CONN).doc(name).get()).exists) homeFailed[name] = true;
        }
        // a calendar that failed to load this time still counts as shared, so its copies stay
        Object.keys(homeShared).forEach((k) => { if (homeShared[k] && homeFailed[k.split(':')[0]]) homeWant.__keys[k] = true; });
        homeWrites = await shareWithHome(hid, homeWant, homeFailed, fromD);
      }
    } catch (e) { errors.push('home: ' + clip(e && e.message, 120)); }
    // everything Ledger has in the window, in every account (a missed trigger, a first sync)
    if (usable.length) {
      try { await reconcile(usable, tz, fromD, toD); } catch (e) { errors.push('ledger: ' + clip(e && e.message, 120)); }
    }
    // the days, written only where they changed
    const existing = await db.collection(DAYS).where('date', '>=', fromD).where('date', '<=', toD).get();
    const had = {};
    existing.docs.forEach((d) => { had[d.id] = d.data() || {}; });
    const writes = [];
    if (list.length && !errors.length) {
      for (let d = fromD; d <= toD; d = addDays(d, 1)) {
        const evs = (days[d] || []).sort((x, y) => (x.allDay === y.allDay ? String(x.start || '').localeCompare(String(y.start || '')) || x.title.localeCompare(y.title) : x.allDay ? -1 : 1)).slice(0, MAX_EVENTS_DAY);
        const prev = had[d];
        if (!prev && !evs.length) continue;
        if (prev && JSON.stringify(prev.events || []) === JSON.stringify(evs)) continue;
        writes.push([d, evs]);
      }
    } else if (!list.length) {
      // nothing connected: the days are cleared
      Object.keys(had).forEach((d) => { if ((had[d].events || []).length) writes.push([d, []]); });
    }
    for (let i = 0; i < writes.length; i += 400) {
      const b = db.batch();
      writes.slice(i, i + 400).forEach(([d, evs]) => b.set(db.collection(DAYS).doc(d), { date: d, events: evs, updatedAt: clock().toISOString() }));
      await b.commit();
    }
    if (!metaPatch.microsoft && msSnap.exists) metaPatch.microsoft = { connected: true, calendar: false, needsReconnect: !!msNeedsCal, calendars: [] };
    await meta(Object.assign(metaPatch, { lastSyncAt: clock().toISOString(), lastError: errors.length ? errors.join(' · ') : null }));
    const out = { accounts: list.map((p) => p.name), days: writes.length, followed, home: homeWrites, errors };
    return opts.uid ? { status: 200, body: out } : out;
  }
  async function reconcile(ready, tz, fromD, toD) {
    const lo = addDays(today(tz), -OUT_PAST_DAYS) > fromD ? addDays(today(tz), -OUT_PAST_DAYS) : fromD;
    const wants = {};
    const acts = await db.collection('ledger_commitments').where('date', '>=', lo).where('date', '<=', toD).get();
    acts.docs.forEach((d) => { const w = actionWant(d.id, d.data(), tz); if (w) wants[w.key] = w; });
    const plans = await db.collection('ledger_plans').where(FieldPath.documentId(), '>=', lo).where(FieldPath.documentId(), '<=', toD).get();
    for (const d of plans.docs) Object.assign(wants, await planWants(d.id, d.data(), tz));
    for (const x of ready) {
      const links = await db.collection(SYNC).where('provider', '==', x.p.name).where('kind', 'in', ['action', 'focusBlock', 'training']).get();
      const have = new Set();
      for (const d of links.docs) {
        const l = d.data() || {};
        have.add(l.key);
        if (!wants[l.key] && l.date >= lo && l.date <= toD) await putOne(x.p, x.calId, l.key, null, tz);
      }
      for (const k of Object.keys(wants)) await putOne(x.p, x.calId, k, wants[k], tz);
    }
  }

  return { googleStart, googleCallback, googleDisconnect, sync, pushAction, pushPlan, configured: googleReady };
}

module.exports = { createCalendar, localToUtc, utcToLocal, G_SCOPES };
