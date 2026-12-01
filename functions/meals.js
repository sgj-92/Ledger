// Ledger — who's cooking (2026-12-01, Shaun): the week's meals at Home (docs/HOME_MEALS.md)
// say who cooks each meal of the day. At 8 in the morning, in their own timezone, each
// person cooking that day hears it once: "You're cooking dinner today", with what it is and
// who it's for. "Eating out" and "Takeaway" are nobody's to cook.
//
// createMealsCook({ db, now, send, claim, appLink }) → { run() }
//   send(uid, payload), claim(eventId, info) → bool, appLink(params) → url

const { localNow } = require('./recur');

const MEALS = 'ledger_home_meals';
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const SLOTS = [['b', 'breakfast'], ['l', 'lunch'], ['d', 'dinner']];
const HOUR = 8;
const clip = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
function addDays(date, n) { return new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
function mondayOf(date) { const t = Date.parse(date + 'T00:00:00Z'); return addDays(date, -((new Date(t).getUTCDay() + 6) % 7)); }

function createMealsCook(deps) {
  const db = deps.db;
  const clock = deps.now || (() => new Date());

  // a person's timezone: their daily tasks' setting, else the owner's reminders', else London
  async function tzOf(uid, homeId) {
    const d = await db.collection('ledger_home_daily').doc(uid).get();
    if (d.exists && (d.data() || {}).timezone) return d.data().timezone;
    if (uid === homeId) {
      const r = await db.collection('ledger_meta').doc('reminders').get();
      if (r.exists && (r.data() || {}).tz) return r.data().tz;
    }
    return 'Europe/London';
  }

  async function run() {
    const out = { sent: 0, skipped: 0, errors: [] };
    const t = clock();
    // the weeks anyone could be in now (timezones either side of the date line)
    const utc = t.toISOString().slice(0, 10);
    const weeks = Array.from(new Set([mondayOf(addDays(utc, -1)), mondayOf(utc), mondayOf(addDays(utc, 1))]));
    const docs = [];
    for (const w of weeks) (await db.collection(MEALS).where('weekStart', '==', w).get()).docs.forEach((d) => docs.push(d));
    for (const doc of docs) {
      const m = doc.data() || {};
      const days = m.days || {}, people = Array.isArray(m.people) ? m.people : [];
      const cooks = new Set();
      DAYS.forEach((day) => { const c = (days[day] || {}).cooks || {}; SLOTS.forEach(([s]) => { if (c[s] && c[s] !== 'out' && c[s] !== 'takeaway') cooks.add(c[s]); }); });
      for (const uid of cooks) {
        try {
          const mem = await db.collection('ledger_home_members').doc(uid).get();
          const md = mem.exists ? mem.data() || {} : null;
          if (!md || md.homeId !== m.homeId || md.status !== 'active') { out.skipped++; continue; }
          const local = localNow(await tzOf(uid, m.homeId), t);
          if (local.hour !== HOUR || mondayOf(local.date) !== m.weekStart) continue;
          const day = DAYS[(new Date(local.date + 'T00:00:00Z').getUTCDay() + 6) % 7];
          const x = days[day] || {}, c = x.cooks || {}, meals = x.meals || {};
          const mine = SLOTS.filter(([s]) => c[s] === uid);
          if (!mine.length) continue;
          if (!(await deps.claim('cook_' + m.homeId + '_' + local.date + '_' + uid, { recipientUid: uid, kind: 'home_cook' }))) { out.skipped++; continue; }
          // "Dinner: Salmon (Abi, Leo) · Fish fingers (Sam)"
          const lines = mine.map(([s, label]) => {
            const what = {};
            people.forEach((p) => { const v = clip(((meals[p.id] || {})[s]) || '', 60); if (v) (what[v] = what[v] || []).push(clip(p.name, 20)); });
            const parts = Object.keys(what).map((v) => v + ' (' + what[v].join(', ') + ')');
            return label.charAt(0).toUpperCase() + label.slice(1) + (parts.length ? ': ' + parts.join(' · ') : ': not planned yet');
          });
          const names = mine.map(([, label]) => label);
          await deps.send(uid, {
            title: 'You’re cooking ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]) + ' today',
            body: lines.join('\n').slice(0, 300),
            url: deps.appLink({ home: 'meals' }), tag: 'ledger-meals-cook', renotify: true, kind: 'home'
          });
          out.sent++;
        } catch (e) { out.errors.push(uid + ': ' + (e && e.message)); }
      }
    }
    return out;
  }
  return { run };
}

module.exports = { createMealsCook, mondayOf };
