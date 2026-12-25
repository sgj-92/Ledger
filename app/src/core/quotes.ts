// The day's quote (docs/NATIVE_EXPO.md §7): shown on the Lock Screen and the Today and Flow
// widgets while they wait for Ledger Native to open. Short, named, built in. The app writes a
// week of them ahead with the widgets' timeline, so a new one is there each morning even if the
// app hasn't been opened. Pure.

import { addDays } from './dates';
import type { DayQuote } from '../widgets/types';

export const QUOTES: { text: string; by: string }[] = [
  { text: 'We suffer more often in imagination than in reality.', by: 'Seneca' },
  { text: 'While we are postponing, life speeds by.', by: 'Seneca' },
  { text: 'It is not that we have a short time to live, but that we waste a lot of it.', by: 'Seneca' },
  { text: 'Begin at once to live, and count each separate day as a separate life.', by: 'Seneca' },
  { text: 'Waste no more time arguing what a good man should be. Be one.', by: 'Marcus Aurelius' },
  { text: 'What stands in the way becomes the way.', by: 'Marcus Aurelius' },
  { text: 'If it is not right, do not do it; if it is not true, do not say it.', by: 'Marcus Aurelius' },
  { text: 'First say to yourself what you would be; and then do what you have to do.', by: 'Epictetus' },
  { text: 'No man is free who is not master of himself.', by: 'Epictetus' },
  { text: 'Well begun is half done.', by: 'Aristotle' },
  { text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.', by: 'Will Durant' },
  { text: 'A journey of a thousand miles begins with a single step.', by: 'Lao Tzu' },
  { text: 'How we spend our days is, of course, how we spend our lives.', by: 'Annie Dillard' },
  { text: 'The best way out is always through.', by: 'Robert Frost' },
  { text: 'Do what you can, with what you have, where you are.', by: 'Theodore Roosevelt' },
  { text: 'Start where you are. Use what you have. Do what you can.', by: 'Arthur Ashe' },
  { text: 'Amateurs sit and wait for inspiration. The rest of us just get up and go to work.', by: 'Stephen King' },
  { text: 'You do not rise to the level of your goals. You fall to the level of your systems.', by: 'James Clear' },
  { text: 'Every action you take is a vote for the type of person you wish to become.', by: 'James Clear' },
  { text: 'Be regular and orderly in your life, so that you may be violent and original in your work.', by: 'Gustave Flaubert' },
  { text: 'Lost time is never found again.', by: 'Benjamin Franklin' },
  { text: 'Well done is better than well said.', by: 'Benjamin Franklin' },
  { text: 'Courage is grace under pressure.', by: 'Ernest Hemingway' },
  { text: 'Fall seven times, stand up eight.', by: 'Japanese proverb' },
  { text: 'Knowing is not enough; we must apply. Willing is not enough; we must do.', by: 'Goethe' },
  { text: 'Things which matter most must never be at the mercy of things which matter least.', by: 'Goethe' },
  { text: 'What you do every day matters more than what you do once in a while.', by: 'Gretchen Rubin' },
  { text: 'The best time to plant a tree was twenty years ago. The second best time is now.', by: 'Chinese proverb' },
  { text: 'Be not afraid of going slowly; be afraid only of standing still.', by: 'Chinese proverb' },
  { text: 'Focus is a matter of deciding what things you’re not going to do.', by: 'John Carmack' },
  { text: 'Deciding what not to do is as important as deciding what to do.', by: 'Steve Jobs' },
  { text: 'I am not a product of my circumstances. I am a product of my decisions.', by: 'Stephen Covey' },
  { text: 'The main thing is to keep the main thing the main thing.', by: 'Stephen Covey' },
  { text: 'It is not the mountain we conquer, but ourselves.', by: 'Edmund Hillary' },
  { text: 'Hard choices, easy life. Easy choices, hard life.', by: 'Jerzy Gregorek' },
  { text: 'Discipline equals freedom.', by: 'Jocko Willink' },
  { text: 'Motivation is what gets you started. Habit is what keeps you going.', by: 'Jim Ryun' },
  { text: 'Nothing is particularly hard if you divide it into small jobs.', by: 'Henry Ford' },
  { text: 'Make each day your masterpiece.', by: 'John Wooden' },
  { text: 'Don’t let what you cannot do interfere with what you can do.', by: 'John Wooden' },
  { text: 'Be quick, but don’t hurry.', by: 'John Wooden' },
  { text: 'Plans are nothing; planning is everything.', by: 'Dwight D. Eisenhower' },
  { text: 'Either you run the day or the day runs you.', by: 'Jim Rohn' },
  { text: 'Discipline is the bridge between goals and accomplishment.', by: 'Jim Rohn' },
  { text: 'You miss 100% of the shots you don’t take.', by: 'Wayne Gretzky' },
  { text: 'He who has a why to live can bear almost any how.', by: 'Friedrich Nietzsche' },
  { text: 'Until we can manage time, we can manage nothing else.', by: 'Peter Drucker' },
  { text: 'There is nothing so useless as doing efficiently that which should not be done at all.', by: 'Peter Drucker' },
  { text: 'The two most powerful warriors are patience and time.', by: 'Leo Tolstoy' },
  { text: 'Genius is one percent inspiration and ninety-nine percent perspiration.', by: 'Thomas Edison' },
  { text: 'Life is like riding a bicycle. To keep your balance, you must keep moving.', by: 'Albert Einstein' },
  { text: 'Action may not always bring happiness; but there is no happiness without action.', by: 'Benjamin Disraeli' },
  { text: 'The best preparation for tomorrow is doing your best today.', by: 'H. Jackson Brown Jr.' },
  { text: 'Don’t watch the clock; do what it does. Keep going.', by: 'Sam Levenson' },
  { text: 'Habits are first cobwebs, then cables.', by: 'Spanish proverb' },
  { text: 'Nothing great was ever achieved without enthusiasm.', by: 'Ralph Waldo Emerson' },
  { text: 'Write it on your heart that every day is the best day in the year.', by: 'Ralph Waldo Emerson' },
  { text: 'You must do the thing you think you cannot do.', by: 'Eleanor Roosevelt' },
  { text: 'A ship in harbour is safe, but that is not what ships are built for.', by: 'John A. Shedd' },
  { text: 'Act as if what you do makes a difference. It does.', by: 'William James' },
  { text: 'To be prepared is half the victory.', by: 'Miguel de Cervantes' },
  { text: 'Little by little, a little becomes a lot.', by: 'Tanzanian proverb' },
  { text: 'Do the hard jobs first. The easy jobs will take care of themselves.', by: 'Dale Carnegie' },
  { text: 'Almost everything will work again if you unplug it for a few minutes, including you.', by: 'Anne Lamott' },
];

// The quote for a day (YYYY-MM-DD): the same all day, a different one tomorrow (picked as
// Ledger's header line is, editorialLine in index.html).
export function quoteFor(dateStr: string): DayQuote {
  let n = 0;
  for (let i = 0; i < dateStr.length; i++) n = (n * 31 + dateStr.charCodeAt(i)) >>> 0;
  const q = QUOTES[n % QUOTES.length];
  return { date: dateStr, text: q.text, by: q.by };
}

/** a quote for each of the `days` days from `from` (today first) */
export function quoteWeek(from: string, days = 7): DayQuote[] {
  if (!from) return [];
  const out: DayQuote[] = [];
  for (let i = 0; i < days; i++) out.push(quoteFor(addDays(from, i)));
  return out;
}

/** the midnights that start each of the days after `from`, the first `skip` left out */
export function laterMidnights(from: string, days = 7, skip = 0): Date[] {
  if (!from) return [];
  const out: Date[] = [];
  for (let i = 1 + skip; i < days; i++) out.push(new Date(addDays(from, i) + 'T00:00:00'));
  return out;
}
