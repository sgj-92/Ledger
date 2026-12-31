# Home's dashboard

*2026-12-28.* Shaun showed a kitchen display: a week calendar, each person's tasks for the
day and the lists as soft, colourful boxes. He wanted Home to work like that.

His answers:
- a pastel colour per box;
- four boxes: the week's calendar, each person's today, Lists and Meals;
- web first, then a kitchen display mode, then Ledger Native;
- the calendar shows Home's things, a shared Home calendar, and the calendars he chooses to
  share.

## The boxes

The dashboard opens Home's overview for everyone at Home. It replaces the old pinned cards,
and everything below it is unchanged.

- **Calendar** (lavender): seven days from today, plus a line for next week. Each day holds:
  - Home's events, all-day ones first, and a longer one on each of its days;
  - events from calendars Shaun shares, read only and marked with their calendar;
  - open requests with a date;
  - recurring jobs that haven't been made into a request yet;
  - who's cooking dinner.

  **+** adds an event to Home's calendar. Anyone at Home can add one, and whoever added it,
  or an admin, can change or remove it.
- **Today** (mint): a card per person with daily tasks. Each card shows the tasks, which can
  be ticked in place, a "✓ 1/4" count, and that person's requests due today.
- **Lists** (sage): each pinned list with its count, an Add item field and its first five open
  items, which can be ticked in place with Undo.
- **Meals** (peach): today's meals and who's cooking, then this week's dinners.

## Layout

The boxes respond to their own width:
- **Wide:** the calendar and meals on the left; Today and Lists on the right.
- **Middle:** the calendar on top, then Today and Lists side by side, then Meals.
- **Phone:** the boxes stack, and the calendar becomes an agenda.

## Colour

This is a deliberate exception to the UX playbook's "restrained colour" (§16), for Home
only (Shaun, 2026-12-28). Each box has a tint for light and for dark, and text keeps the
theme's own colours. Each person's avatar colour comes from their id, so it stays the same
whoever joins.

## Data

- **`ledger_home_events`:** Home's calendar.
  - Rules: `homeEventShape`, with tests in `tests/firestore-rules`.
  - Events people add carry `source: 'home'`.
  - Events from a shared calendar carry `source: 'calendar'` and are written only by the server
    (`docs/CALENDAR.md`, "Shared with Home").
- **Everything else** is what Home already holds: requests, recurring jobs, daily tasks,
  lists and meals.

Tests: `tests/e2e/home.test.js` (H25 and H27), plus a dashboard run at 390, 1024 and 1440
pixels, in dark and light.

## Life goals and Magda's hours (2026-12-31)

Two more boxes join the dashboard, and the kitchen screen shows them too.

- **Life goals** (rose): a goal for each person at Home, and for each child (Settings → Home →
  Children, kept by an admin). A goal has:
  - a title;
  - why it matters;
  - an optional "by" date (a month or a day);
  - up to 40 steps.

  A step can be given a week, month, quarter or year. The box shows the open step of the
  smallest period that holds today ("This week: Swim 2 lengths with a float"), otherwise the
  next plain step, and a progress bar. Each person keeps their own goals; an admin keeps a
  child's. Everyone at Home sees them all. Data: `ledger_home_goals`, `ledger_home_children`.
- **Magda's hours** (sky): today's times in large type, this week and next as a strip, and
  the changes ahead. An admin sets:
  - the usual week (start and end, or off, for each day);
  - changes for a day or a period (off with a note, or different times).

  They can also tell Claude a change ("Magda is off next Friday"), which is shown to them
  before it's saved, with Undo (`docs/CLAUDE_ASSISTANT.md`). Data: `ledger_home_hours/<home>_<uid>`.

## The kitchen screen (2026-12-31)

A tablet on the wall, signed in as its own login. Shaun gives that login the role `kitchen`
(Firebase Console → `ledger_users`), then adds it in Settings → Home → Kitchen screen
(`ledger_home_screens/<uid>`). The screen isn't a member of Home, and never sees anyone's
private requests or anything of Shaun's Ledger. `docs/SECURITY.md` covers the rules.

- **What it shows:**
  - a big clock, the date and the Home's name;
  - the six boxes, laid out for the wall: three columns when wide, one on a phone.
- **How it behaves:**
  - it keeps the screen awake;
  - it dims overnight (22:00–06:30 by default, set per screen); a tap wakes it for two
    minutes;
  - it reloads at midnight.
- **Anyone can:** tick daily tasks and list items, and add to lists.
- **"Who's this?"** Shaun, 2026-12-31: "It should just need someone to say who's currently
  using the device first." Before anything else it asks who's there, with big avatars. The
  choice lasts three minutes from the last touch, shown as "Abi · Change". Then they can:
  - **ask someone:** from and to, what's needed, when, and whether everyone sees it;
  - **comment** on what everyone sees;
  - **change the calendar:** add, change or remove Home's own events;
  - **plan the meals.**
- **Who did it:** each change is recorded as made by the screen, with the person beside it. It
  reads "From Abi · on the kitchen screen", "Maria (kitchen screen)" and "Added by Abi, on the
  kitchen screen". Notifications say the same.
- **Admins** see a "Kitchen view" preview on the dashboard.

Tests: `tests/firestore-rules` (the kitchen, children, goals and hours), `tests/functions/home.test.js`
(kitchen notifications), `tests/functions/assistant.test.js` (hours), and a kitchen run with
the Auth and Firestore emulators at 390, 1180 and 1440 pixels, dark and light.
