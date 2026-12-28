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
