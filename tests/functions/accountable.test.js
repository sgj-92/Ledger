// Ledger — the aCcountable sync, the server half (functions/accountable.js), against the
// Firestore emulator with a stand-in aCcountable: a day in is signed, applied only where it
// differs and marked; two cardio sessions stay two; aCcountable's meals lead; its food fills
// the day while Ledger's rating and checks stay; weight in and out; Ledger's day goes back
// signed, in the contract's shape; and nothing echoes.
//
//   cd functions && npm install
//   npx firebase emulators:exec --only firestore --project demo-ledger "node ../tests/functions/accountable.test.js"

const path = require('path');
const crypto = require('crypto');
const fnDir = path.join(__dirname, '../../functions');
const admin = require(path.join(fnDir, 'node_modules/firebase-admin'));
const { createAccountable, sign, mealId, diaryAdditions, foodPlanOf } = require(path.join(fnDir, 'accountable.js'));

admin.initializeApp({ projectId: 'demo-ledger' });
const db = admin.firestore();

let passed = 0, failed = 0;
function check(cond, name, extra) {
  if (cond) { passed++; console.log('PASS ' + name); }
  else { failed++; console.log('FAIL ' + name + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); }
}
const SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
const URL_ = 'https://acc.example/functions/v1/ledger-sync';
let NOW = new Date('2026-11-24T09:00:00Z');
const sent = [];
let answer = 200;
async function fakeFetch(url, init) {
  sent.push({ url, headers: init.headers, body: init.body });
  return { ok: answer < 300, status: answer, json: async () => ({}) };
}
const acc = () => createAccountable({ db, fetch: fakeFetch, secret: SECRET, url: URL_, now: () => NOW });
const D = '2026-11-24';
const get = async (p) => { const s = await db.doc(p).get(); return s.exists ? s.data() : null; };
const day = (over) => Object.assign({
  v: 1, origin: 'accountable', date: D,
  training: [
    { ref: 'acc:session:run1', type: 'cardio', title: 'Run', startTime: '07:00', durationMin: 30 },
    { ref: 'acc:session:walk1', type: 'cardio', title: 'Walk', startTime: '18:00', durationMin: 45 },
    { ref: 'acc:session:pad1', type: 'padel', title: 'Padel', startTime: '19:30', durationMin: 90 }
  ],
  meals: [
    { ref: 'acc:meal:2026-11-24:lunch', name: 'Meal 2', time: '13:00', tag: 'pre', kcal: 620, done: false,
      foods: [{ name: 'Chicken breast', amount: '180 g', kcal: 216, done: false }, { name: 'Basmati rice (dry)', amount: '100 g', kcal: 350, done: false }],
      planned: [{ planItemId: 'x', grams: 180 }] },
    { ref: 'acc:meal:2026-11-24:breakfast', name: 'Meal 1', time: '08:00', tag: null, kcal: 400, done: true, foods: [{ name: 'Eggs', amount: '2 eggs', kcal: 143 }] }
  ],
  nutrition: { eatenKcal: 1204, proteinG: 96, carbsG: 140, fatG: 31, targetKcal: 2400, targetProteinG: 180, targetCarbsG: 270, targetFatG: 67,
    dayType: 'Padel day', diaryOnly: false, diary: ['Meal 1: Eggs · 2 eggs · 100 g (143 kcal)'] },
  weightKg: 98.3
}, over || {});

