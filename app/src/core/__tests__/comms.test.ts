import { convDonePatch, convStateLine, convStatePatch, matterLogPatch, withLog, COMMS_LOG_MAX } from '../comms';

const NOW = '2026-12-14T10:00:00.000Z', T = '2026-12-14';

describe('conversation and matter logs', () => {
  test('the log keeps the latest 80', () => {
    const log = Array.from({ length: COMMS_LOG_MAX }, (_, i) => ({ at: 'x', kind: 'note', text: String(i) }));
    const next = withLog({ log }, 'done', 'Sent it', NOW);
    expect(next).toHaveLength(COMMS_LOG_MAX);
    expect(next[0].text).toBe('1');
    expect(next[COMMS_LOG_MAX - 1]).toEqual({ at: NOW, kind: 'done', text: 'Sent it' });
  });
  test('done marks activity; a matter keeps its other fields out of the patch', () => {
    expect(convDonePatch({ id: 'c' }, 'Call Yusuf', NOW)).toEqual({ log: [{ at: NOW, kind: 'done', text: 'Call Yusuf' }], lastActivityAt: NOW, updatedAt: NOW });
    expect(matterLogPatch({ id: 'm', title: 'Sale' }, 'state', 'Closed', NOW, { status: 'closed', closedAt: NOW }))
      .toEqual({ log: [{ at: NOW, kind: 'state', text: 'Closed' }], status: 'closed', closedAt: NOW, updatedAt: NOW });
  });
  test('waiting on them names the people, and logs the line', () => {
    const v = { id: 'c', participants: [{ name: 'Yusuf' }, { name: 'Abi' }] };
    const p = convStatePatch(v, 'waiting_on_person', null, '2026-12-17', NOW, T);
    expect(p.waitingOn).toBe('Yusuf + Abi');
    expect(p.nextFollowUpAt).toBe('2026-12-17');
    expect((p.log as { text: string }[])[0].text).toBe('Waiting on Yusuf + Abi');
  });
  test('the state lines', () => {
    expect(convStateLine({ id: 'c', attentionState: 'waiting_on_third_party', waitingOn: 'Solicitor' }, T)).toBe('Waiting on Solicitor');
    expect(convStateLine({ id: 'c', attentionState: 'no_action' }, T)).toBe('No action');
    expect(convStateLine({ id: 'c', attentionState: 'follow_up_later', nextFollowUpAt: '2026-12-15' }, T)).toBe('Follow up tomorrow');
    expect(convStateLine({ id: 'c' }, T)).toBe('Needs me');
  });
});
