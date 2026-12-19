import { addDays } from '../dates';
import { primeSignatureOf, sigCommitList, sigRecord, SIG_COMMIT_TITLE, SIG_MAX_COMMITS } from '../signature';
import type { Action, Plan } from '../types';
import { WK_WEEKDAYS, wkLines, wkOutcome, wkSettled, wordKeptBasis, wordKeptSummary } from '../wordKept';

const TODAY = '2026-12-19';            // a Saturday
const d = (n: number) => addDays(TODAY, -n);
const at = (date: string, h = 17) => new Date(date + 'T' + (h < 10 ? '0' : '') + h + ':00:00').toISOString();
const signed = (date: string, commits: { k: string; t: string }[] | null, extra: Partial<Plan> = {}): Plan => ({
  date,
  ...extra,
  primeSignature: { v: 1, w: 320, h: 120, strokes: [[1, 1, 20, 20]], signedAt: at(date, 7), ...(commits ? { commits } : {}) },
});
const act = (id: string, over: Partial<Action>): Action => ({ id, title: id, date: d(5), status: 'planned', ...over } as Action);

describe('the signed list on the signature', () => {
  it('keeps every Action and training listed, as keys and titles', () => {
    const l = sigCommitList({
      actions: [{ id: 'x', title: ' Payroll ' }, { id: 'y', title: 'Deck' }],
      training: [{ type: 'cardio', label: 'Cardio' }],
    });
    expect(l).toEqual([{ k: 'a:x', t: 'Payroll' }, { k: 'a:y', t: 'Deck' }, { k: 't:cardio', t: 'Cardio' }]);
  });
  it('caps the list at 60 and titles at 120 characters', () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ id: 'a' + i, title: 'x'.repeat(200) }));
    const l = sigCommitList({ actions: many, training: [] });
    expect(l).toHaveLength(SIG_MAX_COMMITS);
    expect(l[0].t).toHaveLength(SIG_COMMIT_TITLE);
  });
  it('writes the list with the signature (drawn or tapped), and reads it back', () => {
    const c = [{ k: 'a:x', t: 'Payroll' }];
    expect(sigRecord([[1, 1, 5, 5]], 'T', false, c).commits).toEqual(c);
    expect(sigRecord([], 'T', true, c).commits).toEqual(c);
    expect(sigRecord([[1, 1, 5, 5]], 'T')).not.toHaveProperty('commits');
    expect(primeSignatureOf(signed(d(1), c))!.commits).toEqual(c);
    expect(primeSignatureOf(signed(d(1), null))).not.toHaveProperty('commits');
  });
  it('drops malformed entries when reading', () => {
    const p = { primeSignature: { signedAt: 'T', strokes: [[1, 2]], commits: [{ k: 'a:x', t: 'ok' }, null, { t: 'no key' }, { k: '' }, { k: 't:hiit' }] } };
    expect(primeSignatureOf(p)!.commits).toEqual([{ k: 'a:x', t: 'ok' }, { k: 't:hiit', t: '' }]);
  });
});

