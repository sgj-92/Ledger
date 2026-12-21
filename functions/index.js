// Ledger — Cloud Functions: the push sender.
//
// The browser never sends a push (that needs the VAPID *private* key). Records in
// Firestore are the events; these functions turn them into Web Push notifications through
// the one engine in push.js:
//
//   ledger_meta/currentFocus (written)            → the owner's other devices
//   ledger_shared_request_updates/{id} (created)  → the other side of the request
//   ledger_pins/{id} (created)                    → the owner's devices (Pin now)
//   ledger_home_requests/{id}/updates/{u} (created) → the people the request involves
//   ledger_home_batches/{id} (created)            → each person a list was for, once
//   ledger_home_ongoing/{id}/updates/{u} (created) → everyone on the ongoing task
//   ledger_home_requests/{id}/items/{i} (ticked)  → whoever asked to hear about that item
//   ledger_home_requests/D…/items/{i} (added)     → the person, when someone adds to today's list
//   daily tasks (hourly)                          → each person's morning message (daily.js)
//
// And three that are not pushes: ledger_meta/homeMigration, written by the owner, moves his
// Partner Sharing requests into Home (migrate.js); and recurring responsibilities at Home
// (recur.js) are generated hourly, and at once when one is set up or changed.
//
// One HTTPS endpoint: `assistant` (assistant.js), Ask Claude. The owner's Ledger posts a
// request with his Firebase ID token; Claude answers with a proposal that Ledger itself
// applies once he approves it. It never writes Ledger data.
// And `wordKept` (wordkept.js): Me → Progress's "Word kept" card posts its 30-day tally of
// what he signed for in Morning Prime vs what he did, and Claude writes a blunt paragraph.
//
// Recipients come from those trusted records, checked again here (the Admin SDK is not
// subject to the security rules). Push is best effort: Firestore is already the truth.
//
// Configuration (no secret is in this repository):
//   VAPID_PRIVATE_KEY  Secret Manager:   firebase functions:secrets:set VAPID_PRIVATE_KEY
//   VAPID_PUBLIC_KEY   functions/.env:   the matching public key (also in ledger_config/push)
//   VAPID_SUBJECT      functions/.env:   mailto:you@example.com (or an https: URL) — yours
//   APP_URL            functions/.env:   https://ledger.sgj.luxe/ (the default)
//   FUNCTIONS_REGION   functions/.env:   the region of the Firestore database
//   ANTHROPIC_API_KEY  Secret Manager:   firebase functions:secrets:set ANTHROPIC_API_KEY
//                                        (Ask Claude and the coach; the key never reaches a browser)
//   ACCOUNTABLE_SYNC_SECRET  Secret Manager: firebase functions:secrets:set ACCOUNTABLE_SYNC_SECRET
//                                        (the aCcountable sync's shared signing secret)
//   ACCOUNTABLE_SYNC_URL     functions/.env: aCcountable's ledger-sync function (the default)
// See docs/SECURITY.md, "Push notifications", for the exact steps.
//
// Deploy with: firebase deploy --only functions

const { onDocumentCreated, onDocumentWritten } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onRequest } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');
const { defineSecret, defineString } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
// the modular FieldValue: the same in production and in the emulator, where the namespaced
// admin.firestore.FieldValue is not always there
const { FieldValue } = require('firebase-admin/firestore');
const webpush = require('web-push');
const { createEngine, appLink } = require('./push');
const { createMigrator } = require('./migrate');
const { createRecurrer } = require('./recur');
const { createDaily } = require('./daily');
const { createReminders } = require('./remind');
const { createConnect } = require('./connect');
const { createCalendar } = require('./calendar');
const { createAssistant, ALLOWED_ORIGINS } = require('./assistant');
const { createAccountable, diaryAdditions } = require('./accountable');
const { createCoach } = require('./coach');
const { createWordKept } = require('./wordkept');
const { createMealsCook } = require('./meals');

admin.initializeApp();
const db = admin.firestore();

