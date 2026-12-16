import { calDoneIds, calDoneNext, calEventDone } from '../doneEvents';

describe('done events', () => {
  it('reads only string ids from the plan', () => {
    expect(calDoneIds(null)).toEqual([]);
    expect(calDoneIds({ doneEvents: ['google:a', 3, '', null] })).toEqual(['google:a']);
  });
  it('knows a ticked event', () => {
    const plan = { doneEvents: ['google:a'] };
    expect(calEventDone({ id: 'google:a' }, plan)).toBe(true);
    expect(calEventDone({ id: 'google:b' }, plan)).toBe(false);
    expect(calEventDone({}, plan)).toBe(false);
    expect(calEventDone({ id: 'google:a' }, null)).toBe(false);
  });
  it('ticks and unticks one occurrence without duplicates', () => {
    expect(calDoneNext(null, 'google:a', true)).toEqual(['google:a']);
    expect(calDoneNext({ doneEvents: ['google:a'] }, 'google:a', true)).toEqual(['google:a']);
    expect(calDoneNext({ doneEvents: ['google:a', 'google:b'] }, 'google:a', false)).toEqual(['google:b']);
    expect(calDoneNext({ doneEvents: ['google:a'] }, '', true)).toEqual(['google:a']);
  });
});
