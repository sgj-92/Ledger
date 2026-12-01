// Ledger — Ask Claude, full access (2026-12-01, Shaun: "I want Claude to have full access to
// be able to add, amend and delete any part of the app"). docs/CLAUDE_ASSISTANT.md §14.
//
// One small set of tools over the parts of Shaun's Ledger the earlier phases didn't reach:
//   S&J clients and team, conversations and matters, People (keep in touch), challenges,
//   a day's plan (training, Nutrition Plan, Food Plan, focus block, Flow order, notes),
//   Settings (routines, targets, week start, sweep channels) and reminders (and nudges).
//
//   get_records   read one area (or one record in it)
//   propose_record   create, update (a field-level patch) or delete one record
//
// Each area names its fields and checks every value; a field it doesn't name is refused, so
// Claude can never write a shape Ledger can't show. Like the other phases, nothing here
// writes: each change goes back to Ledger, which makes it as Shaun, under the rules, with
// the record as it was kept for Undo. Never: roles, membership, devices, push records,
// sign-in, or anyone else's private data — no area here reaches them.

const crypto = require('crypto');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const ATTENTION = ['needs_me', 'waiting_on_person', 'waiting_on_third_party', 'follow_up_later', 'no_action', 'closed'];
const TRAINING = ['padel', 'resistance', 'cardio', 'hiit', 'yoga'];
const REMIND_KINDS = ['prime', 'windDown', 'sweep', 'custom', 'reviewBusiness', 'reviewPersonal', 'reviewQuarter'];
const clip = (s, n) => String(s == null ? '' : s).replace(/[<>]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, n);
const newId = (p) => p + crypto.randomBytes(9).toString('hex');

// ---- value checks: each returns { v } or { e } ----
const ok = (v) => ({ v });
const bad = (e) => ({ e });
const str = (n, opts) => (x) => {
  if (x == null) return opts && opts.nullable ? ok(null) : bad('must be text');
  if (typeof x !== 'string') return bad('must be text');
  const v = clip(x, n);
  return !v && opts && opts.required ? bad('cannot be empty') : ok(opts && opts.nullable && !v ? null : v);
};
const text = (n) => (x) => (x == null ? ok('') : typeof x === 'string' ? ok(String(x).replace(/[<>]/g, '').slice(0, n)) : bad('must be text'));
const oneOf = (list, nullable) => (x) => (x == null && nullable ? ok(null) : list.indexOf(x) > -1 ? ok(x) : bad('must be one of ' + list.join(', ')));
const bool = (x) => (typeof x === 'boolean' ? ok(x) : bad('must be true or false'));
const num = (min, max, opts) => (x) => {
  if (x == null && opts && opts.nullable) return ok(null);
  const n = Number(x);
  if (typeof x === 'boolean' || x === '' || !isFinite(n) || n < min || n > max) return bad('must be a number from ' + min + ' to ' + max);
  return ok(opts && opts.int ? Math.round(n) : Math.round(n * 100) / 100);
};
const date = (nullable) => (x) => (x == null && nullable ? ok(null) : typeof x === 'string' && DATE_RE.test(x) ? ok(x) : bad('must be YYYY-MM-DD' + (nullable ? ' or null' : '')));
const time = (nullable) => (x) => (x == null || x === '' ? (nullable ? ok(null) : bad('must be HH:MM')) : typeof x === 'string' && TIME_RE.test(x) ? ok(x) : bad('must be HH:MM'));
const id = (nullable) => (x) => (x == null && nullable ? ok(null) : typeof x === 'string' && ID_RE.test(x) ? ok(x) : bad('must be an id'));
const list = (each, max) => (x) => {
  if (!Array.isArray(x)) return bad('must be a list');
  if (x.length > max) return bad('at most ' + max);
  const out = [];
  for (let i = 0; i < x.length; i++) { const r = each(x[i]); if (r.e) return bad('item ' + (i + 1) + ' ' + r.e); out.push(r.v); }
  return ok(out);
};
const shape = (fields, opts) => (x) => {
  if (x == null && opts && opts.nullable) return ok(null);
  if (!x || typeof x !== 'object' || Array.isArray(x)) return bad('must be an object');
  const out = {};
  for (const k of Object.keys(x)) {
    if (!fields[k]) return bad('has no field "' + k + '" (fields: ' + Object.keys(fields).join(', ') + ')');
    const r = fields[k](x[k]); if (r.e) return bad(k + ' ' + r.e); out[k] = r.v;
  }
  for (const k of (opts && opts.required) || []) if (!(k in out)) return bad('needs ' + k);
  return ok(out);
};