const VAPID_PRIVATE_KEY = defineSecret('VAPID_PRIVATE_KEY');
const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');
const VAPID_PUBLIC_KEY = defineString('VAPID_PUBLIC_KEY');
// No default: whoever runs Ledger chooses the contact push services may use.
const VAPID_SUBJECT = defineString('VAPID_SUBJECT');
// Where a notification opens Ledger: the canonical production origin. Deep links are
// query strings on this root (?openAction=, ?request=, ?sprint=), so there is no route.
const APP_URL = defineString('APP_URL', { default: 'https://ledger.sgj.luxe/' });
// Firestore triggers must run where the database is (Console → Firestore → location).
const FUNCTIONS_REGION = defineString('FUNCTIONS_REGION', { default: 'us-central1' });
// Microsoft 365 for the Comms sweep (connect.js): the app registration's id. 'not-set' until
// it's set up (an empty default makes a deploy stop and ask for it) — the feature
// then says so, and nothing else depends on it. No secret.
const MS_CLIENT_ID = defineString('MS_CLIENT_ID', { default: 'not-set' });
// aCcountable, Shaun's calorie and training app (accountable.js, docs/ACCOUNTABLE_SYNC.md):
// the shared signing secret (the same string as aCcountable's LEDGER_SYNC_SECRET), and where
// Ledger's changes go. Not a secret, the URL; every message is signed.
const ACCOUNTABLE_SYNC_SECRET = defineSecret('ACCOUNTABLE_SYNC_SECRET');
const ACCOUNTABLE_SYNC_URL = defineString('ACCOUNTABLE_SYNC_URL', { default: 'https://lubouzocrluaojfjaqjy.supabase.co/functions/v1/ledger-sync' });

// The two-way calendar (calendar.js, docs/CALENDAR.md): Google's OAuth client. The id isn't a
// secret ('not-set' until it's set up); the client secret lives in Secret Manager only.
const GOOGLE_CLIENT_ID = defineString('GOOGLE_CLIENT_ID', { default: 'not-set' });
const GOOGLE_CLIENT_SECRET = defineSecret('GOOGLE_CLIENT_SECRET');

setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 5 });

function engine() {
  webpush.setVapidDetails(VAPID_SUBJECT.value(), VAPID_PUBLIC_KEY.value(), VAPID_PRIVATE_KEY.value());
  return createEngine({
    db,
    send: (sub, body, opts) => webpush.sendNotification(sub, body, opts),
    // the iOS and Android apps (docs/NATIVE_MIGRATION.md §5): the project's own FCM, no key
    sendFcm: (message) => admin.messaging().send(message),
    deleteField: () => FieldValue.delete(),
    log: (...a) => logger.warn(...a)
  });
}
function common() {
  return { appUrl: APP_URL.value(), vapidPublicKey: VAPID_PUBLIC_KEY.value() };
}
function report(name, result) {
  if (result && result.errors && result.errors.length) logger.warn(name, result);
  else logger.info(name, result);
}

exports.onCurrentFocusWritten = onDocumentWritten(
  { document: 'ledger_meta/currentFocus', secrets: [VAPID_PRIVATE_KEY] },
  async (event) => {
    const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
    const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
    const result = await engine().handleFocusWrite(Object.assign({ before, after, eventId: event.id }, common()));
    report('current focus push', result);
  }
);

exports.onRequestUpdateCreated = onDocumentCreated(
  { document: 'ledger_shared_request_updates/{updateId}', secrets: [VAPID_PRIVATE_KEY] },
  async (event) => {
    if (!event.data) return;
    const result = await engine().handleRequestUpdate(Object.assign({
      update: event.data.data() || {}, updateId: event.params.updateId
    }, common()));
    report('partner request push', result);
  }
);

exports.onPinCreated = onDocumentCreated(
  { document: 'ledger_pins/{pinId}', secrets: [VAPID_PRIVATE_KEY] },
  async (event) => {
    if (!event.data) return;
    const result = await engine().handlePinCreated(Object.assign({
      pin: event.data.data() || {}, pinId: event.params.pinId, ref: event.data.ref
    }, common()));
    report('pin push', result);
  }
);