describe('each item against what happened', () => {
  const plans: Record<string, Plan> = {
    [d(5)]: { date: d(5), trainingDetails: { cardio: { completed: true } } },
    [d(4)]: { date: d(4), trainingDetails: { resistance: { completed: true } } },
  };
  const D5 = d(5);
  const by = (a: Action[]) => Object.fromEntries(a.map((x) => [x.id, x]));

  it('kept: done on the day signed (or already done before it)', () => {
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { status: 'completed', completedAt: at(D5) })]), plans)).toBe('kept');
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { status: 'completed', completedAt: at(d(6)) })]), plans)).toBe('kept');
  });
  it('late: done the next day', () => {
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { status: 'completed', completedAt: at(d(4)), date: d(4) })]), plans)).toBe('late');
  });
  it('moved: its date is now after the day signed, and it was not done in grace', () => {
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { date: d(2) })]), plans)).toBe('moved');
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { status: 'completed', completedAt: at(d(2)), date: d(2) })]), plans)).toBe('moved');
  });
  it('broken: still open on its day once the grace is over', () => {
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { date: D5 })]), plans)).toBe('broken');
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { date: d(6) })]), plans)).toBe('broken');
  });
  it('done after its grace counts as moved, whatever its date', () => {
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { date: D5, status: 'completed', completedAt: at(d(2)) })]), plans)).toBe('moved');
  });
  it('a key that is neither an Action nor training settles as broken', () => {
    expect(wkOutcome('x:1', D5, TODAY, {}, plans)).toBe('broken');
    expect(wkOutcome('x:1', TODAY, TODAY, {}, plans)).toBe('pending');
  });
  it('disrupted or not done: broken, even if moved, even today', () => {
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { date: d(2), status: 'disrupted' })]), plans)).toBe('broken');
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { date: D5, status: 'not_done' })]), plans)).toBe('broken');
    expect(wkOutcome('a:x', d(1), TODAY, by([act('x', { date: d(1), status: 'not_done' })]), plans)).toBe('broken');
    expect(wkOutcome('a:x', TODAY, TODAY, by([act('x', { date: TODAY, status: 'not_done' })]), plans)).toBe('broken');
  });
  it('done with no completedAt: its date says when (later than the next day is moved)', () => {
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { status: 'completed', date: d(2) })]), plans)).toBe('moved');
  });
  it('deleted: the Action is gone', () => {
    expect(wkOutcome('a:gone', D5, TODAY, {}, plans)).toBe('deleted');
  });
  it('uses the local date of completedAt, not its UTC date', () => {
    const late = new Date(D5 + 'T23:30:00');     // late on the day, local
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { status: 'completed', completedAt: late.toISOString() })]), plans)).toBe('kept');
  });
  it('falls back to the Action\'s date when a completion has no time', () => {
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { status: 'completed', date: D5 })]), plans)).toBe('kept');
    expect(wkOutcome('a:x', D5, TODAY, by([act('x', { status: 'completed', date: d(4) })]), plans)).toBe('late');
  });
  it('training: done that day is kept, the next day late, otherwise broken', () => {
    expect(wkOutcome('t:cardio', D5, TODAY, {}, plans)).toBe('kept');
    expect(wkOutcome('t:resistance', D5, TODAY, {}, plans)).toBe('late');
    expect(wkOutcome('t:hiit', D5, TODAY, {}, plans)).toBe('broken');
  });
  it('today: done is kept; open is pending; moved past tomorrow is moved; gone is deleted', () => {
    expect(wkOutcome('a:x', TODAY, TODAY, by([act('x', { date: TODAY, status: 'completed', completedAt: at(TODAY) })]), plans)).toBe('kept');
    expect(wkOutcome('a:x', TODAY, TODAY, by([act('x', { date: TODAY })]), plans)).toBe('pending');
    expect(wkOutcome('a:x', TODAY, TODAY, by([act('x', { date: addDays(TODAY, 1) })]), plans)).toBe('pending');
    expect(wkOutcome('a:x', TODAY, TODAY, by([act('x', { date: addDays(TODAY, 3) })]), plans)).toBe('moved');
    expect(wkOutcome('a:gone', TODAY, TODAY, {}, plans)).toBe('deleted');
    expect(wkOutcome('t:cardio', TODAY, TODAY, {}, plans)).toBe('pending');
  });
  it('yesterday: done today is late; still open is in grace; gone is deleted', () => {
    const Y = d(1);
    expect(wkOutcome('a:x', Y, TODAY, by([act('x', { date: TODAY, status: 'completed', completedAt: at(TODAY) })]), plans)).toBe('late');
    expect(wkOutcome('a:x', Y, TODAY, by([act('x', { date: Y })]), plans)).toBe('pending');
    expect(wkOutcome('a:x', Y, TODAY, by([act('x', { date: TODAY })]), plans)).toBe('pending');
    expect(wkOutcome('a:gone', Y, TODAY, {}, plans)).toBe('deleted');
    expect(wkOutcome('t:hiit', Y, TODAY, {}, plans)).toBe('pending');
  });
});