// routines: plan / move / windDown, each a list of steps
const routineItem = shape({ id: str(40, { required: true }), key: str(40, { nullable: true }), label: str(80, { required: true }), enabled: bool, custom: bool }, { required: ['id', 'label'] });
const ROUTINES = shape({ plan: list(routineItem, 20), move: list(routineItem, 20), windDown: list(routineItem, 20) });
const reminderItem = (x) => {
  const r = shape({ id: str(60, { required: true }), kind: oneOf(REMIND_KINDS), text: str(120), time: time(false),
    days: list(num(0, 6, { int: true }), 7), on: bool }, { required: ['id', 'kind', 'time'] })(x);
  if (r.e) return r;
  if (r.v.kind === 'custom' && !r.v.text) return bad('a custom reminder needs text');
  if (!('on' in r.v)) r.v.on = true;
  if (!('days' in r.v)) r.v.days = [];
  return r;
};
const trainingDetail = shape({ activityTime: time(true), durationMin: num(0, 600, { int: true, nullable: true }), venue: str(80, { nullable: true }),
  focus: str(120, { nullable: true }), notes: text(2000), completed: bool });

// ---- the areas ----
// coll: the collection; one: a single document (its id); key: 'date' when the id is a day;
// fields: what may be set; create: the new record, from what was given; del: may be removed.
const AREAS = {
  sj: {
    label: 'S&J clients and team (Smith & Johnson, his business)', coll: 'ledger_sj', del: true,
    fields: { kind: oneOf(['client', 'team']), name: str(80, { required: true }), detail: str(120, { nullable: true }), notes: text(4000), status: oneOf(['active', 'archived']) },
    create: (f) => (f.name && f.kind ? Object.assign({ detail: null, notes: '', status: 'active' }, f) : null),
    needs: 'kind and name',
    view: (r) => ({ kind: r.kind, name: r.name, detail: r.detail || null, notes: clip(r.notes, 600), status: r.status || 'active' })
  },
  conversations: {
    label: 'Comms conversations (who has the ball)', coll: 'ledger_conversations', del: true,
    fields: { title: str(120, { required: true }), category: oneOf(['personal', 'business'], true), attentionState: oneOf(ATTENTION),
      waitingOn: str(120), nextFollowUpAt: date(true), summary: str(500), notes: text(4000), matterId: id(true), sjId: id(true),
      channel: oneOf(['whatsapp', 'email', 'phone', 'teams', 'other'], true),
      participants: list(shape({ name: str(120, { required: true }), role: str(60) }, { required: ['name'] }), 20) },
    create: (f, now) => (f.title ? Object.assign({ matterId: null, participants: [{ name: f.title, role: '' }], category: null, tags: [], channel: 'other',
      externalRef: null, attentionState: 'needs_me', waitingOn: '', capturedAt: now, lastActivityAt: now, nextFollowUpAt: null, summary: '', notes: '',
      log: [{ at: now, kind: 'state', text: 'Started' }] }, f) : null),
    needs: 'title',
    view: (r) => ({ title: r.title, category: r.category || null, attentionState: r.attentionState, waitingOn: r.waitingOn || '', nextFollowUpAt: r.nextFollowUpAt || null,
      summary: clip(r.summary, 300), notes: clip(r.notes, 600), matterId: r.matterId || null, sjId: r.sjId || null, channel: r.channel || null, lastActivityAt: r.lastActivityAt || null })
  },
  matters: {
    label: 'Comms matters (the wider things happening)', coll: 'ledger_matters', del: true,
    fields: { title: str(120, { required: true }), area: oneOf(['personal', 'business'], true), status: oneOf(['active', 'closed']), summary: str(500), priorityId: id(true) },
    create: (f, now) => (f.title ? Object.assign({ area: null, status: 'active', priorityId: null, summary: '', closedAt: null, log: [{ at: now, kind: 'state', text: 'Opened' }] }, f) : null),
    needs: 'title',
    view: (r) => ({ title: r.title, area: r.area || null, status: r.status || 'active', summary: clip(r.summary, 300), priorityId: r.priorityId || null })
  },
  people: {
    label: 'People he keeps in touch with', coll: 'ledger_people', del: true,
    fields: { name: str(80, { required: true }), everyDays: num(1, 365, { int: true }), category: oneOf(['personal', 'business'], true), note: str(500), paused: bool },
    create: (f) => (f.name ? Object.assign({ everyDays: 14, category: null, note: '', spoke: [] }, f) : null),
    needs: 'name',
    view: (r) => ({ name: r.name, everyDays: r.everyDays || null, category: r.category || null, note: r.note || '', paused: !!r.paused,
      lastSpoke: (Array.isArray(r.spoke) ? r.spoke.slice().sort().pop() : null) || null })
  },
  challenges: {
    label: 'Challenges (e.g. 75 Hard): change the name or dates, or remove one', coll: 'ledger_challenges', del: true,
    fields: { title: str(80, { required: true }), startDate: date(false), endDate: date(false) },
    create: null,
    view: (r) => ({ title: r.title, startDate: r.startDate || null, endDate: r.endDate || null, status: r.status || 'active' })
  },
  plan: {
    label: 'A day\'s plan (id = the date): training, Nutrition Plan, Food Plan, focus block, Flow order, Day Notes', coll: 'ledger_plans', key: 'date', del: false,
    fields: {
      restDay: bool,
      trainingTypes: list(oneOf(TRAINING), 5),
      trainingDetails: (x) => {
        if (!x || typeof x !== 'object' || Array.isArray(x)) return bad('must be an object keyed by training type');
        const out = {};
        for (const k of Object.keys(x)) { if (TRAINING.indexOf(k) === -1) return bad('unknown training type ' + k); const r = trainingDetail(x[k] || {}); if (r.e) return bad(k + ' ' + r.e); out[k] = r.v; }
        return ok(out);
      },
      carbLevel: oneOf(['low', 'normal', 'high'], true),
      fasting: bool,
      carbByAccountable: bool,
      meals: list(str(200, { required: true }), 20),
      focusBlock: shape({ time: time(false), durationMin: num(15, 240, { int: true }), actionId: id(true) }, { nullable: true, required: ['time', 'durationMin'] }),
      actionOrder: list(id(false), 300),
      dayNotes: text(8000)
    },
    create: (f) => f,
    view: (r) => ({ restDay: !!r.restDay, trainingTypes: r.trainingTypes || [], trainingDetails: r.trainingDetails || {}, carbLevel: r.carbLevel || null,
      fasting: !!r.fasting, carbByAccountable: !!r.carbByAccountable, meals: (r.meals || []).map((m) => (typeof m === 'string' ? m : (m && m.text) || '')).filter(Boolean),
      focusBlock: r.focusBlock || null, actionOrder: r.actionOrder || [], dayNotes: clip(r.dayNotes, 1200) })
  },
  settings: {
    label: 'Settings: Morning Prime and Wind-down routines, target weight, week start, training target, Comms sweep channels', coll: 'ledger_meta', one: 'presets', del: false,
    fields: { routines: ROUTINES, targetWeightKg: num(30, 250, { nullable: true }), weekStartsOn: oneOf(['monday', 'sunday']),
      trainingTarget: shape({ daysPerWeek: num(0, 7, { int: true }), modalities: (x) => (x && typeof x === 'object' && !Array.isArray(x) ? ok(x) : bad('must be an object')) }, { nullable: true }),
      sweepChannels: list(str(40, { required: true }), 20) },
    create: null,
    view: (r) => ({ routines: r.routines || {}, targetWeightKg: r.targetWeightKg || null, weekStartsOn: r.weekStartsOn || 'monday', trainingTarget: r.trainingTarget || null, sweepChannels: r.sweepChannels || null })
  },
  reminders: {
    label: 'Reminders (time, days, on/off) and the coach\'s nudges', coll: 'ledger_meta', one: 'reminders', del: false,
    fields: { items: list(reminderItem, 40), nudges: bool },
    create: null,
    view: (r) => ({ items: r.items || [], nudges: r.nudges !== false })
  }
};
const AREA_NAMES = Object.keys(AREAS);