exports.onHomeUpdateCreated = onDocumentCreated(
  { document: 'ledger_home_requests/{requestId}/updates/{updateId}', secrets: [VAPID_PRIVATE_KEY] },
  async (event) => {
    if (!event.data) return;
    const result = await engine().handleHomeUpdate(Object.assign({
      update: event.data.data() || {}, requestId: event.params.requestId, updateId: event.params.updateId
    }, common()));
    report('home request push', result);
  }
);

exports.onHomeItemWritten = onDocumentWritten(
  { document: 'ledger_home_requests/{requestId}/items/{itemId}', secrets: [VAPID_PRIVATE_KEY] },
  async (event) => {
    const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
    const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
    // a task someone else adds to a person's list for today (daily tasks)
    if (after && !before && event.params.requestId.charAt(0) === 'D') {
      const added = await engine().handleDailyItemAdded(Object.assign({
        before, after, requestId: event.params.requestId, itemId: event.params.itemId
      }, common()));
      report('daily item push', added);
      return;
    }
    if (!after || after.done !== true || (before && before.done === true)) return;
    const result = await engine().handleItemTicked(Object.assign({
      before, after, requestId: event.params.requestId, itemId: event.params.itemId
    }, common()));
    report('home item push', result);
  }
);

exports.onOngoingUpdateCreated = onDocumentCreated(
  { document: 'ledger_home_ongoing/{ongoingId}/updates/{updateId}', secrets: [VAPID_PRIVATE_KEY] },
  async (event) => {
    if (!event.data) return;
    const result = await engine().handleOngoingUpdate(Object.assign({
      update: event.data.data() || {}, ongoingId: event.params.ongoingId, updateId: event.params.updateId
    }, common()));
    report('ongoing update push', result);
  }
);

exports.onHomeBatchCreated = onDocumentCreated(
  { document: 'ledger_home_batches/{batchId}', secrets: [VAPID_PRIVATE_KEY] },
  async (event) => {
    if (!event.data) return;
    const result = await engine().handleHomeBatch(Object.assign({
      batch: event.data.data() || {}, batchDocId: event.params.batchId
    }, common()));
    report('home list push', result);
  }
);

// Shaun moves his Partner Sharing requests into Home. Only a write that asks for it, by the
// owner it names, runs it; the function's own writes back (running, done) never do.
exports.onHomeMigrationRequested = onDocumentWritten(
  { document: 'ledger_meta/homeMigration' },
  async (event) => {
    const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
    if (!after || after.status !== 'requested' || !after.requestedBy) return;
    const ref = event.data.after.ref;
    await ref.set({ status: 'running', startedAt: new Date().toISOString() }, { merge: true });
    try {
      const out = await createMigrator({ db }).migrate(after.requestedBy);
      await ref.set(Object.assign({ status: 'done', finishedAt: new Date().toISOString() }, out), { merge: true });
      logger.info('home migration', out);
    } catch (e) {
      await ref.set({ status: 'failed', error: String((e && e.message) || e), finishedAt: new Date().toISOString() }, { merge: true });
      logger.warn('home migration failed', e);
    }
  }
);

