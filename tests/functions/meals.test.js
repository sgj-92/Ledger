// Ledger — who's cooking (functions/meals.js), against the Firestore emulator with a fixed
// clock: at 8 in the morning, in their own timezone, each person cooking that day hears it
// once, with what it is and who it's for; "Eating out" and "Takeaway" are nobody's; someone
// no longer at Home hears nothing; next week's plan isn't this week's.
//
//   cd functions && npm install
//   npx firebase emulators:exec --only firestore --project demo-ledger "node ../tests/functions/meals.test.js"

const path = require('path');
const fnDir = path.join(__dirname, '../../functions');
const admin = require(path.join(fnDir, 'node_modules/firebase-admin'));
const { createMealsCook, mondayOf } = require(path.join(fnDir, 'meals.js'));
const { createEngine, appLink } = require(path.join(fnDir, 'push.js'));

admin.initializeApp({ projectId: 'demo-ledger' });
const db = admin.firestore();
let passed = 0, failed = 0;
function check(cond, name, extra) {
  if (cond) { passed++; console.log('PASS ' + name); }
  else { failed++; console.log('FAIL ' + name + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); }
}
const engine = createEngine({ db, send: async () => ({}), deleteField: () => admin.firestore.FieldValue.delete() });
let sent = [];
async function run(iso) {
  sent = [];
  return createMealsCook({ db, now: () => new Date(iso), claim: (id, info) => engine.claimEvent(id, info),
    send: async (uid, p) => { sent.push(Object.assign({ uid }, p)); }, appLink: (q) => appLink('https://ledger.sgj.luxe/', q) }).run();
}

(async () => {
  for (const c of ['ledger_home_meals', 'ledger_home_members', 'ledger_home_daily', 'ledger_push_events', 'ledger_meta']) {
    const s = await db.collection(c).get(); await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  check(mondayOf('2026-12-02') === '2026-11-30' && mondayOf('2026-11-30') === '2026-11-30' && mondayOf('2026-12-06') === '2026-11-30', 'the week starts on Monday');
  const M = (role, name) => ({ homeId: 'shaun', role, status: 'active', displayName: name });
  await db.doc('ledger_home_members/shaun').set(M('admin', 'Shaun'));
  await db.doc('ledger_home_members/abi').set(M('admin', 'Abi'));
  await db.doc('ledger_home_members/magda').set(M('member', 'Magda'));
  await db.doc('ledger_home_members/ex').set(Object.assign(M('member', 'Ex'), { status: 'removed' }));
  await db.doc('ledger_meta/reminders').set({ tz: 'Europe/London' });
  // Wednesday 2 December: Magda cooks lunch and dinner; Shaun breakfast; Thursday is out
  await db.doc('ledger_home_meals/shaun_2026-11-30').set({ homeId: 'shaun', weekStart: '2026-11-30',
    people: [{ id: 'p1', name: 'Abi' }, { id: 'p2', name: 'Leo' }, { id: 'p3', name: 'Sam' }],
    days: {
      wed: { cooks: { b: 'shaun', l: 'magda', d: 'magda' }, meals: { p1: { d: 'Salmon' }, p2: { d: 'Salmon', l: 'Sandwich' }, p3: { d: 'Fish fingers' } } },
      thu: { cooks: { d: 'out', l: 'takeaway', b: 'ex' } }
    } });
  await db.doc('ledger_home_meals/shaun_2026-12-07').set({ homeId: 'shaun', weekStart: '2026-12-07', people: [], days: { wed: { cooks: { d: 'abi' } } } });

  let out = await run('2026-12-02T07:30:00Z');
  check(sent.length === 0, 'before 8: nothing', out);
  out = await run('2026-12-02T08:05:00Z');
  const mg = sent.find((x) => x.uid === 'magda'), sh = sent.find((x) => x.uid === 'shaun');
  check(sent.length === 2 && mg && sh, 'at 8: Magda and Shaun, each once', sent.map((x) => x.uid));
  check(mg.title === 'You’re cooking lunch and dinner today' && /Dinner: Salmon \(Abi, Leo\) · Fish fingers \(Sam\)/.test(mg.body) && /Lunch: Sandwich \(Leo\)/.test(mg.body),
    'what she cooks, what it is and who it\'s for', mg);
  check(sh.title === 'You’re cooking breakfast today' && /Breakfast: not planned yet/.test(sh.body), 'a meal not planned yet says so', sh);
  check(/home=meals/.test(mg.url) && mg.kind === 'home' && !sent.some((x) => x.uid === 'abi'), 'it opens the planner; next week\'s cook isn\'t told this week');
  out = await run('2026-12-02T08:20:00Z');
  check(sent.length === 0, 'once a day', out);
  out = await run('2026-12-03T08:01:00Z');
  check(sent.length === 0, 'eating out, a takeaway, and someone no longer at Home: nobody told', sent);

  // her own timezone: Magda in Dubai hears it at 8 there (04:00 London)
  await db.doc('ledger_home_daily/magda').set({ homeId: 'shaun', uid: 'magda', timezone: 'Asia/Dubai', status: 'active' });
  await db.doc('ledger_home_meals/shaun_2026-11-30').set({ days: { fri: { cooks: { d: 'magda' } } } }, { merge: true });
  out = await run('2026-12-04T04:05:00Z');
  check(sent.length === 1 && sent[0].uid === 'magda' && /dinner/.test(sent[0].title), 'in her own timezone: 8 in Dubai', sent);
  out = await run('2026-12-04T08:05:00Z');
  check(!sent.some((x) => x.uid === 'magda'), 'and not again at 8 in London');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