(async () => {
  await fetch('http://' + process.env.FIRESTORE_EMULATOR_HOST + '/emulator/v1/projects/demo-ledger/databases/(default)/documents', { method: 'DELETE' });

  // ---- the signature ----
  const raw = JSON.stringify(day());
  const ts = String(NOW.getTime());
  check(acc().verify({ 'x-sync-timestamp': ts, 'x-sync-signature': sign(SECRET, ts, raw) }, raw).ok, 'a signed day is accepted');
  check(acc().verify({ 'x-sync-timestamp': ts, 'x-sync-signature': sign(SECRET, ts, raw) }, raw + ' ').status === 401, 'a changed body is refused (401)');
  check(acc().verify({ 'x-sync-timestamp': ts, 'x-sync-signature': sign('another-secret-0123456789abcdef0123456789', ts, raw) }, raw).status === 401, 'another secret is refused');
  const old = String(NOW.getTime() - 6 * 60 * 1000);
  check(acc().verify({ 'x-sync-timestamp': old, 'x-sync-signature': sign(SECRET, old, raw) }, raw).status === 401, 'more than five minutes old is refused');
  check(acc().verify({}, raw).status === 401, 'no headers: refused');
  check(createAccountable({ db, fetch: fakeFetch, secret: 'short', url: URL_ }).verify({ 'x-sync-timestamp': ts, 'x-sync-signature': sign('short', ts, raw) }, raw).status === 503,
    'without a real secret set, the sync says it isn\'t set up (503)');
  check((await acc().applyDay({ v: 1, origin: 'ledger', date: D })).status === 400, 'a day not from aCcountable is refused (400)');

  // ---- a day in: Ledger already has the day, with its own things on it ----
  await db.doc('ledger_plans/' + D).set({ date: D, restDay: false, trainingTypes: ['yoga'], trainingDetails: { yoga: { activityTime: '06:30', durationMin: 20, notes: 'mine' } },
    meals: [{ id: 'm1', text: 'Porridge', completed: true, completedAt: '2026-11-24T07:00:00Z', nutritionEntryId: 'n1' }, { id: 'm2', text: 'Something', completed: false }],
    morningPrime: { completedAt: '2026-11-24T07:30:00Z' } });
  await db.doc('ledger_sessions/n1').set({ type: 'nutrition', date: D, foodDiary: 'Porridge', dayRating: 'good', glutenFree: true, sufficientWater: true });
  const r1 = await acc().applyDay(day());
  check(r1.status === 200 && r1.body.changed.training && r1.body.changed.meals && r1.body.changed.nutrition && r1.body.changed.weight, 'the day is applied', r1.body);
  let plan = await get('ledger_plans/' + D);
  check(JSON.stringify(plan.trainingTypes) === '["cardio","padel","yoga"]', 'training: cardio and padel added; Ledger\'s yoga, not yet seen by aCcountable, stays', plan.trainingTypes);
  const cardio = plan.trainingDetails.cardio;
  check(cardio.activityTime === '07:00' && cardio.durationMin === 30 && cardio.syncSessions.length === 2 && cardio.syncSessions[1].title === 'Walk' && cardio.syncSessions[1].startTime === '18:00',
    'two cardio sessions stay two: the run leads, the walk is kept with its ref', cardio);
  check(plan.trainingDetails.yoga.notes === 'mine' && plan.morningPrime && plan.morningPrime.completedAt, 'nothing else on the day is touched (yoga\'s notes, Morning Prime)');
  const lunch = plan.meals.find((m) => m.ref === 'acc:meal:2026-11-24:lunch');
  check(plan.meals.filter((m) => m.source === 'accountable')[0].ref === 'acc:meal:2026-11-24:breakfast' && lunch && lunch.time === '13:00' && lunch.kcal === 620 && lunch.source === 'accountable' && lunch.id === mealId(lunch.ref)
    && /Chicken breast 180 g/.test(lunch.text) && lunch.foods.length === 2 && !('planned' in lunch), 'meals: aCcountable\'s, in time order, with time, kcal and foods (not its bookkeeping)', plan.meals);
  check(plan.meals[0].text === 'Porridge' && plan.meals[0].completed && plan.meals[1].text === 'Something' && plan.meals[1].id === 'm2',
    'Ledger\'s own Food Plan lines all stay, ticked or not, first and in their order (2026-12-21)', plan.meals.map((m) => m.text));
  check(plan.meals.find((m) => m.ref === 'acc:meal:2026-11-24:breakfast').completed === true && !lunch.completed, 'done comes across: breakfast done, lunch not');
  check(!!plan.syncedFromAccountableAt, 'the plan is marked as from aCcountable');
  const nut = await get('ledger_sessions/n1');
  check(nut.foodDiary === 'Meal 1: Eggs · 2 eggs · 100 g (143 kcal)' && nut.foodDiarySource === 'accountable' && nut.accountable.eatenKcal === 1204 && nut.accountable.targetProteinG === 180 && nut.accountable.dayType === 'Padel day',
    'nutrition: aCcountable\'s food fills the day\'s record', nut);
  check(nut.dayRating === 'good' && nut.glutenFree === true && nut.sufficientWater === true, 'the day rating and daily checks stay Ledger\'s');
  check(nut.foodDiaryLedger === 'Porridge', 'the diary typed in Ledger first is kept aside, never lost');
  const w = await get('ledger_sessions/acc-weight-' + D);
  check(w && w.type === 'weight' && w.weightKg === 98.3 && w.syncSource === 'accountable', 'weight: a weigh-in for the day');
  const meta = await get('ledger_meta/accountable');
  check(meta && meta.lastInDate === D && meta.lastInAt, 'the app can see when it last heard (ledger_meta/accountable)');

  // ---- nothing echoes ----
  sent.length = 0;
  const e1 = await acc().pushDay(D);
  check(e1.skipped === 'unchanged' && sent.length === 0, 'right after a day in, Ledger has nothing new to send back', e1);

  // ---- the same day again: nothing is written ----
  const before = (await db.doc('ledger_plans/' + D).get()).updateTime;
  NOW = new Date('2026-11-24T09:05:00Z');
  const r2 = await acc().applyDay(day());
  const after = (await db.doc('ledger_plans/' + D).get()).updateTime;
  check(r2.status === 200 && !r2.body.changed.training && !r2.body.changed.meals && !r2.body.changed.nutrition && !r2.body.changed.weight && before.isEqual(after),
    'the same day again changes nothing', r2.body);

  // ---- Ledger changes: the walk moves, a meal is ticked, a weigh-in ----
  plan = await get('ledger_plans/' + D);
  plan.trainingDetails.cardio.activityTime = '07:15';
  plan.trainingDetails.cardio.durationMin = 40;
  plan.meals = plan.meals.map((m) => (m.ref === 'acc:meal:2026-11-24:lunch' ? Object.assign({}, m, { completed: true, completedAt: '2026-11-24T13:10:00Z' }) : m));
  await db.doc('ledger_plans/' + D).set(plan);
  await db.doc('ledger_sessions/w2').set({ type: 'weight', date: D, weightKg: 98.0, activityTime: '23:00', createdAt: '2026-11-24T10:00:00Z' });
  NOW = new Date('2026-11-24T10:00:00Z');
  const o1 = await acc().pushDay(D);
  check(o1.sent === true && sent.length === 1 && sent[0].url === URL_, 'Ledger\'s change goes to aCcountable', o1);
  const msg = JSON.parse(sent[0].body);
  const h = sent[0].headers;
  check(h['x-sync-signature'] === sign(SECRET, h['x-sync-timestamp'], sent[0].body) && h['x-sync-timestamp'] === String(NOW.getTime()), 'signed as the contract says');
  check(msg.v === 1 && msg.origin === 'ledger' && msg.date === D, 'v 1, from Ledger, the day');
  const refs = msg.training.map((t) => t.ref + '@' + t.startTime + '/' + t.durationMin);
  check(JSON.stringify(refs) === JSON.stringify(['acc:session:run1@07:15/40', 'acc:session:walk1@18:00/45', 'acc:session:pad1@19:30/90', 'ledger:2026-11-24:yoga@06:30/20']),
    'every session goes back with its ref: the run as changed, the walk and padel as they were, Ledger\'s yoga as ledger:…', refs);
  check(JSON.stringify(msg.mealsDone) === JSON.stringify(['acc:meal:2026-11-24:breakfast', 'acc:meal:2026-11-24:lunch']), 'mealsDone: the aCcountable meals ticked', msg.mealsDone);
  check(msg.weightKg === 98, 'weightKg: the day\'s latest weigh-in', msg.weightKg);
  sent.length = 0;
  const o2 = await acc().pushDay(D);
  check(o2.skipped === 'unchanged' && !sent.length, 'sent once: the same day isn\'t sent twice');

  // ---- aCcountable fails: it's said, and tried again next time ----
  plan.trainingDetails.padel = Object.assign({}, plan.trainingDetails.padel, { activityTime: '20:00' });
  await db.doc('ledger_plans/' + D).set(plan);
  answer = 500;
  const o3 = await acc().pushDay(D);
  const meta2 = await get('ledger_meta/accountable');
  check(o3.sent === false && /500/.test(meta2.lastError || ''), 'a failed send is recorded for the app to show');
  answer = 200; sent.length = 0;
  check((await acc().pushDay(D)).sent === true && sent.length === 1, 'and goes on the next change');

  // ---- a type aCcountable drops goes; one Ledger has logged stays ----
  plan = await get('ledger_plans/' + D);
  plan.trainingDetails.padel = Object.assign({}, plan.trainingDetails.padel, { completed: true, sessionId: 's9' });
  await db.doc('ledger_plans/' + D).set(plan);
  NOW = new Date('2026-11-24T11:00:00Z');
  await acc().applyDay(day({ training: [{ ref: 'acc:session:run1', type: 'cardio', title: 'Run', startTime: '07:15', durationMin: 40 }] }));
  plan = await get('ledger_plans/' + D);
  check(plan.trainingTypes.indexOf('padel') > -1 && plan.trainingTypes.indexOf('yoga') > -1, 'a logged session and one aCcountable never had both stay', plan.trainingTypes);
  check(plan.trainingDetails.cardio.syncSessions.length === 1, 'the walk aCcountable removed is gone from cardio');

  // ---- an empty day Ledger never spoke about stays quiet ----
  sent.length = 0;
  await db.doc('ledger_plans/2026-11-30').set({ date: '2026-11-30', restDay: false, trainingTypes: [], meals: [], morningPrime: { checks: {} } });
  check((await acc().pushDay('2026-11-30')).skipped === 'empty' && !sent.length, 'a day with nothing on it isn\'t sent');
  check((await createAccountable({ db, fetch: fakeFetch, secret: '', url: URL_ }).pushDay(D)).skipped === 'not set up', 'without the secret, nothing is sent');

  // ---- sizes are bounded, odd values ignored ----
  NOW = new Date('2026-11-25T09:00:00Z');
  const big = day({ date: '2026-11-25', training: [{ ref: 'acc:x', type: 'skydiving', startTime: '25:99' }, { ref: 'acc:y', type: 'yoga', startTime: '7:5', durationMin: 'x' }],
    meals: [{ ref: 'acc:m', name: 'x'.repeat(500), time: 'noon', foods: [] }], weightKg: 9999 });
  const r3 = await acc().applyDay(big);
  const p25 = await get('ledger_plans/2026-11-25');
  check(r3.status === 200 && JSON.stringify(p25.trainingTypes) === '["yoga"]' && p25.trainingDetails.yoga.activityTime === '' && p25.trainingDetails.yoga.durationMin === null
    && p25.meals[0].name.length <= 80 && p25.meals[0].time === null && !(await get('ledger_sessions/acc-weight-2026-11-25')),
    'unknown types, bad times, long names and impossible weights are cleaned, not stored', p25);

  // ---- steps, from Apple Health through aCcountable (2026-12-28) ----
  NOW = new Date('2026-11-27T09:00:00Z');
  const s1 = await acc().applyDay(day({ date: '2026-11-27', steps: 6412.4 }));
  const st1 = await get('ledger_sessions/acc-steps-2026-11-27');
  check(s1.body.changed.steps && st1 && st1.type === 'steps' && st1.date === '2026-11-27' && st1.steps === 6412 && st1.syncSource === 'accountable' && st1.updatedAt,
    'steps: a Steps record for the day', st1);
  NOW = new Date('2026-11-27T18:00:00Z');
  const s2 = await acc().applyDay(day({ date: '2026-11-27', steps: 11250 }));
  check(s2.body.changed.steps && (await get('ledger_sessions/acc-steps-2026-11-27')).steps === 11250, 'steps: later in the day, the count goes up');
  const s3 = await acc().applyDay(day({ date: '2026-11-27', steps: 11250 }));
  check(!s3.body.changed.steps, 'steps: the same count again changes nothing');
  const s4 = await acc().applyDay(day({ date: '2026-11-27', steps: null }));
  check(!s4.body.changed.steps && (await get('ledger_sessions/acc-steps-2026-11-27')).steps === 11250, 'steps: none from aCcountable never deletes Ledger\'s');
  await db.doc('ledger_sessions/mine').set({ type: 'steps', date: '2026-11-28', steps: 4000, loggedAt: '2026-11-28T08:00:00Z', updatedAt: '2026-11-28T08:00:00Z', createdAt: '2026-11-28T08:00:00Z' });
  NOW = new Date('2026-11-28T20:00:00Z');
  await acc().applyDay(day({ date: '2026-11-28', steps: 9100 }));
  const mine = await get('ledger_sessions/mine');
  check(mine.steps === 9100 && mine.updatedAt === NOW.toISOString() && !(await get('ledger_sessions/acc-steps-2026-11-28')), 'steps: one typed in Ledger takes Health\'s count, no second record', mine);
  await acc().applyDay(day({ date: '2026-11-29', steps: 999999 }));
  await acc().applyDay(day({ date: '2026-11-30', steps: 'lots' }));
  check(!(await get('ledger_sessions/acc-steps-2026-11-29')) && !(await get('ledger_sessions/acc-steps-2026-11-30')), 'steps: impossible counts are ignored');
  // a day sent only for its steps leaves everything else alone, even training aCcountable sent before
  NOW = new Date('2026-11-24T21:00:00Z');
  const planBefore = await get('ledger_plans/' + D);
  const so = await acc().applyDay({ v: 1, origin: 'accountable', date: D, stepsOnly: true, training: [], meals: [], nutrition: null, weightKg: null, carbLevel: null, steps: 12001 });
  const planAfter = await get('ledger_plans/' + D);
  check(so.status === 200 && so.body.changed.steps && !so.body.changed.training && !so.body.changed.meals && !so.body.changed.nutrition && !so.body.changed.weight
    && JSON.stringify(planAfter) === JSON.stringify(planBefore) && (await get('ledger_sessions/acc-steps-' + D)).steps === 12001,
    'steps only: the steps are kept, the day\'s training and meals untouched', so.body);
  const wipe = await acc().applyDay({ v: 1, origin: 'accountable', date: D, training: [], meals: [], nutrition: null, weightKg: null, steps: 12001 });
  check(wipe.body.changed.training, '(without stepsOnly, an empty training list is aCcountable saying the day has none)');
  await db.doc('ledger_plans/' + D).set(planBefore);

  sent.length = 0;
  NOW = new Date('2026-11-27T18:05:00Z');
  const e2 = await acc().pushDay('2026-11-27');
  check(e2.skipped === 'unchanged' && sent.length === 0, 'steps: never sent back', e2);

  // ---- text only: nothing aCcountable sends can become markup in Ledger ----
  NOW = new Date('2026-11-26T09:00:00Z');
  await acc().applyDay(day({ date: '2026-11-26', training: [{ ref: 'acc:z', type: 'cardio', title: '<img src=x onerror=alert(1)>Run', startTime: '07:00' }],
    meals: [{ ref: 'acc:m2', name: '<b>Lunch</b>', foods: [{ name: '<i>Rice</i>', amount: '100 g' }] }],
    nutrition: Object.assign({}, day().nutrition, { diary: ['<script>x</script>Eggs'] }) }));
  const p26 = await get('ledger_plans/2026-11-26');
  const n26 = await get('ledger_sessions/acc-nutrition-2026-11-26');
  const all26 = JSON.stringify([p26.trainingDetails.cardio.syncSessions, p26.meals, n26.accountable.diary, n26.foodDiary]);
  check(!/[<>]/.test(all26) && /Run/.test(all26) && /Lunch/.test(all26), 'no < or > is stored from aCcountable: titles, meals, foods and diary are text', all26);

  // ---- the day's carbs: aCcountable decides on TBD days (and unset ones); Shaun's choice stands ----
  NOW = new Date('2026-11-27T09:00:00Z');
  const D27 = '2026-11-27', carbs = (level) => day({ date: D27, training: [], meals: [], carbLevel: level });
  await db.doc('ledger_plans/' + D27).set({ date: D27, restDay: false, trainingTypes: [], meals: [], carbLevel: 'normal', fasting: false });
  const c0 = await acc().applyDay(carbs('high'));
  check(!c0.body.changed.carbs && (await get('ledger_plans/' + D27)).carbLevel === 'normal', 'a level Shaun chose in Ledger stands');
  await db.doc('ledger_plans/' + D27).set({ carbLevel: null, fasting: false, carbByAccountable: true }, { merge: true });
  const c1 = await acc().applyDay(carbs(null));
  check(!c1.body.changed.carbs && (await get('ledger_plans/' + D27)).carbLevel === null, 'TBD, and aCcountable says nothing: still TBD');
  const c2 = await acc().applyDay(carbs('high'));
  let p27 = await get('ledger_plans/' + D27);
  check(c2.body.changed.carbs && p27.carbLevel === 'high' && p27.fasting === false && p27.carbSource === 'accountable' && p27.carbByAccountable === true, 'TBD: aCcountable decides High Carb', p27);
  await acc().applyDay(carbs('fasting'));
  p27 = await get('ledger_plans/' + D27);
  check(p27.fasting === true && p27.carbLevel === null, 'and can change its mind: a fasting day', p27);
  check(!(await acc().applyDay(carbs('fasting'))).body.changed.carbs, 'the same carbs again change nothing');
  await db.doc('ledger_plans/2026-11-29').set({ date: '2026-11-29', restDay: false, trainingTypes: [], meals: [] });
  await acc().applyDay(day({ date: '2026-11-29', training: [], meals: [], carbLevel: 'low' }));
  const p29 = await get('ledger_plans/2026-11-29');
  check(p29.carbLevel === 'low' && p29.carbByAccountable === true, 'a day with nothing chosen takes aCcountable\'s', p29);
  await acc().applyDay(day({ date: '2026-11-28', training: [], meals: [], carbLevel: 'ketogenic' }));
  check(!(await get('ledger_plans/2026-11-28')) || !(await get('ledger_plans/2026-11-28')).carbSource, 'an unknown carbLevel is ignored');

  // ---- food added in Ledger goes to aCcountable: new lines only ----
  const N = (o) => Object.assign({ type: 'nutrition', date: '2026-11-25' }, o);
  const a1 = diaryAdditions(N({ foodDiary: 'Porridge' }), N({ foodDiary: 'Porridge\nEggs and toast\nPorridge' }));
  check(a1.length === 2 && a1[0].text === 'Eggs and toast' && a1[1].text === 'Porridge' && a1.every((x) => /^ledger:diary:2026-11-25:/.test(x.ref)),
    'Ledger\'s own diary: the lines added are sent (a second Porridge counts), each with a ref', a1);
  check(diaryAdditions(N({ foodDiary: 'Porridge\nEggs' }), N({ foodDiary: 'Porridge' })).length === 0, 'a line deleted in Ledger isn\'t sent');
  check(diaryAdditions(N({ foodDiary: 'Porridge' }), N({ foodDiary: 'Porridge oats' })).map((x) => x.text).join() === 'Porridge oats', 'a changed line goes as new text (the old one stays in aCcountable)');
  check(diaryAdditions(N({ foodDiary: 'Mine' }), N({ foodDiary: 'Meal 1: Eggs', foodDiarySource: 'accountable' })).length === 0, 'aCcountable\'s own diary arriving is never sent back');
  const accDay = { foodDiarySource: 'accountable', foodDiary: 'Meal 1: Eggs' };
  const a2 = diaryAdditions(N(Object.assign({ accAdd: [{ id: 'f1', text: 'Apple' }] }, accDay)), N(Object.assign({ accAdd: [{ id: 'f1', text: 'Apple' }, { id: 'f2', text: '2 <b>eggs</b> and toast' }] }, accDay)));
  check(a2.length === 1 && a2[0].ref === 'ledger:diary:2026-11-25:f2' && a2[0].text === '2 beggs/b and toast', 'on aCcountable\'s days, "Add food" entries go once each, as text', a2);
  check(diaryAdditions(null, { type: 'weight', date: '2026-11-25' }).length === 0, 'other records add no food');
  // sent with the day, even when nothing else changed; kept and resent if aCcountable fails
  const D25 = '2026-11-25';
  NOW = new Date('2026-11-25T12:00:00Z');
  sent.length = 0;
  await acc().pushDay(D25);                                    // whatever the day is, said once
  sent.length = 0;
  answer = 503;
  const f1 = await acc().pushDay(D25, { diaryAdded: [{ ref: 'ledger:diary:2026-11-25:f2', text: 'Eggs and toast' }] });
  check(f1.sent === false && sent.length === 1 && JSON.parse(sent[0].body).diaryAdded.length === 1, 'food goes with the day even when nothing else changed');
  answer = 200; sent.length = 0;
  const f2 = await acc().pushDay(D25, { diaryAdded: [{ ref: 'ledger:diary:2026-11-25:f3', text: 'Apple' }] });
  const body25 = sent.length ? JSON.parse(sent[0].body) : {};
  check(f2.sent === true && JSON.stringify((body25.diaryAdded || []).map((x) => x.text)) === '["Eggs and toast","Apple"]', 'what failed to send goes with the next, once', body25.diaryAdded);
  sent.length = 0;
  check((await acc().pushDay(D25)).skipped === 'unchanged' && !sent.length, 'and once across, it isn\'t sent again');
  // and food still waiting is tried again on its own, without another change to the day
  answer = 429;
  await acc().pushDay(D25, { diaryAdded: [{ ref: 'ledger:diary:2026-11-25:f4', text: 'Pear' }] });
  check((await get('ledger_sync/accountable-' + D25)).hasPending === true, 'a refusal (429: out of AI calls) leaves the food waiting');
  answer = 200; sent.length = 0;
  const rp = await acc().retryPending();
  const rb = sent.length ? JSON.parse(sent[0].body) : {};
  check(rp.sent === 1 && (rb.diaryAdded || []).map((x) => x.text).join() === 'Pear' && (await get('ledger_sync/accountable-' + D25)).hasPending === false,
    'the retry sends it once aCcountable takes it, and stops', rp);
  sent.length = 0;
  check((await acc().retryPending()).tried === 0 && !sent.length, 'nothing waiting: nothing sent');

  // ---- the Food Plan (2026-12-21): Ledger's own lines out, aCcountable's meals merged onto them ----
  const DF = '2026-12-21';
  const fpPlan = { date: DF, restDay: false, trainingTypes: [], meals: [
    { id: 'l1', text: '08:00 Breakfast: 3 eggs, 2 slices sourdough, coffee', completed: false },
    'Lunch: chicken wrap',
    { id: 'l3', text: '19:00 Dinner: salmon, rice', completed: true, completedAt: '2026-12-21T19:30:00Z', nutritionEntryId: 'nF' },
    { id: 'acc_x', ref: 'acc:meal:old', source: 'accountable', text: 'Meal 9', time: '21:00', completed: false },
    { id: 'l5', text: '', completed: false }
  ] };
  const fp = foodPlanOf(fpPlan, DF);
  check(JSON.stringify(fp) === JSON.stringify([
    { id: 'l1', text: '08:00 Breakfast: 3 eggs, 2 slices sourdough, coffee', time: '08:00', done: false },
    { id: DF + '_m1', text: 'Lunch: chicken wrap', time: null, done: false },
    { id: 'l3', text: '19:00 Dinner: salmon, rice', time: '19:00', done: true }
  ]), 'foodPlan: Ledger\'s own lines in plan order, a plain line with the apps\' id, time from the text; aCcountable\'s meals and empty lines left out', fp);
  check(JSON.stringify(createAccountable({ db: null }).outboundOf(DF, { date: DF, meals: [] }, []).foodPlan) === '[]', 'an empty Food Plan still goes, as []');
  check(foodPlanOf({ meals: Array.from({ length: 30 }, (_, i) => 'Meal ' + i) }, DF).length === 20, 'at most 20 lines');
  await db.doc('ledger_plans/' + DF).set(fpPlan);
  await db.doc('ledger_sync/accountable-' + DF).set({ outHash: 'x' });
  NOW = new Date('2026-12-21T09:00:00Z');
  const fpDay = (meals) => ({ v: 1, origin: 'accountable', date: DF, training: [], meals });
  const egg = { ref: 'acc:meal:2026-12-21:l1', planLineId: 'l1', name: 'Breakfast', time: '08:00', tag: null, kcal: 520, done: false,
    foods: [{ name: 'Eggs', amount: '3', kcal: 216 }, { name: 'Sourdough', amount: '2 slices', kcal: 260 }, { name: 'Coffee', amount: null, kcal: 5 }] };
  const din = { ref: 'acc:meal:2026-12-21:l3', planLineId: 'l3', name: 'Dinner', time: '19:00', tag: null, kcal: 700, done: false, foods: [{ name: 'Salmon', amount: '150 g', kcal: 300 }] };
  const gone = { ref: 'acc:meal:2026-12-21:deleted', planLineId: 'l-deleted', name: 'Snack', time: '16:00', kcal: 150, done: false, foods: [] };
  const fr = await acc().applyDay(fpDay([egg, din, gone]));
  let pf = await get('ledger_plans/' + DF);
  const l1 = pf.meals.find((m) => m.id === 'l1');
  check(fr.status === 200 && l1 && l1.text === '08:00 Breakfast: 3 eggs, 2 slices sourdough, coffee' && l1.ref === egg.ref && l1.kcal === 520 && l1.foods.length === 3
    && l1.accLinked === true && !l1.source && l1.completed === false, 'a meal made from a line is merged onto it: its id and words stay, ref, kcal and foods are added', l1);
  check(pf.meals.filter((m) => m.ref === egg.ref).length === 1, 'merged, not added beside it');
  check(pf.meals.some((m) => m.id === DF + '_m1' && m.text === 'Lunch: chicken wrap') && pf.meals.some((m) => m.id === 'l5'),
    'own lines aCcountable sent nothing for are kept, unticked included', pf.meals.map((m) => m.id));
  check(!pf.meals.some((m) => m.ref === 'acc:meal:old'), 'an aCcountable meal it no longer sends goes');
  check(!pf.meals.some((m) => m.ref === gone.ref), 'a meal from a line since deleted isn\'t added');
  check(JSON.stringify(pf.meals.map((m) => m.id)) === JSON.stringify(['l1', DF + '_m1', 'l3', 'l5']), 'own lines keep their order', pf.meals.map((m) => m.id));
  const l3 = pf.meals.find((m) => m.id === 'l3');
  check(l3.ref === din.ref && l3.completed === true && l3.loggedInLedger === true && l3.nutritionEntryId === 'nF',
    'a line ticked before it was merged is marked as logged in Ledger (its food is in the diary already)', l3);
  const outF = createAccountable({ db: null }).outboundOf(DF, pf, []);
  check(outF.foodPlan.length === 4 - 1 && outF.foodPlan.some((x) => x.id === 'l1' && x.text === l1.text), 'merged lines stay in foodPlan', outF.foodPlan);
  check(outF.mealsDone.indexOf(din.ref) === -1, 'mealsDone leaves out a merged line Ledger logged itself: no double log', outF.mealsDone);
  sent.length = 0;
  check((await acc().pushDay(DF)).skipped === 'unchanged' && !sent.length, 'merging sends nothing back');
  // ticking the merged line in Ledger: its ref goes in mealsDone (the app writes no diary for it)
  pf.meals = pf.meals.map((m) => (m.id === 'l1' ? Object.assign({}, m, { completed: true, completedAt: '2026-12-21T08:20:00Z' }) : m));
  await db.doc('ledger_plans/' + DF).set(pf);
  const tk = await acc().pushDay(DF);
  const tkBody = sent.length ? JSON.parse(sent[0].body) : {};
  check(tk.sent === true && JSON.stringify(tkBody.mealsDone) === JSON.stringify([egg.ref]) && tkBody.foodPlan.find((x) => x.id === 'l1').done === true,
    'ticking a merged line sends its ref in mealsDone', tkBody);
  // the same meals again: nothing changes
  NOW = new Date('2026-12-21T09:05:00Z');
  const fr2 = await acc().applyDay(fpDay([Object.assign({}, egg, { done: true }), din]));
  check(!fr2.body.changed.meals, 'the same merged meals again change nothing', fr2.body);
  // editing a line's words: the trigger's view changes, and it goes
  const view = (p) => { const o = createAccountable({ db: null }).outboundOf(DF, p, []); return JSON.stringify([o.training, o.mealsDone, o.foodPlan]); };
  pf = await get('ledger_plans/' + DF);
  const edited = Object.assign({}, pf, { meals: pf.meals.map((m) => (m.id === DF + '_m1' ? Object.assign({}, m, { text: 'Lunch: chicken wrap, apple' }) : m)) });
  check(view(pf) !== view(edited), 'editing the Food Plan changes what the plan trigger watches, so the day goes');
  const added = Object.assign({}, pf, { meals: pf.meals.concat([{ id: 'l9', text: 'Snack: yoghurt' }]) });
  check(view(pf) !== view(added), 'adding a line does too');
  // a day with only a Food Plan goes; an empty one Ledger never spoke about doesn't
  sent.length = 0;
  const DO = '2026-12-22';
  await db.doc('ledger_plans/' + DO).set({ date: DO, restDay: false, trainingTypes: [], meals: [{ id: 'q1', text: '08:00 Oats' }] });
  const only = await acc().pushDay(DO);
  check(only.sent === true && JSON.parse(sent[0].body).foodPlan[0].text === '08:00 Oats', 'a day with only a Food Plan is sent', only);
  sent.length = 0;
  await db.doc('ledger_plans/2026-12-23').set({ date: '2026-12-23', restDay: false, trainingTypes: [], meals: [] });
  check((await acc().pushDay('2026-12-23')).skipped === 'empty' && !sent.length, 'an empty day still isn\'t');
  // without planLineId (an older aCcountable), meals come in beside the lines, as before
  const DP = '2026-12-24';
  await db.doc('ledger_plans/' + DP).set({ date: DP, restDay: false, trainingTypes: [], meals: [{ id: 'z1', text: 'Mine', completed: false }] });
  await acc().applyDay({ v: 1, origin: 'accountable', date: DP, training: [], meals: [{ ref: 'acc:meal:z', name: 'Meal 1', time: '08:00', kcal: 300, foods: [] }] });
  const pp = await get('ledger_plans/' + DP);
  check(pp.meals.length === 2 && pp.meals[0].id === 'z1' && pp.meals[1].source === 'accountable', 'without planLineId: aCcountable\'s meal beside Ledger\'s line, which stays', pp.meals);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