// Recurring responsibilities at Home (docs/HOME_RECURRENCE.md): each due date makes ONE
// ordinary request, create-if-absent under a deterministic id. Hourly, so they appear on
// the morning they are due (06:00 in the template's own timezone) whether or not anyone
// opens Ledger; and at once when a template is set up or changed. Bookkeeping the
// generator writes back (lastDate, lastRunAt, blocked) never re-runs it.
function recurrer() {
  return createRecurrer({ db, serverTime: () => FieldValue.serverTimestamp(), log: (...a) => logger.warn(...a) });
}
const RECUR_BOOKKEEPING = ['lastDate', 'lastRunAt', 'blocked'];
function sameApartFrom(a, b, keys) {
  const strip = (o) => { const c = Object.assign({}, o || {}); keys.forEach((k) => delete c[k]); return JSON.stringify(Object.keys(c).sort().map((k) => [k, c[k]])); };
  return strip(a) === strip(b);
}
exports.onRecurringTick = onSchedule({ schedule: 'every 60 minutes', timeZone: 'Etc/UTC' }, async () => {
  const out = await recurrer().runAll();
  if (out.errors.length) logger.warn('recurring tick', out); else logger.info('recurring tick', out);
});
exports.onRecurringWritten = onDocumentWritten(
  { document: 'ledger_home_recurring/{templateId}' },
  async (event) => {
    const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
    const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
    if (!after) return;
    if (before && sameApartFrom(before, after, RECUR_BOOKKEEPING)) return;
    const out = await recurrer().runTemplate(event.data.after.ref, { anyHour: true });
    logger.info('recurring written', out);
  }
);

// ---- Ask Claude (assistant.js) ----
// Only Ledger's own pages may call it (ALLOWED_ORIGINS: production, and a local build); the
// signed-in user's ID token is checked, and assistant.js accepts only the owner.
exports.assistant = onRequest(
  {
    secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 180, memory: '512MiB', maxInstances: 3,
    cors: ALLOWED_ORIGINS
  },
  async (req, res) => {
    if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
    const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '');
    let uid = null;
    try { uid = m ? (await admin.auth().verifyIdToken(m[1])).uid : null; } catch (e) { uid = null; }
    if (!uid) { res.status(401).json({ error: 'Sign in to Ledger first.' }); return; }
    const Anthropic = require('@anthropic-ai/sdk');
    const AnthropicClient = Anthropic.default || Anthropic;
    const client = new AnthropicClient({ apiKey: ANTHROPIC_API_KEY.value() });
    const body = req.body || {};
    try {
      // Teams for Ask Claude (2026-12-16): one named chat, the last 14 days, read only when asked
      const teams = (q) => connector().readChat(q);
      const out = await createAssistant({ db, client, teams, log: (...a) => logger.warn(...a) })
        .handle({ uid, threadId: body.threadId, message: body.message, today: body.today, image: body.image });
      res.status(out.status).json(out.body);
    } catch (e) {
      logger.error('assistant failed', e && e.message);
      const busy = e && (e.status === 429 || e.status === 529);
      res.status(502).json({ error: busy ? 'Claude is busy. Try again in a minute.' : 'Claude could not be reached. Try again.' });
    }
  }
);

// ---- Word kept (wordkept.js, 2026-12-19) ----
// Me → Progress's "Word kept" card posts its 30-day tally of what Shaun signed for in Morning
// Prime vs what he did; Claude writes a blunt paragraph, kept in ledger_meta/wordKept. The same
// door as Ask Claude: Ledger's own pages, the owner's ID token, the owner role.
exports.wordKept = onRequest(
  { secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 120, memory: '256MiB', maxInstances: 2, cors: ALLOWED_ORIGINS },
  async (req, res) => {
    if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
    const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '');
    let uid = null;
    try { uid = m ? (await admin.auth().verifyIdToken(m[1])).uid : null; } catch (e) { uid = null; }
    if (!uid) { res.status(401).json({ error: 'Sign in to Ledger first.' }); return; }
    const body = req.body || {};
    try {
      const out = await createWordKept({ db, client: claudeClient(), log: (...a) => logger.warn(...a) })
        .handle({ uid, summary: body.summary, basis: body.basis });
      res.status(out.status).json(out.body);
    } catch (e) {
      logger.error('wordKept failed', e && e.message);
      const busy = e && (e.status === 429 || e.status === 529);
      res.status(502).json({ error: busy ? 'Claude is busy. Try again in a minute.' : 'Claude could not be reached. Try again.' });
    }
  }
);