describe('the 30-day tally', () => {
  // six signed days: d(6) all kept; d(5) one late, one broken; d(4) moved + deleted; d(3) kept;
  // d(2) Payroll broken again; today one done, one pending. d(8) signed before the list was kept.
  const actions: Action[] = [
    act('p1', { title: 'Payroll', date: d(6), status: 'completed', completedAt: at(d(6)) }),
    act('k1', { title: 'Call Mum', date: d(5), status: 'completed', completedAt: at(d(4)) }),
    act('p2', { title: 'Payroll', date: d(5) }),
    act('m1', { title: 'Deck', date: d(1) }),
    act('k2', { title: 'Dentist', date: d(3), status: 'completed', completedAt: at(d(3)) }),
    act('p3', { title: 'payroll ', date: d(2) }),
    act('t1', { title: 'Inbox', date: TODAY, status: 'completed', completedAt: at(TODAY) }),
    act('t2', { title: 'Payroll', date: TODAY }),
  ];
  const plans: Record<string, Plan> = {
    [d(8)]: signed(d(8), null),
    [d(6)]: signed(d(6), [{ k: 'a:p1', t: 'Payroll' }, { k: 't:cardio', t: 'Cardio' }], { trainingDetails: { cardio: { completed: true } } }),
    [d(5)]: signed(d(5), [{ k: 'a:k1', t: 'Call Mum' }, { k: 'a:p2', t: 'Payroll' }]),
    [d(4)]: signed(d(4), [{ k: 'a:m1', t: 'Deck' }, { k: 'a:gone', t: 'Garage' }]),
    [d(3)]: signed(d(3), [{ k: 'a:k2', t: 'Dentist' }]),
    [d(2)]: signed(d(2), [{ k: 'a:p3', t: 'Payroll' }]),
    [TODAY]: signed(TODAY, [{ k: 'a:t1', t: 'Inbox' }, { k: 'a:t2', t: 'Payroll' }]),
    [d(40)]: signed(d(40), [{ k: 'a:old', t: 'Old' }]),       // outside the window
    [d(7)]: { date: d(7) },                                    // not signed
  };
  const s = wordKeptSummary(plans, actions, TODAY);

  it('counts days with a list, and days signed without one apart', () => {
    expect(s.from).toBe(d(29));
    expect(s.to).toBe(TODAY);
    expect(s.signedDays).toBe(6);
    expect(s.noList).toBe(1);
  });
  it('counts each outcome, moved and deleted inside broken', () => {
    expect(s.items).toBe(10);
    expect(s.kept).toBe(4);       // p1, cardio, k2, t1
    expect(s.late).toBe(1);       // k1
    expect(s.moved).toBe(1);      // m1
    expect(s.deleted).toBe(1);    // gone
    expect(s.broken).toBe(4);     // p2, p3, + moved + deleted
    expect(s.pending).toBe(1);    // t2
    expect(wkSettled(s)).toBe(9);
  });
  it('rates what is settled', () => {
    expect(s.rate).toBe(Math.round((100 * 5) / 9));
    expect(s.onTimeRate).toBe(Math.round((100 * 4) / 9));
  });
  it('streaks run over the signed days: something broken ends one', () => {
    // today kept (t1 done, t2 pending), then d(2) broken: stop
    expect(s.streak).toBe(1);
    // d(6) kept (1), d(5) broken, d(4) broken, d(3) kept (1), d(2) broken, today (1)
    expect(s.bestStreak).toBe(1);
  });
  it('a run of kept days; unsigned days and all-pending days neither end nor add to it', () => {
    const p: Record<string, Plan> = {
      [d(3)]: signed(d(3), [{ k: 't:cardio', t: 'Cardio' }], { trainingDetails: { cardio: { completed: true } } }),
      [d(2)]: signed(d(2), [{ k: 't:cardio', t: 'Cardio' }], { trainingDetails: { cardio: { completed: true } } }),
      [d(1)]: signed(d(1), [{ k: 't:cardio', t: 'Cardio' }], { trainingDetails: { cardio: { completed: true } } }),
    };
    const r = wordKeptSummary(p, [], TODAY);
    expect(r.streak).toBe(3);
    expect(r.bestStreak).toBe(3);
    // today signed with nothing done yet: skipped, not broken
    const r2 = wordKeptSummary({ ...p, [TODAY]: signed(TODAY, [{ k: 't:hiit', t: 'HIIT' }]) }, [], TODAY);
    expect(r2.streak).toBe(3);
    expect(r2.pending).toBe(1);
    // a gap with no signature doesn't end the run
    const r3 = wordKeptSummary({ ...p, [d(6)]: signed(d(6), [{ k: 't:cardio', t: 'Cardio' }], { trainingDetails: { cardio: { completed: true } } }) }, [], TODAY);
    expect(r3.streak).toBe(4);
  });
  it('names the repeat offenders: signed 2+ days and broken 2+, worst first', () => {
    // Payroll: signed d(6) kept, d(5) broken, d(2) broken, today pending → signed 4, broken 2
    expect(s.repeat).toEqual([{ t: 'Payroll', signed: 4, broken: 2 }]);
  });
  it('splits by weekday, Monday first, kept including late, pending left out', () => {
    expect(s.byWeekday.map((w) => w.d)).toEqual(WK_WEEKDAYS);
    const total = s.byWeekday.reduce((n, w) => n + w.items, 0);
    const kept = s.byWeekday.reduce((n, w) => n + w.kept, 0);
    expect(total).toBe(9);
    expect(kept).toBe(5);
    expect(s.byWeekday[5].items).toBe(1);   // Saturday = today: t1 done (t2 pending)
  });
  it('lists the days newest first with each outcome', () => {
    expect(s.days.map((x) => x.date)).toEqual([TODAY, d(2), d(3), d(4), d(5), d(6)]);
    expect(s.days[3].items).toEqual([{ k: 'a:m1', t: 'Deck', outcome: 'moved' }, { k: 'a:gone', t: 'Garage', outcome: 'deleted' }]);
  });
  it('has a stable basis that changes with the numbers', () => {
    expect(wordKeptBasis(s)).toBe(wordKeptBasis(wordKeptSummary(plans, actions, TODAY)));
    const more = wordKeptSummary(plans, actions.map((a) => (a.id === 't2' ? { ...a, status: 'completed', completedAt: at(TODAY) } as Action : a)), TODAY);
    expect(wordKeptBasis(more)).not.toBe(wordKeptBasis(s));
  });
  it('writes the card\'s lines', () => {
    const l = wkLines(s);
    expect(l.headline).toBe('Kept 5 of 9 you signed for · 30 days');
    expect(l.split).toBe('4 on the day · 1 late · 4 broken (1 moved, 1 deleted)');
    expect(l.streak).toBe('1 day in a row kept · best 1');
  });
  it('is empty with nothing signed', () => {
    const e = wordKeptSummary({}, [], TODAY);
    expect(e.signedDays).toBe(0);
    expect(e.items).toBe(0);
    expect(e.rate).toBeNull();
    expect(e.onTimeRate).toBeNull();
    expect(e.repeat).toEqual([]);
    expect(e.days).toEqual([]);
  });
});
