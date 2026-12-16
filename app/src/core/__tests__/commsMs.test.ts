import { addMsEntries, msAdds, msChannelFor, msPullSay, msStateLine } from '../commsMs';
import { Plans } from '../sweep';

const chans = ['WhatsApp Personal', 'Email - S&J', 'Teams - S&J', 'Text'];
const T = '2026-12-16';

describe('Outlook & Teams for the sweep', () => {
  it('puts each kind under the chosen channel, else the closest name, else a plain one', () => {
    expect(msChannelFor('mail', chans, { sweepSources: { mail: 'Text' } })).toBe('Text');
    expect(msChannelFor('mail', chans, { sweepSources: { mail: 'Gone' } })).toBe('Email - S&J');
    expect(msChannelFor('teams', chans, null)).toBe('Teams - S&J');
    expect(msChannelFor('teams', ['WhatsApp'], null)).toBe('Teams');
    expect(msChannelFor('mail', ['WhatsApp', 'Outlook'], null)).toBe('Outlook');
  });
  it('adds only new names: not the same message twice, nor someone already waiting there', () => {
    const plans: Plans = {
      '2026-12-10': { date: '2026-12-10', sweep: { items: [{ id: 'a', name: 'Old', channel: 'Email - S&J', done: true, doneAt: '2026-12-10T10:00:00Z', src: 'ms-mail:c0:1' }] } } as never,
      [T]: { date: T, sweep: { items: [{ id: 'b', name: 'Priya Shah', channel: 'Email - S&J', done: false, doneAt: null }] } } as never,
    };
    const add = msAdds([
      { source: 'mail', key: 'ms-mail:c0:1', name: 'Old' },
      { source: 'mail', key: 'ms-mail:c1:2', name: 'priya shah' },
      { source: 'teams', key: 'ms-chat:t1:3', name: 'Kori Lane' },
      { source: 'teams', key: 'ms-chat:t2:4', name: 'Kori Lane' },
      { source: 'mail', key: 'ms-mail:c3:5', name: '' },
    ], plans, T, chans, null);
    expect(add).toEqual([{ name: 'Kori Lane', channel: 'Teams - S&J', src: 'ms-chat:t1:3' }]);
  });
  it('says what happened, and which side did not answer', () => {
    expect(msPullSay(0, [])).toBe('Nothing new from Outlook & Teams');
    expect(msPullSay(1, ['teams'])).toBe('1 added from Outlook & Teams (Teams didn’t answer)');
    expect(msPullSay(3, ['mail', 'teams'])).toBe('3 added from Outlook & Teams (Outlook and Teams didn’t answer)');
  });
  it('shows the connection as the web does', () => {
    expect(msStateLine({ connected: true, account: 'a@b.c' })).toBe('Connected · a@b.c');
    expect(msStateLine({ connected: true })).toBe('Connected · Microsoft 365');
    expect(msStateLine({ connected: false, expired: true })).toBe('Needs connecting again');
    expect(msStateLine(null)).toBe('Not connected');
  });
  it('keeps where a pulled name came from', () => {
    const sw = { items: [] as never[] };
    addMsEntries([{ name: 'Kori', channel: 'Teams', src: 'ms-chat:x:1' }], '2026-12-16T09:00:00Z', () => 'id1')(sw);
    expect(sw.items).toEqual([{ id: 'id1', name: 'Kori', channel: 'Teams', done: false, doneAt: null, at: '2026-12-16T09:00:00Z', src: 'ms-chat:x:1' }]);
  });
});