// ---- Microsoft 365 for the Comms sweep (connect.js) ----
// connections: the app's calls (start a sign-in, check for replies, disconnect), from
// Ledger's own pages with the owner's ID token. msCallback: where Microsoft sends him back
// after signing in; it keeps the tokens on the server and returns him to Ledger.
function msRedirectUri() {
  return 'https://' + FUNCTIONS_REGION.value() + '-' + (process.env.GCLOUD_PROJECT || 'ledger-6aec3') + '.cloudfunctions.net/msCallback';
}
function connector() {
  return createConnect({ db, fetch: (u, i) => fetch(u, i), clientId: MS_CLIENT_ID.value(), redirectUri: msRedirectUri(),
    appUrl: APP_URL.value(), log: (...a) => logger.warn(...a) });
}
// ---- the two-way calendar (calendar.js) ----
function googleRedirectUri() {
  return 'https://' + FUNCTIONS_REGION.value() + '-' + (process.env.GCLOUD_PROJECT || 'ledger-6aec3') + '.cloudfunctions.net/googleCallback';
}
function calendar() {
  return createCalendar({ db, fetch: (u, i) => fetch(u, i), appUrl: APP_URL.value(), msClientId: MS_CLIENT_ID.value(),
    google: { clientId: GOOGLE_CLIENT_ID.value(), clientSecret: GOOGLE_CLIENT_SECRET.value(), redirectUri: googleRedirectUri() },
    log: (...a) => logger.warn(...a) });
}
exports.connections = onRequest({ cors: ALLOWED_ORIGINS, timeoutSeconds: 120, maxInstances: 3, secrets: [GOOGLE_CLIENT_SECRET] }, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '');
  let uid = null;
  try { uid = m ? (await admin.auth().verifyIdToken(m[1])).uid : null; } catch (e) { uid = null; }
  if (!uid) { res.status(401).json({ error: 'Sign in to Ledger first.' }); return; }
  const action = (req.body || {}).action;
  const c = connector();
  try {
    const out = action === 'start' ? await c.start(uid) : action === 'pull' ? await c.pull(uid)
      : action === 'disconnect' ? await c.disconnect(uid)
      : action === 'google_start' ? await calendar().googleStart(uid)
      : action === 'google_disconnect' ? await calendar().googleDisconnect(uid)
      : action === 'calendar_sync' ? await calendar().sync({ uid })
      : { status: 400, body: { error: 'Unknown action' } };
    res.status(out.status).json(out.body);
  } catch (e) {
    logger.error('connections failed', action, e && e.message);
    res.status(502).json({ error: 'Microsoft 365 could not be reached. Try again.' });
  }
});
exports.msCallback = onRequest({ timeoutSeconds: 60, maxInstances: 2 }, async (req, res) => {
  const out = await connector().callback(req.query || {}).catch(() => ({ redirect: APP_URL.value() + '?connected=failed' }));
  res.redirect(302, out.redirect);
});
// where Google sends him back after signing in: the tokens stay here
exports.googleCallback = onRequest({ timeoutSeconds: 60, maxInstances: 2, secrets: [GOOGLE_CLIENT_SECRET] }, async (req, res) => {
  const out = await calendar().googleCallback(req.query || {}).catch(() => ({ redirect: APP_URL.value() + '?connected=failed' }));
  res.redirect(302, out.redirect);
});
// calendars → Ledger every five minutes (and Ledger's things out, if a trigger was missed)
exports.onCalendarTick = onSchedule({ schedule: 'every 5 minutes', timeZone: 'Etc/UTC', secrets: [GOOGLE_CLIENT_SECRET], maxInstances: 1, timeoutSeconds: 300 }, async () => {
  const out = await calendar().sync();
  if (out.errors && out.errors.length) logger.warn('calendar sync', out);
});
// Ledger → calendars at once: only when what a calendar shows of it changed
const CAL_ACTION_FIELDS = ['date', 'time', 'durationMin', 'title', 'status', 'category'];
exports.onActionForCalendar = onDocumentWritten({ document: 'ledger_commitments/{id}', secrets: [GOOGLE_CLIENT_SECRET], maxInstances: 3 }, async (event) => {
  const before = event.data && event.data.before.exists ? event.data.before.data() : null;
  const after = event.data && event.data.after.exists ? event.data.after.data() : null;
  if (before && after && CAL_ACTION_FIELDS.every((k) => JSON.stringify(before[k]) === JSON.stringify(after[k]))) return;
  if (!before && after && !after.time) return;
  await calendar().pushAction(event.params.id, after);
});
const CAL_PLAN_FIELDS = ['focusBlock', 'trainingTypes', 'trainingDetails', 'restDay'];
exports.onPlanForCalendar = onDocumentWritten({ document: 'ledger_plans/{date}', secrets: [GOOGLE_CLIENT_SECRET], maxInstances: 3 }, async (event) => {
  const before = event.data && event.data.before.exists ? event.data.before.data() : null;
  const after = event.data && event.data.after.exists ? event.data.after.data() : null;
  if (before && after && CAL_PLAN_FIELDS.every((k) => JSON.stringify(before[k]) === JSON.stringify(after[k]))) return;
  await calendar().pushPlan(event.params.date, after);
});
// a calendar shown or hidden in Settings: sync at once
exports.onCalendarPrefsWritten = onDocumentWritten({ document: 'ledger_meta/calendarPrefs', secrets: [GOOGLE_CLIENT_SECRET], maxInstances: 1 }, async () => {
  await calendar().sync();
});