const TOOLS = [
  { name: 'get_records',
    description: 'Read one area of Shaun\'s Ledger, or one record in it (id; for "plan", the date). Areas: ' +
      AREA_NAMES.map((a) => a + ' (' + AREAS[a].label + ')').join('; ') + '. Returns each record with its id and fields.',
    input_schema: { type: 'object', properties: { area: { type: 'string', enum: AREA_NAMES }, id: { anyOf: [{ type: 'string' }, { type: 'null' }] } }, required: ['area', 'id'], additionalProperties: false } },
  { name: 'propose_record',
    description: 'Create, change or remove one record in an area (see get_records). update: "fields" holds only the fields to change. create: the new record\'s fields. ' +
      'delete: no fields. For "plan", id is the date (a day\'s plan is created when first changed). "settings" and "reminders" are single records (id null); send whole lists (routines.plan, items) as they should be. ' +
      'Read the record first, never guess a field. Adds and changes are saved at once with Undo; a removal waits for Shaun.',
    input_schema: { type: 'object', properties: {
      area: { type: 'string', enum: AREA_NAMES }, op: { type: 'string', enum: ['create', 'update', 'delete'] },
      id: { anyOf: [{ type: 'string' }, { type: 'null' }] }, fields: { anyOf: [{ type: 'object' }, { type: 'null' }] }
    }, required: ['area', 'op', 'id', 'fields'], additionalProperties: false } }
];
const READS = ['get_records'];

