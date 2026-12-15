import {
  commsAll, commsCounts, commsVisible, Conv, cqAutoTarget, cqParse, cqPlan, CqRow, CqState, MatterRec, newConversation,
  parseParticipants, participantsText, peopleRows, personState, personWhen, sinceLabel, spokeToday,
} from '../commsCentre';

const today = '2026-12-15';
const matters: MatterRec[] = [{ id: 'm1', title: 'Pinewood sale', status: 'active' }, { id: 'm2', title: 'Old', status: 'closed' }];
const convs: Conv[] = [
  { id: 'a', title: 'Yusuf', attentionState: 'needs_me', category: 'business', lastActivityAt: '2026-12-14T09:00:00Z', matterId: 'm1' },
  { id: 'b', title: 'Solicitor', attentionState: 'waiting_on_third_party', category: 'business', lastActivityAt: '2026-12-01T09:00:00Z', nextFollowUpAt: '2026-12-14' },
  { id: 'c', title: 'Abi', attentionState: 'waiting_on_person', category: 'personal', lastActivityAt: '2026-12-10T09:00:00Z' },
  { id: 'd', title: 'Gone', attentionState: 'needs_me', matterId: 'm2' },
  { id: 'e', title: 'Done', attentionState: 'closed' },
];

test('counts and filters follow the web rules', () => {
  expect(commsCounts(convs, matters, today)).toEqual({ needs: 1, waiting: 2, due: 1 });
  expect(commsCounts(convs, matters, today, 'personal')).toEqual({ needs: 0, waiting: 1, due: 0 });
  expect(commsVisible('needs', '', 'all', convs, matters)!.convs.map((v) => v.id)).toEqual(['a']);
  expect(commsVisible('waiting', '', 'all', convs, matters)!.convs.map((v) => v.id)).toEqual(['b', 'c']);   // longest wait first
  expect(commsVisible('follow', '', 'all', convs, matters)!.convs.map((v) => v.id)).toEqual(['b']);
  const q = commsVisible('needs', 'pine', 'all', convs, matters)!;
  expect(q.convs.map((v) => v.id)).toEqual(['a']);
  expect(q.matters.map((m) => m.id)).toEqual(['m1']);
  expect(commsVisible('all', '', 'all', convs, matters)).toBeNull();
});

test('All: matters with their conversations, loose ones, then closed', () => {
  const all = commsAll('all', convs, matters);
  expect(all.groups.map((g) => [g.matter.id, g.convs.map((v) => v.id)])).toEqual([['m1', ['a']]]);
  expect(all.loose.map((v) => v.id)).toEqual(['c', 'b']);
  expect(all.closedConvs.map((v) => v.id)).toEqual(['d', 'e']);
  expect(all.closedMatters.map((m) => m.id)).toEqual(['m2']);
});

test('participants and since', () => {
  expect(parseParticipants('Yusuf (Client), Abi')).toEqual([{ name: 'Yusuf', role: 'Client' }, { name: 'Abi', role: '' }]);
  expect(participantsText({ id: 'x', participants: [{ name: 'Yusuf', role: 'Client' }, { name: 'Abi' }] })).toBe('Yusuf (Client), Abi');
  expect(sinceLabel('2026-12-15T08:00:00', today)).toBe('today');
  expect(sinceLabel('2026-12-05T08:00:00', today)).toBe('10 days');
  expect(sinceLabel('2026-11-01T08:00:00', today)).toBe('6 weeks');
});

test('a new conversation has Ledger’s shape', () => {
  const r = newConversation('n1', 'Nursery office', { category: 'personal', state: 'waiting_on_person', matterId: 'm1' }, 'T');
  expect(r).toMatchObject({ id: 'n1', title: 'Nursery office', matterId: 'm1', waitingOn: 'Nursery office', channel: 'other', tags: [], attentionState: 'waiting_on_person' });
  expect(r.log).toEqual([{ at: 'T', kind: 'state', text: 'Started · Waiting on them' }]);
});

test('keep in touch: when he last spoke, and who is due', () => {
  const people = [
    { id: 'p1', name: 'Clem', everyDays: 14, spoke: ['2026-11-20'] },
    { id: 'p2', name: 'Ben', everyDays: 7 },
    { id: 'p3', name: 'Ann', everyDays: 30, paused: true },
    { id: 'p4', name: 'Dee', everyDays: 30, spoke: ['2026-12-10'] },
  ];
  const cv: Conv[] = [{ id: 'k', personId: 'p1', log: [{ at: '2026-12-12T10:00:00', kind: 'call', text: 'x' }] }];
  const st = personState(people[0], cv, today);
  expect(st).toEqual({ last: '2026-12-12', since: 3, left: 11, due: false });
  expect(personWhen(st)).toBe('Spoke 3 days ago');
  expect(personState(people[1], cv, today).due).toBe(true);
  expect(peopleRows(people, cv, 'all', '', today).map((x) => x.p.id)).toEqual(['p2', 'p1', 'p4', 'p3']);
  expect(spokeToday({ id: 'x', spoke: [today, '2026-12-01'] }, today)).toEqual(['2026-12-01', today]);
});

test('Quick capture: lines, matching and the records it writes', () => {
  expect(cqParse('- Yusuf — reply about accounts\n2. Daniel\n\nAbi - weekend')).toEqual([
    { name: 'Yusuf', note: 'reply about accounts' }, { name: 'Daniel', note: '' }, { name: 'Abi', note: 'weekend' },
  ]);
  const mk = (id: string, name: string, note = ''): CqRow => ({ id, convId: 'c-' + id, name, note, source: null, category: null, followUp: null, matterId: null, target: 'new', userTarget: false });
  const st: CqState = { source: 'whatsapp', category: 'personal', rows: [mk('1', 'Yusuf', 'send numbers'), mk('2', 'Daniel', 'call back'), mk('3', 'daniel', 'and the van')] };
  st.rows.forEach((r) => cqAutoTarget(st, r, convs, matters));
  expect(st.rows.map((r) => r.target)).toEqual(['conv:a', 'new', 'row:2']);
  const out = cqPlan(st, convs, 'NOW');
  expect(out.added).toBe(1);
  expect(out.updated).toBe(1);
  const y = out.records.find((r) => r.id === 'a')!;
  expect(y.summary).toBe('send numbers');
  expect(y.log!.slice(-1)).toEqual([{ at: 'NOW', kind: 'received', text: 'WhatsApp: send numbers' }]);
  const d = out.records.find((r) => r.id === 'c-2')!;
  expect(d.summary).toBe('call back · and the van');
  expect(d.category).toBe('personal');
  expect(d.log!.map((l) => l.kind)).toEqual(['state', 'received', 'received']);
  // a retry writes exactly the same records
  expect(cqPlan(st, convs, 'LATER').records.map((r) => r.log!.length)).toEqual(out.records.map((r) => r.log!.length));
});