// "ledger: …" in Teams (connect.js capture, 2026-11-25; docs/MICROSOFT_365.md): every two
// minutes, Shaun's own Teams messages that start "ledger:" become S&J Actions, and his
// phone hears "Added to Ledger". Nothing happens until Microsoft 365 is connected.
exports.onTeamsCaptureTick = onSchedule({ schedule: 'every 2 minutes', timeZone: 'Etc/UTC', secrets: [VAPID_PRIVATE_KEY], maxInstances: 1 }, async () => {
  const c = connector();
  if (!c.configured()) return;
  const rem = await db.collection('ledger_meta').doc('reminders').get();
  const tz = (rem.exists && (rem.data() || {}).tz) || 'Europe/London';
  const e = engine(), ev = common();
  const out = await c.capture({
    timezone: tz,
    notify: (uid, a) => e.sendPushToUser(uid, {
      title: 'Added to Ledger',
      body: a.title + (a.today ? '' : ' \u00b7 ' + new Date(a.date + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })),
      url: appLink(ev.appUrl, { openAction: a.id }), tag: 'ledger-teams-' + a.id, kind: 'teams'
    }, { urgency: 'normal', ttl: 60 * 60, vapidPublicKey: ev.vapidPublicKey })
  });
  if ((out.added && out.added.length) || (out.errors && out.errors.length)) report('teams capture', out);
});