const SYSTEM_EXTRA = [
  '',
  'Full access (Shaun, 2026-12-01): you can add, change and remove anything in his Ledger, except sign-in, roles, Home membership, devices and other people\'s private data.',
  '- Beyond the tools above, get_records and propose_record reach: ' + AREA_NAMES.join(', ') + '. Read the record with get_records first; change only the fields he asks about.',
  '- An Action\'s other details (why it matters, its checklist, reminder, S&J client and team member, goal, matter or conversation, state such as waiting or blocked) go through propose_update_action.',
  '- Adds and changes are saved as soon as you finish, with Undo; you may say they are done. Removals, and anything that tells Abi or Magda something (a request to them, ticking off something they asked, tasks on their daily list), wait for his OK: say so.'
].join('\n');

function createRecordTools({ db, now = () => new Date() }) {
  async function readArea(a, rid) {
    const A = AREAS[a];
    if (A.one) { const d = await db.collection(A.coll).doc(A.one).get(); return { area: a, record: A.view(d.exists ? d.data() || {} : {}) }; }
    if (A.key === 'date') {
      if (!DATE_RE.test(rid || '')) return { error: 'For "plan", id is the date, YYYY-MM-DD.' };
      const d = await db.collection(A.coll).doc(rid).get();
      return { area: a, id: rid, record: A.view(d.exists ? d.data() || {} : {}), exists: d.exists };
    }
    if (rid) {
      if (!ID_RE.test(rid)) return { error: 'No record has that id.' };
      const d = await db.collection(A.coll).doc(rid).get();
      return d.exists ? { area: a, id: rid, record: A.view(d.data() || {}) } : { error: 'No record has that id. Read the area without an id to find it.' };
    }
    const s = await db.collection(A.coll).limit(300).get();
    const rows = s.docs.map((d) => Object.assign({ id: d.id }, A.view(d.data() || {})));
    return { area: a, count: rows.length, records: rows.slice(0, 150) };
  }

  async function readTool(name, input) {
    if (name !== 'get_records') return null;
    if (!AREAS[input.area]) return { error: 'Unknown area. Areas: ' + AREA_NAMES.join(', ') };
    return readArea(input.area, input.id || null);
  }

  async function proposeTool(name, input, ctx) {
    if (name !== 'propose_record') return null;
    const A = AREAS[input.area];
    if (!A) return { error: 'Unknown area. Areas: ' + AREA_NAMES.join(', ') };
    const op = input.op, changes = ctx.changes;
    if (changes.length >= 200) return { error: 'A proposal holds at most 200 changes.' };
    const add = (c) => { c.n = changes.length + 1; changes.push(c); return { ok: true, change: c.n, saved: c.confirm ? 'Waits for Shaun\'s OK.' : 'Saved as soon as you finish, with Undo.' }; };
    const fields = input.fields && typeof input.fields === 'object' && !Array.isArray(input.fields) ? input.fields : {};
    function checked(given) {
      const out = {};
      for (const k of Object.keys(given)) {
        if (!A.fields[k]) return { e: '"' + k + '" isn\'t a field of ' + input.area + '. Fields: ' + Object.keys(A.fields).join(', ') };
        const r = A.fields[k](given[k]); if (r.e) return { e: k + ' ' + r.e }; out[k] = r.v;
      }
      return { v: out };
    }
    const docId = A.one ? A.one : A.key === 'date' ? input.id : input.id;
    if (A.key === 'date' && !DATE_RE.test(docId || '')) return { error: 'For "plan", id is the date, YYYY-MM-DD.' };
    if (!A.one && A.key !== 'date' && op !== 'create' && !(docId && ID_RE.test(docId))) return { error: 'Which record? Give its id (get_records).' };
    if (op === 'delete' && !A.del) return { error: 'This can\'t be removed, only changed.' };
    if (op !== 'delete') { const pre = checked(fields); if (pre.e) return { error: pre.e }; }
    if (changes.some((c) => c.collection === A.coll && c.id === docId && op !== 'create')) return { error: 'That record already has a change in this proposal. Make each change once.' };

    if (op === 'create') {
      if (!A.create || A.one || A.key === 'date') return { error: input.area === 'plan' ? 'A day\'s plan is made by changing it: use op "update" with the date.' : 'New ' + input.area + ' can\'t be made here.' };
      const c = checked(fields); if (c.e) return { error: c.e };
      const rec = A.create(c.v, now().toISOString());
      if (!rec) return { error: 'A new one needs ' + A.needs + '.' };
      rec.createdAt = now().toISOString(); rec.createdVia = 'claude';
      return add({ kind: 'record_create', area: input.area, collection: A.coll, id: newId('r'), before: null, after: rec });
    }
    const snap = await db.collection(A.coll).doc(docId).get();
    if (!snap.exists && !(A.key === 'date' || A.one)) return { error: 'No record has that id. Use get_records.' };
    const cur = snap.exists ? snap.data() || {} : {};
    if (op === 'delete') {
      if (!A.del) return { error: 'This can\'t be removed, only changed.' };
      return add({ kind: 'record_delete', area: input.area, collection: A.coll, id: docId, before: cur, label: clip(cur.title || cur.name || docId, 120), confirm: true });
    }
    if (op !== 'update') return { error: 'op must be create, update or delete' };
    const c = checked(fields); if (c.e) return { error: c.e };
    const patch = c.v;
    // only what actually changes
    Object.keys(patch).forEach((k) => { if (JSON.stringify(cur[k] == null ? null : cur[k]) === JSON.stringify(patch[k])) delete patch[k]; });
    if (!Object.keys(patch).length) return { error: 'Nothing would change.' };
    const before = {};
    Object.keys(patch).forEach((k) => { before[k] = cur[k] === undefined ? null : cur[k]; });
    return add({ kind: 'record_update', area: input.area, collection: A.coll, id: docId, before, patch,
      label: clip(cur.title || cur.name || (A.key === 'date' ? docId : input.area), 120) });
  }

  return { readTool, proposeTool };
}

module.exports = { createRecordTools, TOOLS, READS, SYSTEM_EXTRA, AREAS };