// ---- aCcountable (accountable.js, docs/ACCOUNTABLE_SYNC.md) ----
// accountableSync: aCcountable posts a day, signed with the shared secret over the raw body.
// The triggers send Ledger's side of a day back when its training, meal ticks or weight
// change; a write that only brings Ledger in line with aCcountable sends nothing.
function accountable() {
  return createAccountable({ db, fetch: (u, i) => fetch(u, i), secret: ACCOUNTABLE_SYNC_SECRET.value(),
    url: ACCOUNTABLE_SYNC_URL.value(), log: (...a) => logger.warn(...a) });
}
exports.accountableSync = onRequest({ secrets: [ACCOUNTABLE_SYNC_SECRET], timeoutSeconds: 60, maxInstances: 3 }, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  const raw = req.rawBody ? req.rawBody.toString('utf8') : '';
  const a = accountable();
  const v = a.verify(req.headers || {}, raw);
  if (!v.ok) { res.status(v.status).json({ error: v.error }); return; }
  let body = null;
  try { body = JSON.parse(raw); } catch (e) { res.status(400).json({ error: 'Not JSON.' }); return; }
  try {
    const out = await a.applyDay(body);
    if (out.status === 200) logger.info('accountable day in', out.body); else logger.warn('accountable day refused', out.body);
    res.status(out.status).json(out.body);
  } catch (e) {
    logger.error('accountable day failed', e && e.message);
    res.status(500).json({ error: 'Ledger could not save the day.' });
  }
});
// food from Ledger that aCcountable couldn't take yet, tried again every half hour
exports.onAccountableRetryTick = onSchedule({ schedule: 'every 30 minutes', timeZone: 'Etc/UTC', secrets: [ACCOUNTABLE_SYNC_SECRET], maxInstances: 1 }, async () => {
  const out = await accountable().retryPending();
  if (out.tried) logger.info('accountable retry', out);
});
// only what aCcountable hears about: a plan write that changes none of it costs nothing
const accountableView = (date, p) => { const o = createAccountable({ db: null }).outboundOf(date, p, []); return JSON.stringify([o.training, o.mealsDone, o.foodPlan]); };
async function accountablePush(dates) {
  const a = accountable();
  for (const d of dates) {
    try { const out = await a.pushDay(d); if (out.sent !== undefined) logger.info('accountable day out', d, out); }
    catch (e) { logger.warn('accountable push failed', d, e && e.message); }
  }
}
exports.onPlanForAccountable = onDocumentWritten({ document: 'ledger_plans/{date}', secrets: [ACCOUNTABLE_SYNC_SECRET] }, async (event) => {
  const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
  const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  const date = event.params.date;
  if (accountableView(date, before) === accountableView(date, after)) return;
  await accountablePush([date]);
});
// (named for weight, its first job; it also carries food added in Ledger, 2026-11-25 — a
// rename would make a deploy delete and recreate it)
exports.onWeightForAccountable = onDocumentWritten({ document: 'ledger_sessions/{id}', secrets: [ACCOUNTABLE_SYNC_SECRET] }, async (event) => {
  const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
  const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  const added = diaryAdditions(before, after);
  if (added.length) {
    try { const out = await accountable().pushDay(after.date, { diaryAdded: added }); logger.info('accountable food out', after.date, added.length, out); }
    catch (e) { logger.warn('accountable food push failed', e && e.message); }
    return;
  }
  const isW = (x) => !!x && x.type === 'weight';
  if (!isW(before) && !isW(after)) return;
  if (isW(before) && isW(after) && before.date === after.date && Number(before.weightKg) === Number(after.weightKg)) return;
  await accountablePush([before && before.date, after && after.date].filter((d, i, l) => d && l.indexOf(d) === i));
});

// Daily tasks at Home (docs/HOME_DAILY.md): hourly, in each person's own timezone, what
// was left on earlier days moves onto today's list, today's repeating tasks are added, and
// at the morning time chosen one message says what's on it. At once, too, when daily tasks
// are switched on or their repeating tasks change. Bookkeeping it writes never re-runs it.
function daily(withPush) {
  const e = withPush ? engine() : null;
  return createDaily({ db, log: (...a) => logger.warn(...a), notify: e ? (uid, m) => e.sendDailyMorning(uid, m, common()) : null });
}
const DAILY_BOOKKEEPING = ['lastRollDate', 'lastNotifiedDate', 'lastRunAt'];
exports.onDailyTick = onSchedule({ schedule: 'every 60 minutes', timeZone: 'Etc/UTC', secrets: [VAPID_PRIVATE_KEY] }, async () => {
  const out = await daily(true).runAll();
  if (out.errors.length) logger.warn('daily tick', out); else logger.info('daily tick', out);
});
// Reminders (functions/remind.js): every minute, in Shaun's timezone, his daily reminders
// (Morning Prime, Wind-down, the Comms sweep, his own) and any Action's "Remind me" time.
// Each fires once; Prime, Wind-down and the sweep stay quiet once they're done.
exports.onReminderTick = onSchedule({ schedule: 'every 1 minutes', timeZone: 'Etc/UTC', secrets: [VAPID_PRIVATE_KEY] }, async () => {
  const e = engine(), ev = common();
  const out = await createReminders({
    db,
    log: (...a) => logger.warn(...a),
    claim: (id, info) => e.claimEvent(id, info),
    send: (uid, payload) => e.sendPushToUser(uid, payload, { urgency: 'high', ttl: 30 * 60, vapidPublicKey: ev.vapidPublicKey }),
    appLink: (params) => appLink(ev.appUrl, params)
  }).run();
  if (out.sent || out.errors.length) report('reminder tick', out);
});
// ---- The coach (coach.js, 2026-11-25) ----
// A new Action gets a "why it matters" line from Claude; and up to three nudges a day, at
// late morning, mid-afternoon and early evening, only when the day is slipping.
function claudeClient() {
  const Anthropic = require('@anthropic-ai/sdk');
  const AnthropicClient = Anthropic.default || Anthropic;
  return new AnthropicClient({ apiKey: ANTHROPIC_API_KEY.value() });
}
exports.onActionCreatedWhy = onDocumentCreated({ document: 'ledger_commitments/{id}', secrets: [ANTHROPIC_API_KEY], maxInstances: 3 }, async (event) => {
  const snap = event.data;
  if (!snap) return;
  try {
    const out = await createCoach({ db, client: claudeClient(), log: (...a) => logger.warn(...a) }).suggestWhy(event.params.id, snap.data());
    if (out && out.why) logger.info('why suggested', { id: event.params.id });
  } catch (e) { logger.warn('why not suggested', e && e.message); }
});
exports.onNudgeTick = onSchedule({ schedule: 'every 10 minutes', timeZone: 'Etc/UTC', secrets: [ANTHROPIC_API_KEY, VAPID_PRIVATE_KEY], maxInstances: 1 }, async () => {
  const e = engine(), ev = common();
  const out = await createCoach({
    db, client: claudeClient(),
    log: (...a) => logger.warn(...a),
    claim: (id, info) => e.claimEvent(id, info),
    send: (uid, payload) => e.sendPushToUser(uid, payload, { urgency: 'normal', ttl: 60 * 60, vapidPublicKey: ev.vapidPublicKey }),
    appLink: (params) => appLink(ev.appUrl, params)
  }).nudge();
  if (out.sent || out.errors.length) report('nudge tick', out);
});
// Who's cooking (meals.js, 2026-12-01): at 8 in the morning, in their own timezone, each
// person cooking a meal that day at Home hears it once.
exports.onMealsCookTick = onSchedule({ schedule: 'every 15 minutes', timeZone: 'Etc/UTC', secrets: [VAPID_PRIVATE_KEY], maxInstances: 1 }, async () => {
  const e = engine(), ev = common();
  const out = await createMealsCook({
    db,
    claim: (id, info) => e.claimEvent(id, info),
    send: (uid, payload) => e.sendPushToUser(uid, payload, { urgency: 'normal', ttl: 6 * 3600, vapidPublicKey: ev.vapidPublicKey }),
    appLink: (params) => appLink(ev.appUrl, params)
  }).run();
  if (out.sent || out.errors.length) report('meals cook tick', out);
});
exports.onDailyWritten = onDocumentWritten(
  { document: 'ledger_home_daily/{uid}' },
  async (event) => {
    const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
    const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
    if (!after || after.status !== 'active') return;
    if (before && sameApartFrom(before, after, DAILY_BOOKKEEPING)) return;
    logger.info('daily written', await daily(false).runOne(event.data.after.ref));
  }
);
exports.onDailyRepeatWritten = onDocumentWritten(
  { document: 'ledger_home_daily/{uid}/repeats/{repId}' },
  async (event) => {
    if (!event.data || !event.data.after || !event.data.after.exists) return;
    logger.info('daily repeat written', await daily(false).runOne(db.collection('ledger_home_daily').doc(event.params.uid)));
  }
);
