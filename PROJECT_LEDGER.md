# Ledger Project Ledger

Shared coordination file for Shaun, ChatGPT, Claude Chat and Claude Code.
Last updated: 2026-11-11 (Me → Goals rebuilt: This week, a page per goal, the quarter review)

---

## Current State

Ledger is a **single-file PWA**: the entire app (HTML, CSS, JS) lives in
`index.html` (about 25,400 lines as of 2026-10-23 — the earlier "~10,500" was out of
date; no build step, no framework, ES5-style vanilla JS).
Supporting files: `sw.js`, `manifest.json`, `fonts/` (self-hosted Playfair
Display + Inter woff2 subsets), `hero-mountain.webp`, icons,
and `functions/` (the push engine and Home's server jobs — see `CLAUDE.md`).
**Native apps:** Phase 1 (iOS and Android shells) was **merged into `main` on
2026-10-25**.
- `native/` holds the Capacitor 8 projects. The apps load `https://ledger.sgj.luxe`.
- The page's native hooks in `index.html` are inert on the web.
- **Verified by Shaun:** the iPhone 16e simulator, the Pixel 10 Pro emulator, and his
  own iPhone (free Personal Team signing, which expires every 7 days).
- See `docs/NATIVE_MIGRATION.md` §12a and `native/README.md`.

**Six tabs (S&J since 2026-11-18):** Plan · Today · **Me** · **Comms** · **S&J** · **Home**. Me holds
Calendar, Progress and Goals (formerly Focus, renamed 2026-10-31) behind one switch (remembered per device; a dated link
always opens Calendar on that date). Comms is the Communications Centre as its own tab.
Home is the shared household screen (summary, today, upcoming, recent updates,
People), also Abi's third portal tab and the whole of the nanny's app.

### Responsive layout (one app, one URL)
The same page adapts by viewport width; there is no desktop build, route or flag.
- **< 768px (phone):** unchanged mobile-first layout, bottom tab bar, bottom sheets.
- **768–1199px:** the tab bar becomes a left icon rail (Settings and Quick add at
  its foot); a shallow horizontal header replaces the phone hero. Content is one
  column; sheets stay bottom sheets below 1024px.
- **≥ 1024px:** Today becomes a workspace — Morning Prime / Catch-up across the
  top, Backlog + Actions in the main (primary) column; beside it, the active
  context (Communications, then Health & fitness) and under that the utilities
  (Day Notes — an inline, autosaved notebook — Quick log, Recorded, Wind-down,
  share links).
  Sheets open as a right-hand **inspector**. Plan is week list + selected-day pane;
  Calendar is month + a fixed-width day pane (selected-day content never moves
  the month); Progress puts Towards your focus beside the week
  chart with the stat cards in a grid; Focus is two columns.
- **≥ 1200px:** full labelled sidebar (Ledger mark, five views, Quick add, Settings).
- **≥ 1600px:** Today has three columns, about 40 / 32 / 28: **primary execution**
  (Backlog, Actions) · **active context** (Communications, Health & fitness) ·
  **utility and closure** (Day Notes, Quick log, Recorded activity, Wind-down,
  share links). The three column heads sit level. (Since 2026-10-09; the phone
  order is unchanged — the wrappers are transparent there.)
- The workspace is capped at 1680px and centred; the inspector aligns to it.
- Every wide breakpoint also needs 520px of height, so a phone turned sideways
  keeps the phone layout.

### Today (the main surface)
- **Overview / Flow** — a two-way switch (with the quiet "Reset sprint" entry on
  the same row) under Morning Prime and Catch-up (which
  stay visible in both). **Overview** is the editable whole day described below.
  **Flow** is the day's timeline (inspired by Structured): actions and planned
  training on a hairline rail, each as a coloured icon capsule, a tick on the right.
  Untimed items are a sequence; an item with a time shows it on the left and its
  capsule grows with its duration. Quiet "free" gaps between timed items and a gold
  "now" marker sit on the rail. Tap the capsule or text to open; hold an untimed
  capsule and drag to reorder (mouse: drag straight away; ⋯ Move up/down on hover);
  completed items stay in place, filled and muted. Desktop adds a context column (intention, key tasks, next up,
  constraints, notes). The mode is a per-device preference (`ledger_today_mode`).
  Once Morning Prime is done, the switch lights its Flow side in gold (no separate
  "Start the day in Flow" button since 2026-10-07); when the
  evening routine is due, Flow shows "Evening Wind-down ready".
- **Morning Prime** — two sections, tracked separately. **Plan** is what can be
  done from the phone before getting up (meals → choose key tasks → review today's
  plan → intention); **Move** is the physical start (weigh-in, body photo,
  supplements, water, stretch). Header reads `Plan ✓ · Move 3/5`, and collapses
  to "Completed HH:MM" (never truncated; "Reopen" gives way first on narrow
  screens) once both are complete. Stored as `plan.morningPrime`;
  manual ticks in `plan.morningPrime.checks[section]`. Key tasks are up to three:
  Done in the Key Tasks sheet sets `morningPrime.keysReviewedAt` and completes the
  step at 0–3 ("None today", "2 selected"). The sheet lists Selected, Today and a
  Backlog preview (oldest four, "View all backlog"); choosing a Backlog item moves
  that record to today; "+ New action" is the only way to create. Any step can be **skipped for the day**
  ("Skip a step for today" in the expanded card, then Skip per open step; Undo on the
  row): `morningPrime.skipped[itemId] = { at, reason }`. Skipped is resolved but not
  evidence — a dash and "Skipped today", never the gold check — and real evidence
  or a tick outranks it.
- **Evening Wind-down** — Morning Prime's quieter sibling card (moon mark, title,
  progress, chevron) at the foot of Today, after Recorded activity. It closes today while
  it is still today: finish food log, review food/day status, review suspected
  gluten exposure, accountability check-in, review tomorrow. Most items derive
  their state from real records. Closing writes `windDown.completedAt` and
  `closedAt` onto `ledger_day_status/<date>`.
- **Actions** — collapsible section with two independent views:
  - **Order view**: one numbered execution sequence for the day, drag to reorder.
  - **Groups view**: collapsible category sections, each with its own internal order.
  - Orders stored separately as `plan.actionOrder` and `plan.groupOrder[category]`.
  - Reordering is pointer-event based (HTML5 drag-and-drop does not work on touch).
  - **Completed** (since 2026-10-18): in both views only outstanding Actions are in the
    list; completed ones sit beneath in one quiet group, "Completed · N", collapsed by
    default (open/closed per device: `ledger_actions_done_open`). A category whose
    Actions are all done appears only there. Dragging the outstanding ones fills the
    slots they held, so completed Actions keep their places in `actionOrder` /
    `groupOrder` and reopening one puts it back where it was. **Flow** has a quiet
    "Hide completed" / "Show completed · N" under its heading (`ledger_flow_hide_done`):
    completed Actions leave the visible timeline only; "x of y done" and the stored
    flow are unchanged, and they return in their own places. Display only — no status,
    evidence or reporting changes.
- **Action status + Updates** (since 2026-10-09) — what is actually happening with
  an Action: **Not started · In progress · Waiting · Blocked · Done** (editor
  Status, chips; past days also offer "For the record: Disrupted · Not done").
  Stored on the Action: Done = `status: completed`; In progress = `status:
  partial` + `execState: in_progress`; Waiting/Blocked = `execState` plus optional
  `statusContext` ("payroll" → "Waiting on payroll"); older records read from
  `status`. Rows, Flow and the Backlog lead their quiet meta line with it
  ("Waiting on payroll · Work"). The editor has **Private updates** ("Only you can
  see these."; on an Abi-linked Action also "Share an update with Abi →", which
  opens that request's own Updates — never a second shared form)
  (`ledger_action_updates`, owner-only): Shaun's own notes plus quiet facts written
  by the saving device from the before/after diff — state changed, moved, done,
  reopened (never category, key task, order or cosmetic edits). Tick/untick still
  completes/reopens; reopening returns to Not started. Waiting survives moves and
  the Backlog. Catch-up shows waiting/blocked Actions with their reason, counts
  them as waiting (not "still open") and offers Keep waiting · today / Another day /
  open to resolve. No Communications sync; nothing reaches a partner.
- **Key tasks** — up to three, chosen in Morning Prime; normal actions flagged `isKeyTask`,
  marked in both views with a gold star, gold left edge and a `Key` pill.
- **Add action** — a `+` in the Actions section header opens one inline field
  under the list ("What needs doing?"). Return creates a plain action for the day
  (remembered category, default Work) and keeps the field focused for the next;
  empty Return does nothing; Escape or × closes. Details are edited afterwards by
  tapping the row. The Quick add / Detailed add choice is gone from Today (the
  global Quick add sheet remains on other tabs).
- **Backlog** — Actions intentionally assigned to an earlier date and not
  completed (not started, partial, disrupted, not done). On Today it sits above
  Actions as a collapsed row ("Backlog  5"), closed whenever Ledger opens; opened,
  it shows up to three compact rows (category · original date · state, quiet
  Add-to-today and Choose-a-day icons) and "Open Backlog" for the full sheet
  (sort by Group/Date, filter, Add to today, Pick a day). Briefly labelled Inbox
  on 2026-10-02; restored on 2026-10-03. **Inbox** is reserved for a future
  unprocessed-capture concept and is not built.
- **Health & fitness** — on Today a short summary (one line per planned session,
  one for the Nutrition Plan, one for meals, a quiet roadblock line) with "Edit the
  day's plan ›" and a share control for Daily Handoff; the Plan pane keeps the
  fuller list. Called **Today's Plan** until 2026-09-22. **Collapsed by default**
  (since 2026-10-09): title, a quiet summary from the day's records ("HIIT, food,
  steps to log"; "HIIT ✓ · 8,240 steps"; "All logged"; "HIIT planned" for a later
  day), chevron, and the share icon still reachable. The whole header row toggles;
  open/closed is remembered per day on the device (`ledger_hf_open`, like
  `ledger_cz_open`).
- **Two tiers of section header** (since 2026-10-09) — one header shape (title
  left, quiet summary, chevron in one right-hand column, same chevron family), in
  two weights. **Primary** — Actions, Communications, Health & fitness: 17px 600
  `--text` titles, summaries in `--text-2`, room above. **Secondary / utility** —
  Backlog, Day notes, Quick log, Recorded activity: 14px 500 `--text-2` titles,
  `--text-3` values, a smaller chevron, 40px rows set close together (Day notes
  starts the utility shelf). Wind-down stays its own card below. Actions summarise
  only Actions ("2 outstanding", "All done"); the old "0 of 1 complete… HIIT not
  yet logged" line under Actions is gone — training state belongs to Health &
  fitness.
- **Day Notes** — freeform text for one date, one compact row on Today between
  Health & fitness and Quick Log; opens a sheet with autosave. Context and
  thinking, never parsed into Actions. Stored as `plan.dayNotes`.
- **Quick Log** — collapsible grid: Nutrition, Weight, Daily photo, Padel,
  Cardio, HIIT, Strength, Mobility, Symptoms.
- **Recorded Activity** — collapsible, with a summary in its header.
- **Reset Sprint** (since 2026-10-08) — a short clearing session for small
  things ("put washing on", "shower"). Started from a quiet "Reset sprint" beside
  the Overview / Flow switch (hidden while one runs): one line per thing, 10/20/30
  min or no timer (default 20), optionally making the first item the Current Focus.
  While it runs it leads Overview (`#sprintSection`, top of the working column):
  time left, **Next**, the list (tap to clear or unclear), + Add, Wrap up. Time up
  reads "20 minutes done · 2 things left" with Keep going / Wrap up. Wrapping up
  with things left: each is **Keep** (back in the next sprint's field, via
  `ledger_meta/sprintKept`), **Make Action** (one ordinary Action today) or
  **Drop**. Never Backlog. Afterwards one quiet line under the Actions:
  "✓ Reset sprint · 5 cleared · 23 min" (opens read-only). In Flow a sprint is
  **one block** at the time it ran ("12:20–12:40 · Reset sprint · 3 of 5
  cleared"), never its items. Stored in `ledger_sprints` (owner-only), local
  fallback `ledger_sprints_fallback`.
- **Current Focus** (since 2026-10-08) — "the one thing I am doing now":
  `ledger_meta/currentFocus` (`ownerUid, type: action | sprint_item, sourceId,
  childId, title, date, setAt, updatedAt, sourceDeviceId, status: active |
  cleared`). One pointer, never a task; every Owner device listens to it. Shown as
  a **NOW** line at the end of the top block (title, "Work · Key task" or "Reset
  sprint · 12 min left", Change, a Done circle); in Overview a sprint item shows
  as the sprint's own "Now" instead. Flow marks its row ("Now", a gold ring).
  Set from an Action's detail ("Set as current focus"), the sprint ("Make it my
  focus"), or Change (the sprint's open items, then today's open Actions, key
  tasks first; Clear focus). Done on an Action = the normal completion; on a
  sprint item = tick it, and focus moves to the next item in the same write. A
  focus whose Action is completed, deleted or moved (or whose item is done) is
  moved on or cleared, in a transaction so only one device does it.
  - **Focus timer** (2026-10-28): optional `timerMin` and `endsAt` on the focus; the
    NOW line counts down.
  - **Full screen** (2026-10-29): the focus, a ring and the time left, with Done, +5 min
    and Stop. It keeps the screen on while open.
  - **On the iPhone** (2026-10-29): a Live Activity counts down on the Lock Screen and in
    the Dynamic Island (`docs/NATIVE_MIGRATION.md`).
- **Challenge strip** — when a Challenge is running, one quiet line above Morning
  Prime, **collapsed by default**: icon, "Belly Must Go. · Day 3 of 92 · 3 of 4 done"
  (name strongest, the rest muted; the name truncates before the numbers), chevron.
  The whole row expands in place (˅/˄). Expanded: the challenge's hairline of
  progress with › to open the challenge, the day's tasks as one-tap pills, then a
  quiet "Week N progress" list ("Press Ups 50 / 350", tappable to log). Open/closed
  is remembered per day on the device (`ledger_cz_open`). With nothing to expand
  (before the start), the line opens the challenge. The challenge sheet: daily tasks
  for today or an earlier day, the last seven days, weekly targets, add/edit/remove,
  Edit challenge.
- **Health & fitness summary** — keyed lines, a quiet label column then the value:
  Training, Nutrition Plan, Food Plan (planned meals: "6 meals (3 eaten)"), Food
  Diary, Steps. Planned meals are called the **Food Plan** everywhere (Day Plan
  field, plan card, meals sheet title).
- **Food diary** — a line in Today's Health & fitness summary (today and earlier
  days): "3 items · <latest entry>", or "Log food ›". It opens the day's
  Nutrition record (the editor, or the summary once the day is closed); the meals
  sheet links to it too ("View food diary ›").
- **Steps** — a line in Today's Health & fitness summary: "Steps 8,420 · 7-day avg
  9,105", or "Log steps ›". Step fields (the Steps sheet, challenge step targets and daily
  goals) group thousands while typing ("12,242"), keep the numeric keypad and the
  caret, and still store a plain number (`wireGroupedNumber` / `groupedNumber`). Logged from Quick Log (Nutrition, Weight, Steps, Daily
  photo, Padel, Cardio, HIIT, Strength, Mobility, Symptoms).
- **Catch-up** — the recovery layer for whatever the evening did not close.
  Reads the day's real records *and* its Wind-down state: anything already
  resolved is reported as a ✓ line instead of asked again, and a day closed in
  the evening is not listed as pending at all. On Today it is one quiet row above
  Morning Prime, worded as unfinished work: "Yesterday needs finishing", "Tue 6 Oct
  needs finishing" or "2 days need reviewing" (afterwards "Yesterday closed at
  HH:MM"). Since 2026-10-09 it is a **resumable review**: the day's open Actions
  are listed in it, and an editor opened from it (Action, training, nutrition,
  symptoms) returns to the same day and step on save *or* cancel, re-read from
  the records — visiting is not resolving. The review's answers are kept as a
  draft meanwhile. The return context lives only in memory for the session (no
  routing). Days go oldest first; closing one says "Wed 7 Oct is closed · next,
  Thu 8 Oct" and opens the next; closing the last says "Yesterday is closed" and
  goes back to Today. Editors opened from Today behave as before.
- **Share with Claude** (since 2026-10-10) — Today's footer has one collapsed
  control, "Share with Claude ˅"; tapped, three quiet rows: **Copy & Open Claude**,
  **Copy only**, **Open Claude** (plus "Preview export" and the conversation link).
  The destination is Shaun's saved conversation (Settings → Claude conversation;
  `presets.claudeUrl`, Owner-only, every device; only `https://claude.ai/chat/…`,
  never a share link). Copy & Open copies synchronously inside the tap and lets
  the row's own link open the conversation; if that copy is refused, no tab opens
  and the clipboard API is tried, ending in "Copied — Open Claude" or the export to
  select by hand. Nothing is ever sent to Claude for him. The export is unchanged.
- **Life Context** (since 2026-10-15) — Owner-private records of what affected a
  day: Illness / unwell, Injury / recovery, Poor sleep / fatigue, Family,
  Unexpected work, Travel / disruption, Other (own label); affected areas (General
  day, Training, Steps, Challenges, Actions, Nutrition, Routines); an optional note;
  a start date and an optional end date. One record covers a multi-day
  circumstance: "Just this day", "Several days" (from–to) or "Ongoing" (open end,
  active until marked resolved; Resolve ends it today, end dates can be amended).
  Stored in `ledger_life_context` (owner-only rules). **One editor, three ways in:**
  Quick log → Life context; the review step "Anything that affected your day?" in
  Evening Wind-down and Review day (after the evidence, before the day's outcome);
  and a "Life context" step in Catch-up that returns to the same day and step.
  When goals were missed the step states the facts first ("Training and one Action
  weren’t completed.") and then asks; Add context / Nothing to add (remembered on
  the day record as `lifeContextNone`); records already covering the day are listed
  with Edit. It never gates closing a day. Progress → Last 7 days adds a Context row
  (dotted cells) and draws a planned-but-unrecorded training day that has context
  with a dashed outline; the Daily Handoff adds "Life context (recorded, not a
  diagnosis or a cause): …" lines. Nothing about streaks, XP, percentages or
  completion changes. **Calendar** (since 2026-10-16): a hollow champagne ring in
  each covered date's dot row — one however many records cover it, on every
  filter; ongoing records only up to today — and a "Life context" section in the
  day detail (after Recorded, before Outcome: circumstance, dates · areas, note)
  whose rows open the same editor. Saving, resolving or deleting redraws the
  Calendar at once; no Calendar copy of the data.
- **Action age** (since 2026-10-10) — unfinished Actions show "9 days old" at the
  end of their quiet meta line on Today and in the Backlog (on the compact shelf it
  stands in for "Added …"), counted in local calendar days from the original
  `createdAt`; none for Actions created today, done Actions or records without a
  trustworthy `createdAt`. The editor shows "Created 1 October 2026".
- **Daily Handoff** — "Share day" → structured text export for Claude, with an
  optional instruction footer; clipboard + Web Share API. Carries Day Notes when
  non-empty, headed `DAY NOTES UPDATED` when they have changed since the last
  copy or share. Opens with a
  **Previous Day Cleanup** section (completed / partially completed / moved
  forward, each with categories) so Claude can reconcile Todoist and FlowSavvy
  before touching today. Read-only — the export reports state, never changes it.

### Routines and Settings
Morning Prime (Plan, Move) and Evening Wind-down are **editable routines**:
reorder, enable/disable, rename, add and delete custom items. The definition is
a preference, stored in `presets.routines` (`ledger_meta/presets`), so it follows
Shaun across devices. Daily completion belongs to the date. Settings is a sheet
reached from **Focus → Settings**, holding Appearance (Dark/Light/System),
Calendar & weeks (**Week starts** Monday/Sunday, `presets.weekStartsOn`, default
Monday), Overall training (training-day target and the activities that count) and
By activity (optional weekly and monthly session targets per type, steppers in
expandable rows) — all in `presets.trainingTarget`, the
two Morning Prime routines, the Wind-down routine and its prominence hour.

### Communications (Phase 1)
- **Who has the ball, across everything in motion.** Matters (`ledger_matters`:
  the wider ongoing thing — a sale, a nursery place) hold Conversations
  (`ledger_conversations`: the thread with a person or organisation). Each
  conversation has an attention state — Needs me · Waiting on them · Waiting on
  third party · Follow up · No action · Closed — plus who it waits on, a follow-up
  date, a current position, notes and a small movement log.
- **Actions stay actions.** A normal `ledger_commitments` record may carry
  `matterId` / `conversationId`. Rows show the matter quietly ("Communicate ·
  Pinewood"); Flow and the Day Plan show it in their meta line.
- **Completing a conversation-linked action** asks "What happens next?" — Waiting
  on them / Waiting on third party (who?) / No action / Matter complete / Leave as
  it is, with an optional follow-up date. Nothing closes a matter on its own.
- **Today** shows Communications as a collapsible section (since 2026-10-09;
  collapsed by default, open state per day per device, `ledger_comms_open`). The
  header is counts only ("1 needs you · 1 due" — never names or notes) and
  expands in place; opened, a short tally (Needs you · Waiting · Follow-up due)
  and **Open Communications ›**, the one way into the Centre (on its most urgent
  filter), its arrow in the utility slot where Actions has +.
- **The Centre:** search, Needs me / Waiting / Follow-up / All filters (All is
  grouped by matter, with Closed folded away), compact rows. Phone: tap → detail
  sheet. Desktop (≥1024): list left, record right, edited in place.
- **Handoff** gains COMMUNICATIONS ATTENTION (Needs me / Waiting / Follow-up due)
  for today, and an instruction that waiting items are never tasks.
- **Categories (since 2026-10-22):** each conversation is Personal or Business
  (`category`; older records stay unset until chosen). An All | Personal | Business
  switch above the filters narrows the list, its counts and search (per device,
  `ledger_comms_category`). Today's summary counts every category.
- **Closing a conversation (since 2026-11-02):** Closed is one of the state chips in its
  detail, beside Needs me, Waiting and the rest.
- **Keep in touch (since 2026-11-02):** a People filter in Comms lists who Shaun checks in
  with (`ledger_people`, owner-only): each with a rhythm (every week, 2 weeks, month, 2 or 3 months), when
  he last spoke to them and whether they're due, plus **Spoke today**. Last spoke is the
  later of a tap and a call, message or meeting on a linked conversation. A person links to
  any number of conversations (`personId`). Today's Communications says "N to check in
  with". Claude: `list_people`, `log_spoke` (saved at once), and `whats_missing` names who
  is due.

### Other tabs
- **Plan** — Ledger's whole-life forward-planning surface (Plan = intent, Today =
  execution). Every day shows a readiness state — **Unplanned**, **Draft** (some
  planning exists) or **Planned ✓** (explicitly reviewed) — in the week list, the
  Day Plan header and the desktop pane; the primary action is "Finish planning". The week list gives each day a whole-day signal (`3 actions · 2 key`,
  its categories, training, meals, fasting, plus quiet marks for priorities
  supported and a known constraint). A day opens as the **Day Plan**: Direction
  (the Morning Prime intention + priorities the day supports), Actions (key
  outcomes, then by category; add, star, edit, pull from Backlog), Health &
  fitness (the previous plan form), Constraints (`plan.roadblocks` + roadblock
  actions) and Day Notes. On a phone these are collapsible sections with one-line
  summaries inside a sheet of fixed height (90dvh) whose content scrolls; sections
  open and close with a short animation and the sheet never moves. One footer
  action: **Finish planning** (unplanned/draft) or **Save changes** (planned).
  **Clear health & fitness** sits at the foot of the Health & fitness section and
  appears only when that section holds something. On desktop the day pane shows
  them all, editable in place; "Edit plan" opens the same sheet as the inspector.
  Meal ideas library unchanged. Weeks follow **Week starts**. Above the rows a
  compact switcher (‹ This week ˅ ›) steps weeks, opens nearby weeks or "Go to date",
  and shows a quiet **This week** return when elsewhere; on phones a deliberate
  sideways swipe over the rows also steps a week. The header arrows remain.
The three reflective tabs have one job each: **Focus** — where am I going?
**Progress** — am I moving there? **Calendar** — what actually happened?
- **Calendar** — month grid laid out by **Week starts**, with a display filter
  (All activity, Training, Padel, Strength, HIIT, Cardio, Mobility, Weight,
  Nutrition): one **Show** picker on phones, wrapped chips from 768px, one state.
  Summary for All/Training: **training days** for the week in focus against the
  day target ("4 / 5 Training days this week · 1 to go"; past "Target met" / "1
  short"; future shows the target only) plus training days this month; with no
  target, a "Set a weekly target" link. A training type (e.g. HIIT) shows that
  type's **sessions** for the week and month against its own targets ("3 / 2 HIIT
  this week · Target exceeded", "6 / 8 HIIT this month"), or plain counts
  ("3 Mobility sessions this week") without one. Weight and Nutrition show days and
  entries. Day detail reads Planned → Recorded → Outcome. A filter chosen from
  Progress holds for that visit; any other way in shows everything.
- **Progress** (`view-stats`) — **Towards your focus** (each priority that names
  its evidence, with a factual signal), then **Last 7 days** (rolling, with its
  date range, now a Training / Weight / Nutrition evidence matrix), **Training frequency** (one Week / Month / Quarter / Year selector;
  training days then sessions per type, each with its target beside it for Week and
  Month, counts only for Quarter and Year), **Challenge zone** and **Steps** tiles side
  by side, then the health &
  training stat cards and their detail sheets. A detail sheet names the priority
  it supports and links to those days in Calendar.
- **Focus** — player card (XP/level/tier/streak/avatar), priorities (optionally
  linked to evidence, with a signal and **View progress →**), target weight,
  focus items (optionally supporting a priority), the entry to Settings, and at its foot a muted **build
  footer**: `Build 7f3a2c1 · 29 Sep, 04:31` / `Live: Up to date`. Tapping it opens a
  small detail sheet.

### Nutrition
Daily checks (gluten-free, minimal processed, water, water amount, suspected
gluten exposure), food diary, day rating, calories. Lifecycle: **In progress**
vs **Day logged/Closed**. Exposure records source/time/confidence/note only;
**symptom episodes are a separate dated session type** (`type: 'symptom'`) with
their own onset date/time and an optional *possible* link to an exposure.

### Training
Five types: **Padel, Cardio, HIIT, Strength, Mobility**. "Strength" is the display
label for the stored type `resistance` (and legacy `gym`). Planned training lives
in `plan.trainingDetails[type]`; logging opens the same activity form pre-filled
and creates a real session linked via `sessionId`. Plan saves are optimistic:
the in-memory plan is the saved plan at once, and the listener converges on it.
HIIT carries a freeform
`outline` alongside the shared location and duration. The Plan sheet's type
selector shows all five on one row (five equal columns, about 64 × 75px each at
390px; no sideways scroll). The day's **Nutrition Plan** is one picker — Not set,
Fasting, No / Low Carb, Normal, High Carb — stored in the existing `fasting` and
`carbLevel` fields. Meals are typed as a list: Return keeps the meal and opens the
next row.

### Gamification / XP
Removed on 2026-11-11 at Shaun's request: the player card (XP, levels, tiers, avatars,
streak) is gone from Me → Goals, with `avatars/`. Goals now open with "This week".

### Notifications (Push Foundation, built 2026-10-08)
One engine: `functions/push.js` (`sendPushToUser`), triggered by Firestore records
(`functions/index.js`): **Current Focus** (a write to `ledger_meta/currentFocus` →
the owner's other devices, tag `ledger-current-focus`, opens `?openAction=` or
`?sprint=`), **Partner request Updates** (a new entry → the other side: request
sent, update added, planned, completed), and **Pin now** (a pin → all the owner's
devices). Device subscriptions belong to the signed-in user
(`ledger_push_subscriptions/{uid}_{hash}`, owner and partner alike, each only
their own). Settings → Notifications (partner: footer → Notifications) shows this
device's state, Enable / Disable, and two choices (`ledger_notification_prefs`).
The VAPID public key is read from `ledger_config/push`; the private key is in
Secret Manager. **Live since 2026-10-08:** Shaun did the one-time setup in
`docs/SECURITY.md` → Push notifications (Firestore `nam5` → functions in
`us-central1`; rules and the three functions deployed) and confirmed a Current
Focus set on the Mac arriving on the Samsung. Firebase is on Blaze (2026-10-07). The old owner-only Pin now function was
never deployed (#20) and is replaced, not kept.

### Theming
Three modes — **Dark** (default and primary identity), **Light** (warm parchment
editorial), **System** (follows `prefers-color-scheme`, live). Resolved theme
sits on `<html data-theme>`; every component reads semantic tokens only. An
inline pre-render bootstrap in `<head>` applies the stored choice before first
paint. Preference in `localStorage` under `ledger_theme`. Control lives in
Focus → Appearance. `<meta name="theme-color">` updates with the theme.

### Development workflow
GitHub Issues are the backlog. The repository carries its own product
documentation in `docs/` (`PRODUCT.md`, `UX_PRINCIPLES.md`,
`DESIGN_SYSTEM.md`, `ROAD_TO_SHIPPABLE.md`, `RELEASE_CHECKLIST.md`) and Issue
templates in `.github/ISSUE_TEMPLATE/`. Labels are two axes only — one `type:`
and one or more `area:` — never status and never priority. Capturing an Issue
does not authorise building it; see the workflow rules in `CLAUDE.md`.

**The GitHub Project is not yet created** — see Open Questions 7.

### Build and deploy freshness
The deployed commit is stamped into `buildInfo.js` at build time. On Vercel
(production), `vercel.json` runs `scripts/vercel-build-info.js`, which writes it
from Vercel's build metadata (`VERCEL_GIT_COMMIT_SHA`; no token). On the legacy
Pages copy, Jekyll still renders `buildInfo.pages.js`. See `CLAUDE.md` → Deploys
and the build stamp. Freshness compares three SHAs: **loaded** (the stamp this
page was loaded with), **served** (`buildInfo.js` fetched again with `no-store`:
what this host serves now) and **latest** (HEAD of `main` from GitHub's public,
unauthenticated API). served ≠ latest → `Live: Deploying newer build`; loaded ≠
served → `App: Refresh available` and a quiet "New Ledger build available ·
Refresh" offer. The build sheet names the host it is served from. Until
2026-10-07 the wording said "Pages", which became misleading on Vercel. Checked on
Focus and on returning to the app, at most every 10 minutes (GitHub allows 60
anonymous reads an hour). The service worker is a pure pass-through and cannot
pin an old build; staleness comes from an HTTP cache (GitHub Pages: 10 minutes)
or an installed app left open, both of which the check reports.

### Persistence
Firebase Firestore (project `ledger-6aec3`) with a **full localStorage
fallback** — the app works entirely offline/unconfigured. Collections:
`ledger_commitments`, `ledger_plans`, `ledger_sessions`, `ledger_day_status`,
`ledger_priorities`, `ledger_focus`, `ledger_meals`, `ledger_meta`,
`ledger_pins`, `ledger_push_subscriptions`, `ledger_matters`,
`ledger_conversations`, `ledger_challenges`, `ledger_users` (roles), and the
shared namespace `ledger_share_members`, `ledger_shared_snapshots`,
`ledger_shared_requests` (Partner Sharing). Live
`onSnapshot` listeners drive re-renders.

### Hosting (since 2026-10-07)
- **Canonical production origin: `https://ledger.sgj.luxe`, hosted on Vercel**,
  deployed from `main` on every push. One URL strategy: browser code works from
  its own origin and names production once (`LEDGER_HOME`); Cloud Functions use
  the `APP_URL` param (default `https://ledger.sgj.luxe/`). Ledger lives at the
  root; every asset, the manifest (`start_url`/`scope` "."), and the service
  worker are relative, so nothing assumes `/Ledger/`.
- **Deep links** are query strings on the root (`?openAction=`, `?request=`,
  `?view=today|week`), so a direct link or a refresh is always the same static
  page. There are no routes and no rewrites; `vercel.json` only sets the build
  command for the build stamp.
- **GitHub Pages is legacy/transitional.** It still builds and works, shows a
  "Ledger has moved to ledger.sgj.luxe" link (carrying any deep link), and never
  redirects. Production depends on nothing there. Emailed links requested there
  return to production.
- **Firebase is unchanged** (`ledger-6aec3`, now on Blaze). Users, UIDs, roles,
  memberships and data are untouched. Sign-in is email + password, with the email
  link as a backup.
- **Origin-local state does not migrate:** the Firebase session, localStorage
  preferences, service worker, installed app and notification permission belong
  to the old address. On `ledger.sgj.luxe`, sign in, re-pick device preferences,
  and install the app from there. Future push subscriptions will be created
  against it. Firestore data appears as normal. See `docs/SECURITY.md` →
  Hosting and origins.

### Identity and security
**Firebase Authentication is the identity boundary** — email + password first,
the emailed link as a backup (since 2026-10-07; same accounts, same UIDs).
Roles live in `ledger_users/{uid}` (`owner` | `partner`), granted in the Firebase
Console only. Every private `ledger_*` collection is **owner-only** in the
version-controlled `firestore.rules`; a partner has no access to private
collections and reads only the shared namespace (see Partner Sharing below). The
app shows an opaque gate from first paint and starts private listeners only after
the owner role is confirmed; a partner gets the partner view (or a holding screen
without an active relationship); a signed-in account without a role sees its
Account ID to grant. Offline,
an owner already confirmed on this device can open Ledger (Firebase Auth's
persisted session + the remembered role); nothing else unlocks local data. A build
with no Firebase config stays local and account-free. Runbook and rollout order:
`docs/SECURITY.md`. **Rollout status (2026-10-07): live.** Email-link sign-in
enabled, owner profile created, `firestore.rules` published from the Console, and
Shaun has confirmed Ledger opens with all data on his devices. #5 closed.
**2026-10-07, ledger.sgj.luxe:** "Something went wrong" on Send link was Firebase
refusing the send with `QUOTA_EXCEEDED`, the Spark plan's small daily email-link
quota. The new address signs every device out, so every device needs a new link.
The domain was fine: a send from `ledger.sgj.luxe` with that return address was
accepted. The sign-in screen now names the reason and shows the Firebase code. The
emailed link returns to the page's own address only on production and localhost,
otherwise to production (since the migration audit, the legacy Pages copy too).

### Partner Sharing (Phase 2 — built 2026-10-07; live once the rules are republished)
A projection, not access. The owner publishes a day or a week to the partner from
**Share snapshot → Abi** (Image | Abi; Today | This week), reviewing exactly what
she will see. Publishing writes share-safe display rows to
`ledger_shared_snapshots/{owner}_{partner}_{day|week}_{key}`; what was chosen stays
private in `ledger_meta/sharing`, and a **live sync** rebuilds published, current
projections when the records change (completed, moved → "Moved to …", new Actions
in shared categories). The partner's preset (`partner-{uid}` in
`presets.shareTemplates`) is an allow-list: key outcomes, Family + Personal Actions,
training; snapshot presets gained `actionCategories`. The week carries a
checkpoint and review date ("Checkpoint Wednesday" → "Checkpoint today" →
"Review Sunday"). Today's foot shows "Shared with Abi · updated 09:14".
**Partner view**: Today | This week, "From you" (her requests with status) and
"+ Request something" (what, when, optional note). **Owner Inbox** on Today (above
Backlog, only when something waits): From Abi · text · Requested today — Today /
Choose day / Dismiss (Undo). Accepting makes one normal Action with
`sourceType: 'partner_request'`, `sourceRequestId`, `sourceLabel` ("From Abi" on
the row); the request follows it (planned → done; moved date; back to Requested if
the Action disappears). Settings → Partner sharing: set up (relationship only, never
a role), pause/resume, weekly checkpoint day, remove. Manual onboarding:
`docs/SECURITY.md` → Partner Sharing. Tests: rules 205 (emulator), end to end 104
(`tests/e2e/`, real SDK, two browsers, Auth + Firestore emulators).
**Phase 2.5 — Updates.** Each request has a shared, append-only history in
`ledger_shared_request_updates`: comments from either side plus lifecycle entries
(asked, planned, moved, in progress, done, back to requested, set aside, withdrawn).
The request keeps summary fields (`latestUpdate*`, `latestComment*`) and each
side's read mark. Request detail (owner: from the Inbox, the Action's "From Abi ·
Updates" link, or Settings → Partner sharing → Requests; partner: any request row)
shows state, the linked Action (owner only), the timeline and an "Add an update…"
composer. The Inbox now shows new requests and "Update from Abi → Review" for
processed requests with unread news, one row per request. Accept, dismiss and the
Action-driven sync are Firestore transactions that write the change and its entry
together; Dismiss waits for its Undo before writing. Withdraw is a status (requests
are never deleted). Request statuses gain `in_progress` and `withdrawn`.
**Withdrawn afterwards (2026-10-09).** The partner list has **From you** (requested,
upcoming, planned, in progress) and a quieter **Past** (done, set aside, withdrawn;
the latest four, "All requests" for the rest). A withdrawn row reads "Withdrawn
today" with a ⋯ (also in its detail): **Move to upcoming** or **Hide from my list**.
Move to upcoming makes a *new* request (`status: requested`, `requestedTiming:
'later'`, `renewedFrom: <old id>`); the old one stays withdrawn with `renewedAs`,
both written in one batch with a "renewed" entry on the old and a "moved it to
upcoming" entry on the new; each request links to the other ("Earlier request ·
withdrawn …"). **Upcoming** = requested with timing `later` (partner pill
"Upcoming", owner Inbox "Upcoming · no rush"); the owner accepts, plans or
dismisses it like any request. Hide sets `partnerHiddenAt` (Undo clears it): out of
her list only — the record, its history and the owner's copy are untouched.
Push: the new request notifies the owner once, "Abi moved a request to upcoming";
the withdrawal and "renewed" entries are quiet.
**Phase A (2026-10-16) — requests made in person, and Delete.** Settings → Partner
sharing → Requests → **Add a request from Abi** (shown while sharing is active):
"Requested by Abi · Assigned to Me", what she asked for, when, optional note. It is
an ordinary request (`status: requested`) with `createdByUid` = Shaun's uid and
`createdByRole: 'owner'`; its first entry is `request_created` by the owner
("Created by you on Abi's behalf" / "Created by Shaun on your behalf"). Shaun's
Inbox shows it as "From Abi · added by you"; Abi's list as hers ("Your request ·
added by Shaun"); she can edit, withdraw or delete it as her own. Push: exactly as
if Abi had sent it — "Abi sent a request" on all of Shaun's devices, the one he
typed it on included; nothing to Abi. Partner-created requests now record `createdByUid`/`createdByRole: 'partner'`
too (older ones have none). **Delete request** (bottom of the request detail on
both sides; also in a withdrawn row's ⋯ for Abi): Abi any of hers, Shaun only one
he recorded. A confirmation sheet ("Delete this request?" · both lists, cannot be
undone · "The Action already added to Ledger will remain." when linked · Cancel /
Delete request). Soft: `deletedAt`, `deletedByUid`, `deletedByRole` + a `deleted`
entry; both apps drop it from every list, count, Inbox and sync; the rules freeze
it. A linked Action is untouched; its editor says "From Abi · request deleted",
without the shared-update link, and completing it later changes nothing shared.

### Home — Household Requests (Phase B, built 2026-10-18; live once rules, index and functions are deployed)
A separate shared namespace for Shaun, Abi and the people who help at home (the nanny),
never a view of Ledger. Model, rules, notifications and migration:
`docs/HOUSEHOLD_DESIGN.md`.
- **Accounts:** a third app role, `household` (set in the Console), opens a small Home
  app and nothing else.
- **People:** `ledger_home_members` (admin: Shaun, Abi; member: the nanny). Only Shaun
  adds and removes; removing is a state, so access ends at once.
- **Requests:** one shared record in `ledger_home_requests`, with history in
  `…/updates`.
  - Requester, assignee and creator are separate and immutable; the assignee changes only
    by passing it on.
  - Private to the people in it, or shared with everyone at Home.
  - Statuses: requested, planned, in progress, done, can't do (with a reason), withdrawn.
  - Soft delete as in Phase A.
- **Shaun's Actions:** requests that are his go to Today's Inbox (Today / Choose day /
  Can't do). Taking one on makes one private Action, and the request follows it; only
  its id is shared.
- **Shaun's other ways in:** a quiet **Home** row on Today opens the Home sheet (New
  request; For you, You asked, Shared at Home, Between others, Done lately). Settings →
  Home: set up, People, "Bring in requests with Abi".
- **Abi:** her portal gains a Home section, and keeps her shared Today / This week.
- **Notifications** (`handleHomeUpdate`):
  - to the people a request involves, never echoing the actor;
  - a new request reaches its assignee "as if from" the requester;
  - admins can opt in to "Requests between others" (`homeOversight`, off by default).
- **Moving earlier requests:** Partner Sharing requests move into Home through a Cloud
  Function (same ids, private to Shaun and Abi). Until then, Partner Sharing requests
  work as before.
- **Since 2026-10-25:**
  - an Action made from a request with a checklist shows that checklist in its sheet,
    and "n of m items" on its Today row;
  - a request may carry an optional **"Why it matters"** (new, several at once,
    recurring). It has been live since 2026-10-26.
- **Ongoing tasks (2026-10-26, `docs/HOME_ONGOING.md`):**
  - **What:** something bigger than a day, with steps for different people. Each step
    is an ordinary request carrying `ongoingId`.
  - **Who:** admins start, add steps, reorder (drag), edit and finish them by hand.
    Others see the task's title and why, and only their own steps.
  - **Move to Ongoing:** turns an open request, e.g. from the Inbox, into one, with the
    request as its first step.
  - **Live once** the rules and indexes are deployed.

---

## Product Vision

Ledger is a private personal operating system for Shaun.

Its core loop is:

Plan → Do → Track → Review → Adjust

The app should:
- give clarity and structure
- connect longer-term direction to daily action
- support whole-life planning without showing everything all the time
- make progress visual and motivating
- provide honest, evidence-based accountability
- adapt when work, family or life disrupts plans
- remain simple, fast and phone-first
- recommend; Shaun decides
- keep goals, priorities and circumstances editable rather than hardcoded

---

## Product Principles

- Today before history
- Direction before productivity
- Evidence before encouragement
- Missing data is not failure
- Minimum viable wins when life is disrupted
- Whole-life understanding without daily overload
- Ledger recommends; Shaun decides
- Privacy by design
- Earned and explainable gamification
- Editable goals rather than hardcoded assumptions
- Start small and let the system grow through real use

---

## Agreed Architecture

Conventions that should not be casually changed.

- Today actions use the same action records across views.
- Order view stores a global daily execution order.
- Groups view stores a separate within-group order.
- Switching Order/Groups must not destroy the other order.
- Category/group changes move a task between groups without duplicating it.
- Morning Prime uses existing Ledger actions and plan data rather than
  duplicate task/meal systems.
- Morning Prime key tasks are normal actions with a key-task marker.
- Morning Prime and Health & fitness must share the same underlying data.
- Plan owns no records. Actions planned there are ordinary `ledger_commitments`
  dated that day; key outcomes are `isKeyTask` (max three, one shared rule with
  Morning Prime); priority context comes from each action's `priorityId`; the
  intention is `plan.morningPrime.intention`; notes are `plan.dayNotes`;
  constraints are `plan.roadblocks`. Future days may be planned loosely —
  Morning Prime confirms the current day's key tasks (up to three).
- Communications has three nouns and no second task system: a **Matter** is the
  wider ongoing piece of life or work; a **Conversation** is the communication
  thread and its context; an **Action** is the existing executable commitment,
  linked by optional `matterId` / `conversationId`. Every commitment saver builds
  on the record it edits, so the links survive edits, ticks, moves and key-task
  toggles. The movement log lives on the record (`log`, capped at 80) and actions
  created against a record are derived from their `createdAt`, never stored twice.
- Three orderings, three jobs: `plan.actionOrder` = sequence among actions;
  `plan.groupOrder` = order within each category; `plan.dayFlow` = the whole-day
  execution sequence across actions and planned training. `dayFlow` holds
  references only (`{kind:'action', id}` / `{kind:'training', type}`); stale refs
  are ignored and anything unlisted joins the end. Flow fills its action slots in
  `actionOrder`, and a Flow drag that reorders actions updates `actionOrder`, so
  actions keep one relative order across Ledger.
- Times are optional: an action may carry `time` ('HH:MM', the field the Handoff
  already read) and `durationMin`; planned training already has `activityTime` and
  `durationMin`. Ordering rule, applied everywhere an order is read
  (`applyTimeOrder`): untimed items keep their positions; the positions held by
  timed items are filled by those items in time order. So a time never fights the
  order, and nothing untimed moves. Timed items are not dragged — change the time.
- Plan readiness: `planReviewedAt` is the only "planned" signal. Editing never sets
  or clears it; only Finish planning / Morning Prime's plan review does.
- Ledger is one responsive app. Phone uses the bottom nav and bottom sheets;
  desktop uses the left navigation, a multi-column Today and side inspectors.
  Wider screens rearrange the same DOM with CSS (Today's and Focus's wrappers are
  `display: contents` on phones); the few presentation differences in JS
  (inline Day Notes, the Plan day pane, a default Calendar day) call the same
  savers, editors and records. No separate desktop codebase or render path.
- Planned activities and recorded activities are distinct but linked.
- Planned activity can pre-fill the actual log.
- Planned meals become nutrition evidence when marked eaten.
- Nutrition can be saved in progress or explicitly closed.
- Recorded Activity should distinguish Nutrition In progress from
  Day logged/Closed.
- Backlog holds unfinished historical actions; items are only moved to
  Today/future dates deliberately.
- Catch-up closes the actual previous-day record rather than creating a
  disconnected copy.
- Catch-up must reflect already-recorded training, actions and nutrition.
- Suspected gluten exposure date/time and symptom onset date/time are separate
  concepts.
- Possible exposure-to-symptom links must remain explicitly suspected, not
  treated as proven causation.
- Daily Handoff exports Ledger day data in a stable structured format for Claude.
- Today is an execution surface, not merely a read-only summary of Plan.
- Same data should use the same editor wherever possible.
- The day has one lifecycle: Morning Prime prepares, Today executes, Evening
  Wind-down closes, Catch-up recovers, Calendar reviews history.
- Routine *definitions* are a device-independent preference; routine
  *completion* belongs to the date.
- A routine step linked to a Ledger record derives its completion from that
  record. Manual ticks exist only for steps no record can answer.
- Renaming a routine step changes its label, never its link.
- A day is closed once, by whichever surface got there first, and both
  Wind-down and Catch-up write the same `closedAt`.
- Main branch may be used unless Shaun explicitly requests otherwise.

### Implementation conventions observed in code
- Single-file app: all product code in `index.html`. No build step.
- ES5-style vanilla JS (`var`, function expressions) to match existing code.
- Per-date state lives on the day's plan record (`ledger_plans/<date>`);
  per-device UI preferences live in `localStorage`.
- Order/group hints are **sparse**: unlisted ids sort after listed ones by
  creation order, so new actions land at the bottom with nothing written and
  no migration is needed.
- **Mobile layout rule** (2026-10-15): nothing may make the page wider than the
  screen. User text inside a shrinkable box breaks anywhere (`overflow-wrap:
  anywhere` on the user-text classes, with `min-width: 0` on their flex parents);
  iOS date/time inputs get `min-width: 0` and no native appearance. On iPhone a
  page wider than the viewport widens the layout viewport and every fixed sheet
  with it, so one long word on Today breaks every sheet. Only an intentional strip
  scrolls sideways; never `overflow-x: hidden` on the page to hide the symptom.
- Forms must build on top of the existing record (`Object.assign`), never
  rebuild it from scratch — doing so has silently destroyed sibling fields
  three separate times (see Decisions Log).

---

## Decisions Log

### 2026-12-31 — Kitchen screen, life goals, Magda's hours (Shaun)
- **Kitchen screen:** its own Firebase login with the role `kitchen`, set by Shaun in the Console and then added in Settings → Home (`ledger_home_screens`). It isn't a Home member. Every kitchen grant is a separate rule placed after the people's rules (Firestore's 1,000-expression limit), and it reads only what everyone at Home sees.
  - Shows: a big clock and date, the six boxes, life goals; dims overnight.
  - Anyone can tick and add.
  - Once someone taps "Who's this?" (it lasts three minutes), it can also ask someone (from and to, no checklist), comment, change Home's own calendar events and plan the meals.
  - Writes are always in the screen's uid, with the person beside it (`asUid`, `metadata.asUid`, `updatedAsUid`). Notifications read "Abi (kitchen screen)". The named person may later edit an event they're named on.
  - Never: goals, hours, children, Settings, marking requests done.
- **Life goals** for each person and each child (`ledger_home_goals`, `ledger_home_children`): a goal, why, an optional by-date, and steps. A step can be given a week, month, quarter or year, and the smallest period holding today is shown. Each person keeps their own goals; admins keep the children's. Everyone at Home sees them.
- **Magda's hours** (`ledger_home_hours`): admins set a usual week and changes for a day or a period. Ask Claude's `propose_hours` drafts a change, applied with Undo on the web and in Ledger Native. `list_daily_repeats` was folded into `get_daily` to stay within the strict-tool limit.
- **Needs:** the rules published; the functions deployed (`assistant`, plus `onHomeUpdateCreated` for kitchen notifications); the kitchen login created with the role `kitchen`.

### 2026-12-28 — Home dashboard and Home's calendar (Shaun)
- Home opens on four tinted boxes: the week's calendar, each person's today, Lists and Meals (`docs/HOME_DASHBOARD.md`). **A colour per box is a deliberate exception to UX_PLAYBOOK §16 (restrained colour), for Home only.** Web first, then a kitchen display mode, then Ledger Native.
- New `ledger_home_events`: anyone at Home adds family events; the creator or an admin edits them. Shaun chooses calendars to share with Home (Settings → Calendars → Shared with Home); the server copies only those calendars' events (title and time) with `source: 'calendar'`, which no client can write. A sync that can't reach an account keeps Home's copies.
- `calendarPrefs` fields are now each written alone (web and native); a whole-document write would have wiped the other.

### 2026-12-28 — Steps sync from aCcountable (Shaun)
- Shaun: challenge Steps "should auto-sync from aCcountable so I don't need to manually update it". aCcountable's day gains a top-level `steps` (from Apple Health's `daily_steps`); Ledger's `accountableSync` writes it into the day's latest Steps record (or `acc-steps-<date>`), so challenge Steps tasks and weekly targets fill themselves. One way; a day without steps never deletes Ledger's. Needs the functions deploy, and aCcountable's half (note handed to its session).

### 2026-12-28 — Recipes on standing lists; drag between shops (Shaun)
- An item on a standing list can carry `recipes` (up to eight names, 60 characters each; rules `recipesOk`, tested). Names are typed or taken from the list's own and from Meals this week and next; nothing else is stored. Filter chips above the list (per device, per session), a Recipe row while editing, and "Add a recipe" (paste ingredients; what's already open is marked rather than added twice; the rest go under their remembered shops). While filtered, adding and "Clear ticked" act on that recipe only.
- Rows drag within a shop and under another shop (which sets the shop and its memory), on the web and in Ledger Native (PanResponder, no new native modules, so it ships over the air).
- **Needs a Firebase rules deploy** before recipes save in production.

- **2026-12-25 — The Day Plan inside Morning Prime (Shaun).** Prime's Plan half shows the Day Plan's own sections in
  place, saved as edited: Actions (key tasks starred in the list, up to three) carrying the key tasks step, Health &
  fitness carrying the meals step, Constraints, Day notes, then Finish planning carrying the plan review, then the
  other plan steps. The Day Plan sheet keeps its draft and Save / Finish planning, and gains the stars. Web and Ledger
  Native, one shared set of sections in each.

- **2026-12-25 — The day's quote while the widgets wait (Shaun).** Ledger Native's Lock Screen Intention widget and
  the Today and Flow widgets show a daily quote (about 60 well-known, named quotes built into the app, one a day) with a
  prompt to open the app underneath, whenever they're waiting for the app. The app queues a week ahead
  (`core/quotes.ts`, docs/NATIVE_EXPO.md §7).

- **2026-12-21 — Strength: no Bodyweight; log by type (Shaun).** The Strength form drops Bodyweight (stored values kept,
  not shown) and gains "Just the type" (Upper body, Lower body, Full body, Push, Pull, Legs, Core, plus his own in
  `presets.strengthTypes`), saved as `workoutType` with no exercises needed; summaries read "Strength · Upper body".
  Web and Ledger Native.

- **2026-12-21 — Ledger Native's Today top slims once Prime is done (Shaun).** After Morning Prime is complete or
  skipped, its card and the Focus block card fold into one slim row ("✓ Prime · 11:46 | ◎ Focus 13:00 …"), each
  half opening its own sheet. Minimum day and Reset sprint moved into Today's ⋯ menu (always); a one-line note
  shows when Minimum day is on. Web unchanged.

- **2026-12-21 — The Food Plan syncs to aCcountable (Shaun, with the aCcountable session).** Ledger sends
  `foodPlan` (its own Food Plan lines, matched ones included, `[]` when none); aCcountable parses each line
  into a meal and returns it with `planLineId`, which Ledger merges onto that line (own text and id kept;
  ref, kcal, foods added; `accLinked`). Ticking a matched line sends its ref in mealsDone only, with no
  diary write; a line ticked before it was matched is `loggedInLedger` and kept out of mealsDone. Own
  lines never give way to aCcountable's day-type meals. The editor stays one line per meal (Shaun).
  aCcountable sets the day type from Ledger's training.

- **2026-12-21 — Morning Prime asks "Ready?"; the sweep ticks only on purpose (Shaun).** Ledger Native's local
  Prime notification asks "Ready to start your Morning Prime?" with "Yes, start · N min" (sets Morning Prime
  as the Current Focus with that timer, so the Live Activity, widget and Mac follow; default 20, Settings →
  Reminders, `timerMin` on the prime reminder item) and "Not yet…" (asks when: in N minutes or at a time,
  then asks again). The server push to other devices is unchanged. Comms sweep (web and native): picking
  a channel no longer ticks it; only "Done with <channel>" does. Both reminders editors now build on the
  stored item (they dropped unknown fields).

- **2026-12-19 — Word kept (Shaun).** "A brutally honest assessment" of signed commitments vs what was
  done: a Me → Progress card on web and Ledger Native, rolling 30 days, opening a full history.
  Signing now saves `primeSignature.commits` (everything listed, Prime's own steps excluded). Kept =
  done on the day; late = done the next day; else broken (moved and deleted named). No completion
  time is stored, so an Action's current date decides, as Following through does. Claude writes a
  blunt paragraph through a new owner-only endpoint `wordKept` (stored in `ledger_meta/wordKept`;
  10-minute and 12-a-day limits). This deliberately departs from the coach's no-percentages tone,
  at Shaun's request.

- **2026-12-19 — Morning Prime is signed (Shaun).** A required hand-drawn signature under "Commit to
  today" (pledge, intention, open Actions, training; the minimum on a Minimum day) before Morning
  Prime completes, on web and Ledger Native. Stored as `ledger_plans/<date>.primeSignature`
  (`{v:1,w:320,h:120,strokes,signedAt}`, each stroke a string 'x,y,x,y…' (Firestore refuses nested arrays; saving them crashed Ledger Native, fixed 2026-12-21), `typed: true` for the screen-reader "Sign with a tap"), shown
  small on that day's Today. Not required for Finish later or skip; not asked again on update or for
  earlier Primes. Not in any partner projection; the calendar and aCcountable triggers ignore it.

- **2026-12-17 — Ledger Native Home Screen widgets (Shaun).** Today (small/medium/large), Flow
  (medium/large) and Focus (small/medium), in the existing widget extension. Shaun chose ticking in
  the widget: a tick shows at once and is held in the widget's timeline until Ledger Native next
  opens, which saves it through Today's own paths (Actions, `doneEvents`); the Mac and web see it only
  then. Training's circle opens its log instead (the app's training tick records a session).
  `expo-widgets` is pinned to 58.0.33 with a patch-package patch so a press holds across later
  timeline entries. A tick on one widget shows on the other only after the app opens.

- **2026-12-16 — Flow: tick off events; timed things move among untimed ones (Shaun).** A calendar
  event can be ticked done in Flow, on web and Ledger Native: per occurrence on the day's plan
  (`doneEvents`), Ledger only — never written to the calendar data or synced (onPlanForCalendar and
  onPlanForAccountable ignore it). It doesn't count in "N of M done" and keeps its free time; with
  Hide done and past on it goes to the fold. A timed Action or training (not done) can now be dragged
  or stepped past untimed neighbours, keeping its time, but never past another timed thing, which
  also keeps it before any later event. All-day events and Select mode are unchanged.

- (2026-12-16) **Let people know on Home lists (Shaun).** "Notify someone that the food shopping list has been updated… provide the option." He chose: a button that picks who (nothing automatic); a summary plus an optional note; the sender's last pick remembered per device; every standing list. It is a `comment` update with `metadata { kind: 'list_notify', notify, note }`, so no rules change; the server pushes only to ticked people still at that Home who can see the list, and reads the summary from the list itself. The page writes only the update (not the list's summary fields, which a helper may not change).
- (2026-12-16) **Shops on Home lists (Shaun).** "I need to be able to categorise the items on the food shopping list by which shop I buy them from." He chose: shops typed as you go (anyone at Home), grouped by shop, remembered per item, on any standing list. An item's `shop` (≤40) and a per-list memory, `ledger_home_requests/<rid>/shops/<key>` (key = the item's text, lower-case letters and digits), so the request document's shape is untouched; rules first (fbccb59, deployed by Shaun), then the apps. Ticked items stay at the bottom, ungrouped.
- (2026-12-16) **Ask Claude reads a Teams chat on request (Shaun).** Asked "isn't ledger connected to teams", Shaun chose: yes, on request; group chats; the last 14 days. Only the chat he names, read when he asks; its text goes to Claude for that request and nothing of it is stored. This is a deliberate second exception to Microsoft 365's "no message text leaves the server" (the first is "ledger: …" capture). Channels in a Team are out (they need a new permission). `docs/MICROSOFT_365.md`.
- (2026-12-16) **Hide done and past is a view, never a data change (Shaun).** Shaun asked for a subtle setting at the foot of Flow to hide completed tasks and events and put them in their own section. It is per device (localStorage / native prefs), replaces the web's top "hide done" toggle under the same key, and moves nothing: the day's order, `dayFlow` and the done count are untouched. An ended event is one whose end (or, with no end, start) has passed; a past day's timed events have all ended, a future day's none; all-day events always stay.
- (2026-12-16) **Minimum day, and an evidence-only Showed up run (Shaun).** Shaun asked for a mode for rough days where one small act keeps the habit going, and chose: per-area defaults in Settings that he can rewrite for the day; Morning Prime asks; the rest folds away and nothing moves; Catch-up records a Minimum day, never Disrupted. **This partly supersedes 2026-11-11's removal of the streak:** Showed up counts consecutive days with at least one minimum met, but only from recorded evidence (a logged session, a nutrition log, a done Action, the sweep), never a self-report tick, and its copy never says missed or broken. XP, levels and avatars stay removed.
- (2026-12-16) **Ledger Native publishes to Abi with Ledger's own projection.** Shaun asked for everything natively; Share snapshot writes the same `ledger_shared_snapshots` document and `ledger_meta/sharing` record the web writes, built by the same rules, so the partner boundary is unchanged (no rules change; Day notes, roadblocks and requests are tested never to reach it). It does not republish live as the day changes; Ledger web does that while open. Shaun also asked for the native-build items (2026-12-16): `expo-web-browser` and System appearance ship in one TestFlight build.
- (2026-12-16) **Ledger Native's look is a per-phone choice read at launch.** Appearance (theme and colour, Ledger's own tokens) is kept in the app's prefs, as the web keeps it in localStorage; every screen builds its styles at load, so a new look restarts the app rather than threading a theme through every screen. System (follow the device) needs `userInterfaceStyle: 'automatic'`, a native build, so it stays hidden on iOS until one is due.
- (2026-12-16) **Ledger Native's Ask Claude uses Ledger's own server, and applies proposals on the phone.** Shaun chose "use the same server": the app POSTs to the existing `assistant` Cloud Function with his Firebase ID token, as the web does, so there is no new key, no key in the app and no Firebase deploy. As on the web, Claude's proposal comes back to the client, which makes the changes with Ledger's own writes (Undo; removals and anything that reaches Abi or Magda wait for an OK). Home change kinds the app can't yet make say "made in Ledger for now" until phase 2.
- (2026-12-15) **Ledger Native's Me reads sessions without the body photos.** A photo session carries its image inside the record, so reading every session (as the web does) would pull every photo. Native reads every other type with one `type in` query (no new index), a month's photos by date, and the all-time photo count from the server. Six tabs in Ledger's order, with iOS's More for the last three (Shaun's choice). The reviews, Catch-up, the nutrition log and the challenge's detail open in Ledger.
### 2026-12-14 — Ledger Native: Morning Prime's daily pop-up shares Ledger's reminder (Shaun)

Shaun asked for Prime to pop up every day at a set time, and chose (2026-12-14):
- **Notification and auto-open:** a phone notification at the time (a tap opens Prime), and
  Prime opens by itself when the app is opened after it, once a day, until it's done.
- **One setting:** Ledger's own Morning Prime reminder (`ledger_meta/reminders`), editable in
  Ledger Native's Settings too; Ledger's server keeps pushing it to his other devices.
- **Prime's sections fold when complete**, and open or fold with a tap.

### 2026-12-14 — Ledger Native: no need to open Ledger, Today first, then Plan (Shaun)

Shaun: "flesh out the rest of the action sections similar to how it is in the original
Ledger app. work through not needing to open ledger for the rest of the features."
- **This phase:** Ledger's full Action sheet in Ledger Native, and everything Today still
  hands to Ledger, done natively: finishing Replies, conversation and matter Actions; the
  Morning Prime steps with their own records; Later and skipping Prime; logging training.
- **Then the other tabs, one phase each,** starting with **Plan** (Shaun's pick).
- Ledger Native writes the same records in the same shapes as Ledger (`docs/NATIVE_EXPO.md`
  §3), so the two stay interchangeable.

### 2026-12-14 — Ledger Native: Today finished (Shaun's answer: "Finish Today")

- **Flow, the Backlog and the Lock Screen come to Ledger Native,** following Ledger's rules
  (`docs/NATIVE_EXPO.md` §2, §7). Events are read only there, as in Ledger; training is
  logged in Ledger.
- **The focus block sits before the first calendar event at or after its start, and counts
  as time taken** for "free" time. It used to land after an event in its window. Changed in
  Ledger's Flow and in Ledger Native together, so the two stay the same.
- **The Lock Screen in Ledger Native follows the focus while the app is open.** A focus set
  on another device shows there once the app is next opened. A server push to the Live
  Activity is a later step (it is the same open item as Ledger's).

### 2026-12-11 — Reset Sprint: rename or remove a thing (Shaun's answer: tap the name)

Shaun: "Can I edit the names of a task inside a reset sprint?"
- **The circle ticks a thing off; tapping its name makes it a field.** Return or leaving the
  field saves, and Escape keeps the name as it was. This is the same circle-ticks,
  name-opens pattern as Actions.
- **An emptied name removes the thing,** with Undo, which puts it back in its place.
- **A focus on the thing follows it:** it takes the new name, or moves on to Next when the
  thing is removed.

### 2026-12-11 — Ledger Native ships itself; the Lock Screen and a two-way calendar (Shaun)

- **Over-the-air updates for Ledger Native** (`docs/NATIVE_EXPO.md` §6), as aCcountable has
  them. A push that changes `app/` publishes an update, or starts a TestFlight build when
  native code changed. This is a push-triggered deploy, approved for Ledger Native only.
  Firebase stays manual.
- **On the Lock Screen,** in both Ledger and Ledger Native:
  - the day's intention;
  - the current focus as a Live Activity, **pinned even with no timer** (Shaun: "a
    permanent pin for what the current focus is").
- **A two-way calendar.** This supersedes 2026-09-23's "Ledger does not integrate with …
  Google Calendar". Shaun: "Ledger is becoming like a mission control".
  - Google (personal) and Microsoft 365 (work) events show in Ledger. A shared family
    calendar shows read only.
  - Ledger's timed things go into a "Ledger" calendar in each account: Actions with a time,
    the focus block and planned training. Moving one there moves it in Ledger.
  - Near-instant both ways, plus a Sync now button.

### 2026-12-11 — Catch-up: skip all the days it's waiting on (Shaun's answers: both recommendations)

Shaun: "allow me to skip all days missed on catch up".

- **"Skip all N days"** sits at the bottom of the Catch-up sheet, above Close this day. It
  shows only when more than one day is waiting.
- **Each day is closed as skipped,** not hidden:
  - its overall day is Unknown, unless one was already chosen;
  - whatever was already answered stays, including what's in the open sheet;
  - training, food and Actions are untouched;
  - it writes `caughtUpAt`, `closedAt` and `skippedAt` on `ledger_day_status/<date>`.
- **The Calendar says "Skipped in Catch-up".** Today doesn't announce a skipped yesterday as
  closed.
- **Undo** puts every day record back exactly as it was.

### 2026-12-10 — Ledger Native: an Expo prototype of Today, beside Ledger (Shaun's answers)

Shaun: "I'm ready to look at converting the app into a native one." `docs/NATIVE_EXPO.md`.

- **This adds to the 2026-10-23 decision ("Capacitor, not React Native"); it does not reverse
  it.** The conflict was raised first. Shaun chose a prototype next to Ledger, not a
  conversion. Ledger and its Capacitor apps stay as they are.
- **A separate app, "Ledger Native"** (`luxe.sgj.ledger.native`), on the same account, data
  and rules.
- **The first slice is Today:**
  - Actions: the why line, tick off, the Action sheet;
  - Morning Prime;
  - the focus block and the focus timer.
- **In this repo, `app/`.** iPhone first, as a proper build (TestFlight or Xcode), with the
  native Firebase SDK (React Native Firebase).
- **Ledger does what it does best.** Linked completions (sweep, conversation, matter) and the
  Prime steps with their own records open in Ledger, so there's one implementation of each.
- **Writes are field-level and in Ledger's shapes,** so nothing on a record is lost. No rule
  changes.

### 2026-12-01 — Who's cooking, in the week's meals (Shaun's answers)

`docs/HOME_MEALS.md`.

- **A cook for each meal of the day,** whoever it's for.
- **Chosen from** people at Home, Eating out or Takeaway.
- **Only Shaun and Abi set it.**
- **The cook is told:**
  - on their Home pin, "You're cooking dinner today";
  - and with a notification at 8 in the morning, their time. Shaun chose "Also a
    notification".

### 2026-12-01 — Ask Claude: full access (Shaun's answers: all recommendations, all four areas)

Shaun: "I want Claude to have full access to be able to add, amend and delete any part of the
app/sections." `docs/CLAUDE_ASSISTANT.md` §14.

- **Adds and edits happen at once, with Undo; removals ask first.** So does anything that
  reaches Abi or Magda. This supersedes the 2026-11-01 rule ("changes wait for review").
  "Ledger recommends; Shaun decides" now holds through Undo and the OK on removals.
- **Claude can now change:**
  - S&J, conversations, matters, People and challenges;
  - a day's plan: training, Nutrition Plan, Food Plan, focus block, Flow order;
  - Settings: routines, targets, week start, sweep channels;
  - reminders and nudges;
  - the rest of an Action: why, checklist, reminder, S&J, links, state;
  - at Home: meals, list items, requests done or removed, recurring paused or ended.
- **Never:** sign-in, roles, Home membership, devices, or anyone else's private data.
- **Abi's Claude at Home** gets the same, for Home only.

### 2026-12-01 — The week's meals at Home (Abi's ask; Shaun's answers: all four recommendations)

`docs/HOME_MEALS.md`.

- **A planner pinned at the top of Home.** It covers this week and next, side by side, so
  next week can be planned while this one runs. A week that's over drops off by itself.
- **Breakfast, lunch and dinner** per person per day, plus a note a day.
- **A row each for Abi and the two boys.** These are names, not accounts. "Same for…"
  writes a shared meal for others in one tap; the youngest's stays his own.
- **Shaun and Abi plan; everyone at Home sees it** (the nanny, to know what to make). The
  rules hold this.
- **Layout:** on a phone, the days run down the page with the people across; on wider
  screens, the week is Monday–Sunday columns.
- **Data:** one record a week, `ledger_home_meals/<homeId>_<Monday>`. Each change merges
  just that meal.

### 2026-11-25 — The coach: why, a focus block, follow-through and nudges (Shaun's answers: all four recommendations)

Shaun: "It's easy for me to just ignore tasks or keep re-scheduling." `docs/COACH.md`.

- **Why it matters:** every new Action gets one short line from Claude (`why`,
  `whySuggested`), written on the server when it's created. Shaun can change or clear it in
  the Action sheet, and a cleared line stays cleared. It shows under the title on Today.
- **Focus block:** a new Morning Prime step, "Lock your focus block": a time, a length and
  an Action, saved as `ledger_plans/<date>.focusBlock`.
  - It shows on Today and in Flow, protected.
  - A push at its start opens the focus timer on that Action, for the time left.
  - No nudge comes during it.
- **Follow-through:** a card in Me → Progress, covering 8 weeks.
  - For each week: planned, done on the day, done later, moved, still open; a bar per
    week; and the open Actions moved 3+ times.
  - Counts only, keeping "counts and gaps, never a score".
  - Moves are now counted on the Action (`moveCount`).
- **Nudges, only when slipping:** up to three a day (late morning, mid-afternoon, early
  evening), each only with a reason. Claude writes each from the day's facts: kind and
  specific, never "failed", "late", "missed" or "behind" (a harsh line is replaced). They
  are on by default and can be switched off in Settings → Reminders.

### 2026-11-25 — Food added in Ledger goes to aCcountable (Shaun's answers: both recommendations)

- **On aCcountable's days:** an **Add food** line under its read-only diary. The entry
  shows as "sending" until aCcountable's diary includes it.
- **On Ledger's own days:** new diary lines go across as they're added.
- **Only additions are sent.** Edits and deletions are made in aCcountable.
- **For aCcountable:** the outbound day has a new `diaryAdded` list (`docs/ACCOUNTABLE_SYNC.md`);
  aCcountable must log those entries.
- Server tests: 53.

### 2026-11-25 — "ledger: …" in Teams adds an Action (Shaun's answers: all four recommendations)

- **Where:** any Teams chat. Only Shaun's own messages that start "ledger:" or "send to
  ledger:" count. A bare "ledger" as a reply takes the message replied to.
- **What it makes:** an S&J Action on Today, or on the day named at the end ("Friday",
  "tomorrow").
- **Confirmation:** a Ledger push notification, "Added to Ledger".
- **How:** a two-minute server job (`onTeamsCaptureTick`) using the existing Microsoft 365
  connection and `Chat.Read`. No Teams app or admin approval is needed.
- **One exception to "names only":** the line he sent, or the message he replied to,
  becomes the Action's title (`docs/MICROSOFT_365.md`).

### 2026-11-23 — aCcountable decides the day's carbs (Shaun: "I want accountable to determine the type of carbs")

- aCcountable sends `carbLevel` (fasting, low, normal or high) with its day, and Ledger
  sets the day's Nutrition Plan from it.
- **Superseded the same day (Shaun's answer: "only TBD days"):** Nutrition Plan has a
  **"TBD by aCcountable"** option. aCcountable decides only on those days, or ones left
  Not set, and the option then reads "aCcountable: High Carb". A level Shaun picks
  himself stands. Server tests 44.
- **Not live yet:**
  - aCcountable must start sending `carbLevel`; it's in `docs/ACCOUNTABLE_SYNC.md` for
    the aCcountable session.
  - Firebase needs a redeploy for the server half.

### 2026-11-23 — Two-way sync with aCcountable (Shaun's answers: build it, all four recommendations)

The request came from the aCcountable session, at Shaun's request; Shaun confirmed it here.
The contract is aCcountable's `docs/ledger-sync.md`; Ledger's side is
`docs/ACCOUNTABLE_SYNC.md`.

- **What syncs:**
  - planned training and its times, both ways;
  - weight, both ways;
  - aCcountable's meals (time, foods, kcal) into Ledger;
  - meals ticked in Ledger back to aCcountable;
  - the day's food from aCcountable.
- **Two sessions of one type** (a run and a walk) are both kept
  (`trainingDetails[type].syncSessions`) and both shown.
- **aCcountable fills the food.** It shows read-only in Nutrition; the day rating and
  checks stay Ledger's. A diary typed in Ledger first is kept aside.
- **aCcountable's meals lead** on a day it plans. Ticking one doesn't write Ledger's
  diary.
- **Signing and storage:**
  - Signed both ways (HMAC over the timestamp and raw body, within five minutes).
  - The secret lives only in Secret Manager (`ACCOUNTABLE_SYNC_SECRET`).
  - The bookkeeping is in `ledger_sync`, which is server only.
  - Nothing aCcountable sends is stored with `<` or `>`.
- **Fixed on the way:** the nutrition form saved only the fields it shows, which dropped
  the meal-to-diary links (`planMealLines`) and would have dropped aCcountable's food. It
  now keeps both.

### 2026-11-22 — Native feel (Shaun: "feel like a polished native iOS app rather than a web form")

This settles four of `docs/DESIGN_SYSTEM.md`'s open items (5, 11, 13 in part, 14) at
Shaun's direction. Phone layout unchanged: before and after at 390px are pixel-identical.

- **No browser dialogs.** The 27 `confirm()` calls are now an in-app sheet over whatever
  is open (`askConfirm`, `cfOk`). The action is named on a filled button, red when
  destructive. Cancel, Escape and a tap outside all answer no.
  - The "keep this cardio type?" question now comes after the save, never in its way.
- **Pills for short choices.** `data-pills` on a select shows its options as one-tap
  pills, with the select still holding the value. Used for:
  - padel session type;
  - cardio type and unit (the unit now sits on its own row);
  - disruption reason;
  - a conversation's channel.
  - Longer lists (category, duration, goals) keep Ledger's bottom-sheet picker, which
    already replaced every native dropdown.
- **Motion:**
  - Controls scale under the thumb; rows highlight.
  - Revealed fields and folds ease in.
  - A closing sheet slides away.
  - All of it is off under reduced motion.
- **Mobile polish:**
  - On touch screens every field is at least 16px, so iOS never zooms in.
  - Buttons and rows can't be text-selected or long-press-called-out.
  - Small controls take a 44pt touch area without changing their look.
- **Skeletons** replace the six "Loading…" texts.
- **Optimistic updates** were already the pattern: Firestore's local cache shows a write
  at once. What still waits, by design: password, sign-in and Comms quick capture's
  per-row result.

### 2026-11-18 — Strength: weight before reps; each exercise's history in the sheet (Shaun)

- **Weight before reps.** A set now reads Weight, then Reps. Adding a set or opening Sets
  puts the cursor in Weight. Saved records are unchanged.
- **History under each exercise:**
  - The first line is "Last time · Sat 14 Nov" with that day's sets, e.g. "22.5 kg × 10 ·
    25 kg × 10".
  - Tapping it opens the best set ever, then up to seven earlier sessions.
  - Names are matched as Ledger already matches them, aliases included.
  - The session being edited is left out, and so is any session after its date.

### 2026-11-18 — The Action sheet leads with Status and when (Shaun: "I have to scroll to mark a task as done")

- **New order:**
  1. Title.
  2. **Status**.
  3. **Scheduled for**, then Time and Duration, then Remind me.
  4. The added and created notes.
  5. Checklists, then Category, S&J and the rest.
- **Save stays pinned to the foot of the screen**, so Done then Save needs no scroll.
  Focus, Pin and Delete sit above it.
- A new Action has no Status; it starts with the date (when asked for) and the time.

### 2026-11-18 — Smith & Johnson gets its own tab (Shaun's answers: all four recommendations)

- **A sixth tab, "S&J"** ("Smith & Johnson" on wide screens), between Comms and Home.
  Comms stays whole-life.
- **Just Shaun.** The team are people he tracks, never users. "Not a team product" holds.
- **S&J Actions are ordinary Actions** marked `sj: true`, with optional `clientId` and
  `teamId`. They show on Today on their day, with the client and "with Kaz" on the row.
  - The Action sheet has a Smith & Johnson Yes/No, then Client and With. Both pickers can
    add someone new.
  - The fields are written only once an Action is marked; other Actions are untouched.
- **The tab:** three tiles (today, overdue, waiting), then Today, Overdue, Waiting on
  others, Coming up, Comms (business conversations; needs-a-reply first), Clients and Team.
  Waiting Actions sit only under Waiting.
- **A page per client and per team member:** open Actions, linked conversations, notes,
  "+ Action for/with them". "Edit details" renames them or archives them.
  - This is a light CRM by Shaun's choice: no pipeline, billing or contacts.
    `docs/PRODUCT.md`'s "not a CRM" now says so.
- **Data:**
  - Clients and the team are in `ledger_sj/{id}`:
    `{ kind: 'client' | 'team', name, detail, notes, status }`, owner-only.
  - A conversation links to one of them by `sjId`.
- **Needs a Firebase deploy** (rules) before clients and the team can be saved in
  production. Until then the app says "S&J isn't set up on the server yet".

### 2026-11-15 — Checklists inside an Action; skip Morning Prime for a day (Shaun, while packing for the UK)

- **Checklist on an Action** ("allow me to have checklist/subtasks within a task"). The items
  live on the Action's own record (`checklist: [{id, text, done, doneAt}]`, owner-only like the
  Action; up to 100 items of 200 characters). They are not subtasks: no dates, owners or
  statuses of their own.
  - In the sheet: "+ Add a checklist" under the title; paste a list, one per line. Tick,
    tap to rename (emptied, or Remove, takes it off), drag to reorder. Ticked items fold into
    "Ticked · N", with "Untick all".
  - Each change is written at once. Save writes the list as ticked, never as the sheet opened.
  - Today's row shows "2 of 5 items", as for a Home request's checklist.
  - Not shown on a request's Action (its request's list shows) or on the Replies Action.
- **Skip Morning Prime today** ("allow me to just skip the entire thing"). One button closes
  Prime for the day: the open steps are skipped, `completedAt` and `skippedDay` are set.
  - The reminder goes quiet (it reads `completedAt`; no deploy needed).
  - The head reads "Skipped today"; Undo puts back only what the skip did.
  - A skipped day is closed but **not a primed day**: the Sunday review doesn't count it.

### 2026-11-14 — Offline: a copy of the data on the device, and an app that opens offline (Shaun: "build both")

- **The data:** Firestore keeps what's been read in the device's storage.
  - Ledger opens with the data offline.
  - Changes made offline wait (even through closing the app) and are sent when the
    connection returns.
  - It's wiped at sign-out, so a signed-out device holds nobody's data.
- **The app:**
  - The service worker now stores Ledger's own files and the pinned Firebase SDK.
  - The page comes from the network first and the stored copy only when offline or slow,
    so builds aren't held back.
  - Its own "You're offline" page shows only before anything is stored.
- **iPhone:**
  - `WKAppBoundDomains` (`ledger.sgj.luxe` and the Firebase sign-in domain) and
    `limitsNavigationsToAppBoundDomains` let the app's web view run the worker.
  - It needs the next TestFlight build (Xcode Cloud builds it from this push).
  - **Android** keeps no worker for now, as before.
- **Unchanged limit:** the same thing edited on two devices while offline keeps whichever
  change syncs last.
- **For future listeners:** with the device copy, a listener that waits for the server's
  word (`fromCache` false) never hears it when the server agrees with the cache. Use
  `liveSnapshot` (or `confirmedSnapshot`), which asks for metadata changes. Without it,
  republishing to Abi stalled (caught by partner-sharing §12).
- **Presets writes tightened** (two devices racing on a new account lost the Claude link in
  settings-sync):
  - the default presets are created in a transaction, and only if still missing;
  - "starter goals added" writes only its flag (merge).
  - Other settings still save the whole presets document, as before.
- **Docs:** `docs/NATIVE_MIGRATION.md` §8 "As built", `docs/SECURITY.md`.

### 2026-11-14 — Goals can be deleted; an offline start no longer resets presets or re-adds goals

- **Delete goal** (Shaun asked: duplicates could only be dropped). This updates "goals are
  never deleted" (2026-10-31).
  - Edit goal → Delete goal, tapped twice.
  - It's for a duplicate or a mistake. Closing a goal is still achieved or dropped.
  - Actions, outcomes and quarter reviews that named it keep their own records. Its 90-day
    goals stand on their own.
- **The duplicates' cause (a bug, fixed):** opening the app while Firestore was out of reach.
  - **Starter goals:** the empty cache was taken for "no goals", so the two starter goals were
    added again. They synced as duplicates once back online.
  - **Presets:** the missing presets document was taken for "no presets", so the defaults were
    written over Shaun's: sweep channels, routines, target weight, the week start, the
    training target and the Claude link. This is likely why his sweep channels reset before.
  - **Now:** presets are created, and starter goals added, only when the server says there are
    none. The starter goals have fixed ids (`seed-weight`, `seed-money`).
  - `tests/e2e/offline-start.test.js` fails on the old code and passes now.

### 2026-11-13 — Me: where each goal stands (Shaun: "do 1–4" of the Me audit)

- **Records count:**
  - A goal linked to weight charts its weigh-ins against the target weight.
  - Effort by week counts the training sessions or on-track food days a goal (or a 90-day
    goal under it) is linked to, beside its Actions.
- **Time:** every goal shows its period's movement and the time left, e.g. "Q4: 0 → 8 leads ·
  Week 7 of 13 · 7 weeks left".
- **Rows:** "N linked actions completed this month" is replaced by this week's outcome for the
  goal, or when it last got time ("No time on it for 12 days").
- **Progress** opens with **Your goals**: every active goal, with a small chart. This replaces
  "Towards your focus", which only showed goals linked to records.
- Counts and dates only, as decided on 2026-09-29. `docs/GOALS_AND_REVIEW.md` §12.
- **Not done (audit items 5–10):**
  - the target weight and the Calendar's training target duplicate goals;
  - year goals don't list their quarters;
  - Active focus;
  - empty cards on Progress;
  - Settings' home;
  - a year in review.

### 2026-11-12 — PDFs on Actions (Shaun: "small files, like a pdf")

- **What:** a saved Action's sheet has **Files**: Add a PDF, up to 5, up to 5 MB each.
  - A tap opens Ledger's own viewer, every page drawn, with Delete (tap twice). The browser
    also gets Download; the apps don't.
  - Other file types are refused with a message.
- **Where they live:** inside the Action, like its photos: `ledger_commitments/{id}/files/{file}`
  holds `{ name, size, mediaType, parts, byUid, createdAt }`, and the bytes go in
  `parts/{n}` as base64, under 700,000 characters each (a Firestore document holds 1 MiB).
  - The parts are written first, so a file is only listed once it's whole.
  - Owner-only through the existing Actions rule, so there was nothing to deploy. Firebase
    Storage wasn't needed for files this small.
- **The viewer:** pdf.js 4.10.38 (legacy build), hosted in `vendor/pdfjs/` rather than taken
  from a CDN, loaded only when a PDF is opened, with eval turned off.
- **Device check (Shaun):** open a PDF in the iPhone app. It's verified in Chromium only.

### 2026-11-12 — Morning Prime: a step for later (Shaun's answers)

- **Why:** Prime is often done in two halves, some before the school run and the rest after
  the gym or coworking. He wants to close it rather than leave it lingering.
- **Both ways in:**
  - **Later** beside Skip on each open step (the toggle reads "Skip a step, or do it later");
  - **Finish the rest later** under Save, which sends every step still open and closes Prime.
- **One Action per step**, today: "Prime · Comms sweep" (Communicate), others Personal.
  - Tapping it on Today or in Flow opens the step itself (the sweep, the meals, the plan).
    Its sheet, from Plan, has "Open …".
  - Ticking the Action marks the step done on Prime. Doing the step itself ticks the Action.
  - Undo on the step removes the Action.
- **Counting:** Prime reads "Completed 07:40 · 2 later". It counts as done, so the Morning
  Prime reminder stays quiet and the Sunday review counts the day as primed. Each step
  counts as done only once its Action is.
- **Data:**
  - `morningPrime.later.{item id} = { at, actionId }` on the day's plan;
  - the Action: id `prime-{date}-{item id}`, `sourceType: 'prime'`, `primeDate`,
    `primeSection` and `primeItem`.
  - No rules change.

### 2026-11-11 — Me → Goals rebuilt; the quarter review (Shaun: "this can go, flesh out the goals section")

- **Progress Identity removed:** XP, levels, avatars and the streak card, and `avatars/`.
- **"This week" at the top of Goals:** the goal line, the week's outcomes (N of M done, a tap
  to Plan), and the Friday and Sunday reviews (done, due, or not yet; each opens its review).
  The quarter review joins them when it's due.
- **Each goal has its own page** (a tap on it):
  - why it matters;
  - its 90-day goals, or the year goal it's part of;
  - **the measure over time**: a line with a dashed target, counts and the gap only;
  - **effort by week**: Actions done for it in each of the last 8 weeks;
  - **its history**: each week's outcomes and how they ended, what that week's review
    said, and the quarter reviews' decisions.
  Edit goal sits at its foot and comes back to the page.
- **The quarter review (phase 3):**
  - Each 90-day goal: achieved, carry over or drop. In Q4, the year's goals too: achieved,
    carry into next year, or drop.
  - Then next quarter's goals, set inline under each year goal. Notes optional.
  - Prompted from the quarter's last 7 days: a Today card (and a chip on Goals), until it's
    closed; for two weeks into the next quarter if goals were left open.
  - A notification at 18:00 on the quarter's last Sunday. It's on by default and set in
    Settings → Reminders, and stays quiet once the quarter is closed.
- **Data:** a new owner-only `ledger_quarters/{2026-Q4}`
  (`{ at, goals: [{ id, title, horizon, area, result }], notes, draft }`).
  - Carrying a goal over moves its `period` forward and adds `carriedFrom`, so its measure
    and history stay one record.
  - Achieved and dropped set `status` and `closedAt`, as before.
- **Not yet:** the monthly trend check.
- **Needs deploying:** rules (`ledger_quarters`) and functions (the quarter prompt).

### 2026-11-11 — Goals phase 2: the weekly reviews and the goal line (Shaun: "build them")

- **Built as agreed on 2026-10-31** (`docs/GOALS_AND_REVIEW.md` §5, §8; as built in §10):
  - **The reviews:** Friday (business) and Sunday (personal). Each shows the evidence,
    marks the outcomes, takes the measures, and holds his review: five short texts,
    approved onto `ledger_weeks`.
  - **Claude:** can draft it with `propose_review`, for him to edit.
  - **Prompting:** a Today card, and a notification at Friday 15:00 and Sunday 17:00 (on by
    default, in Settings → Reminders, quiet once approved).
  - **Sunday** ends with "Plan next week".
- **New: the goal line.** "8 of 14 Actions this week move a goal · No time yet: Pipeline",
  on Plan → Outcomes, in the Wind-down and in each review. Counts only, as decided on
  2026-09-29.
- **Not yet:** phase 3 (the quarter review, the monthly trend, a measures chart).
- **Needs deploying:** functions (`propose_review`, the review prompts).

### 2026-11-11 — Comms sweep: Outlook & Teams pull (Shaun chose it over a screenshot sweep)

- **Microsoft 365 only:** Email - S&J and Teams - S&J. WhatsApp, Instagram and LinkedIn
  can't be read by any app. Gmail is left out: a personal Gmail connection lasts 7 days
  without Google's security review.
- **The button:** **Check Outlook & Teams** in the sweep. It adds names only, under the
  channels he picks in Comms sweep channels (`presets.sweepSources`); each name carries a
  `src` key so the same message never adds it twice.
- **"Waiting"** = Focused mail with no later reply from him in that conversation, or a
  Teams chat whose last message is someone else's. It looks back to the previous check: two
  days the first time, never more than seven.
- **Security:** PKCE public client, so there's no secret. The refresh token lives only in
  `ledger_connections` (no client access); only the owner can connect, check or disconnect.
  Setup is in `docs/MICROSOFT_365.md`: Azure app registration, then the `MS_CLIENT_ID`
  variable, then a deploy.

### 2026-11-11 — Reminders: daily ones and per Action (Shaun's answers)

- **Daily** (Settings → Reminders, `ledger_meta/reminders`): Morning Prime, Evening
  Wind-down and the Comms sweep, plus his own text reminders. Each has a time, days and an
  on/off switch; the built-in ones start off. Prime, Wind-down and the sweep **stay quiet
  once done that day**: Prime completed, the day reviewed, swept. His own always fire.
- **Per Action:** a **Remind me** time on its day, with "At its time", "10 min before" and
  "No reminder" shortcuts (`remindAt`). Quiet once the Action is done. Moving the Action
  moves the reminder; a new time re-arms it. The row shows "Reminder 14:50".
- **Delivery:** `functions/remind.js`, every minute, in the timezone saved with the
  reminders. Any device in a different timezone updates it, so travel follows him. Each
  reminder is claimed once as a push event and delivered up to 10 minutes late. It goes
  only to the one owner, through the existing engine (web and the apps). A tap opens
  Morning Prime, the Wind-down, the sweep or the Action (`?open=`, `?openAction=`).
- **Needs deploying:** functions, plus the new index (ledger_commitments: date, remindAt).

### 2026-11-09 — Morning Prime's Plan follows the Day Plan's order (Shaun asked)

- Plan steps now run as the Day Plan reads:
  1. One-line intention (Direction)
  2. Choose key tasks (Actions)
  3. Plan main meals, then Review today's plan (Health & fitness)
  4. Comms sweep, which only Prime covers, last
- The intention's text box sits directly under its own step, wherever that step is. It used
  to sit after the whole list, below Comms sweep.
- A saved routine still in the old default order takes the new one when read. An order Shaun
  arranged himself is left alone.

### 2026-11-09 — Mind Dump, and the Today widget's Quick add (Shaun asked)

- New Action category **Mind Dump** (`mind`): first in the list, purple (`--hiit`), with a
  thought-bubble icon. **Quick add opens on Mind Dump.** Other ways of adding an Action keep
  their own defaults. Ask Claude accepts `mind` too (needs a functions deploy).
- **Today widget:** "0 of 4 · done" and the bar are replaced by "**N left**" and a **Quick
  add** button, which opens Quick add for today (`?add=capture`). The snapshot gains
  optional `left`. Same change on Android. Both phones need a new app build
  (`docs/NATIVE_MIGRATION.md` §12f).

### 2026-11-07 — Review/Catch-up: a Journal inside Overall day (Shaun asked)

- The separate Notes block is gone. Its text box is now **Journal**, a sub-section of Overall
  day under the verdict: "A few lines on how it went", a bigger box, and four prompt chips
  (Went well · Got in the way · Grateful for · For tomorrow). Each chip starts a line
  ("Went well: ") at the end and leaves the cursor there.
- Same data: `ledger_day_status.notes`. No new field, and nothing is required to close the
  day.

### 2026-11-06 — Training: Save and finish later (Shaun asked)

- Every training log sheet (Strength, Padel, Cardio, HIIT, Yoga) on today or an earlier day
  offers **Save and finish later** next to Log activity. It replaces "Save to plan" there;
  ahead of the day it is still Save to plan. A session that wasn't planned joins that day's
  plan.
- The plan entry gets `inProgress` and `startedAt`, and keeps what only a log holds
  (bodyweight; a match's result and sets). Today and Flow say "In progress", and the sheet's
  badge reads In progress. **Log activity** records the session and clears the mark. Nothing
  counts as done until then.

### 2026-11-06 — Strength: each set its own line (Shaun's answer)

- An exercise's sets are logged one per line: reps and weight per set, one unit for the
  exercise. **+ Add set** copies the last set. The rows are labelled Set · Reps · Weight.
- Stored as `setList: [{ reps, value }]` on the exercise. `sets`, `reps` and `value` stay
  as a summary (the count, the reps when every set shares them, the heaviest weight), so
  older readers still work. Old records, and Ask Claude's logs, read as that many
  identical sets. `exSummary` writes "3×12 · 20 kg", or "12 @ 20 · 10 @ 22.5 · 8 @ 25 kg"
  when the sets differ. Ask Claude reads each set as `per_set`.

### 2026-11-06 — Flow: choose several and move them together (Shaun asked; design by Claude Code)

Shaun asked for multi-select in Flow so a batch can be moved after an event. No design
questions were asked; these are Claude Code's calls, open to change:
- **Select** under Flow's heading (shown when two or more things can be chosen). Only
  unfinished, untimed Actions and training can be chosen. Timed items and sprints are
  where the chosen ones go, not things to choose.
- Tap a row to choose it. Each timed item or sprint shows **After this**. A floating bar
  offers **Move after…** (the start of the day, then every other step, timed ones first)
  and **Tomorrow** (Actions only; done ones and the Replies Action stay). Holding one
  chosen row drags the whole group, which stays in its own order.
- The choice is per screen and never saved. Changing tab or mode ends it. Moves go
  through `saveDayFlow`, as a drag does.

### 2026-11-06 — Replies in Comms, as an Action, and per name (Shaun's answers)
- **One "Replies" Action** stands for the day's list (id `sweep-<date>`, `sourceType: 'sweep'`,
  Communicate), so it has a place in Overview and Flow (time, order, key task, Focus). The app
  keeps it: made with the first name, an open one moved on to today with what's left, done
  when everyone is replied to, open again when a name is added. Ticking it off marks everyone
  replied. Its sheet holds the list. It replaces Today's separate Replies card.
- **Comms:** the Replies list itself sits at the top (collapsible, by channel), with a channel
  picker and a name field to add there and then, the Focus button (focus on Replies) and the
  sweep (+).
- **Each name** (tap it): Star (starred first in its channel; the Action shows ★ n), Make an
  Action ("Reply to James (WhatsApp Business)", off the list), Move to Comms (a conversation,
  Needs me, on its channel, Business or Personal from the channel's name; off the list), Keep
  in touch (People, every 2 weeks; it stays on the list), Remove.

### 2026-11-04 — The daily comms sweep (Shaun's answers)
- A **Comms sweep** step in Morning Prime's Plan routine opens the sweep: his channels as
  chips (Settings → Comms sweep channels; WhatsApp, Email, Text, LinkedIn, Instagram,
  Voicemail to start), tap one and write the names, or "Name — channel". Done sweeping ticks
  the step.
- The names are a **checklist on the day's plan** (`ledger_plans/<date>.sweep`), never
  conversations, so Communications stays uncluttered. They show on Today as a **Replies** card
  and as one line at the top of Comms (a line, not a filter tab: a sixth tab didn't fit a
  phone).
- **Not replied to carries forward** (up to 14 days, marked "from Tue") until ticked or removed.
- Recurring Actions for himself in general: later, as their own feature (Issue #21).
- **By channel** (later the same day, Shaun): choose a channel and jot names, Return after
  each; the list (sweep and Today's card) is grouped by channel in his order, each chip shows
  its count. WhatsApp starts as two channels, Personal and Business.

### 2026-11-03 — Android gets the iPhone's widgets and focus countdown (Shaun)
- Today, Focus and Flow widgets, the focus timer counting down in the notification shade (a
  Live Update on Android 16), and keep-awake for the full-screen focus. Same plugin and
  snapshot as iOS; native Java with RemoteViews, no new libraries
  (`docs/NATIVE_MIGRATION.md` §12e). Per-widget options are iOS-only for now.

### 2026-11-03 — Ask Claude: Shaun's tools go without strict (fix)
- Shaun's Ask Claude failed on every request since phase 2 ("Claude could not be reached"):
  his 32–42 strict tools were over the API's limits for strict tool use (20 tools, 16 union
  parameters per request). Sets over the limits are now sent without `strict`; the server
  checks every input itself. Abi's Home set is within them and stays strict. A functions test
  now holds every request to the limits (`docs/CLAUDE_ASSISTANT.md` §13).

### 2026-11-03 — Home's top: pinned lists; headings collapse on scroll (Shaun's answers)
- **Standing lists:** a Home list that never finishes (Food shopping, the week's food plan):
  shared with everyone at Home; Shaun or Abi make and pin them; anyone ticks and adds; what's
  ticked is cleared in one tap. Stored as a Home request, kind `list` (id `L…`), so checklists,
  photos, "tell me when ticked" and Claude's list tools all work on it. Only its maker removes
  it (Firestore's expression limit on request updates ruled out "any admin").
- **Pinned at the top of Home:** the pinned lists and each person's daily tasks, as cards with
  what's still on them. Unpinned lists sit under **Lists**, further down.
- **The three count tiles became one slim row of chips** (For me · Others · Overdue, the last
  only when something is) beside Add.
- **Headings, every tab (phones):** the large heading scrolls away with the page and a slim
  frosted bar with the small title (and Plan's / Today's arrows) fades in; tap it to go back
  to the top. Nothing changes size in the flow (UX_PLAYBOOK §11). Wider screens unchanged.

### 2026-11-02 — Keep in touch (Shaun's answers)
- **A list of people**, separate from conversations: each has a rhythm and links to their
  conversations. Not a CRM: name, rhythm, category, a note.
- **Last spoke** comes from the conversations' movement (a call, message or meeting) and a
  one-tap **Spoke today**; a note or a state change doesn't count.
- **Where:** a People filter in Comms, and one line on Today ("2 to check in with"). Paused
  people are never due. No push yet.

### 2026-11-01 — One review screen; Wind-down is two checks (Shaun)
- **One review screen** (Catch-up's sheet) for any day, opened from three places: Catch-up
  the next morning, Wind-down that evening ("Review today"), and Review day on a past day.
  The old one-at-a-time Review day sheet is gone.
- **Open Actions are ticked or moved there:** Done, the next day, another day, or all at
  once. The next day is tomorrow for today's review and today for a past day's.
- **Wind-down:** Review today, Plan tomorrow, then the partner check-in and custom items.
  Food, day status and gluten moved into the review screen (its nutrition and exposure
  cards); "Review tomorrow" became the Plan tomorrow check. Supersedes Wind-down's own
  "Close the day": the review screen closes it.

### 2026-11-01 — Ask Claude: "here's what I did" checks first; certain ticks save at once (Shaun)
- Claude reads the day before writing; the server, not Claude, refuses or holds duplicates
  (food already in the diary, the same weight, a second session of the same type).
- **Ticking off an Action saves at once only when Ledger can verify it:** his message names
  every main word of its title, no other open Action that day matches as well, it is
  today or earlier, and it isn't from a request, a challenge or a conversation. Otherwise
  it waits for review.
- Corrections and removals of health logs are possible, and always wait for review.
- See `docs/CLAUDE_ASSISTANT.md` §13.

### 2026-11-01 — Ask Claude phase 2: logging, and the rest of Ledger (Shaun)
- **New logs go straight in, with Undo** (training, weight, steps, food, goal numbers,
  notes, intentions, a conversation's movement, Life Context). Supersedes "nothing changes
  until he applies it" for logs that only add. Replacing or removing anything, and
  anything reaching Home, still waits for review.
- **Food is logged as written,** into the day's diary. Claude never estimates calories or
  nutrients.
- **"What's missing?"** covers health, goals and the week, and Actions and Comms. The
  server works it out from the records, and it names what is not recorded, never "missed".
- Shaun's Ask Claude now reaches his Home too, as the admin he is.
- See `docs/CLAUDE_ASSISTANT.md` §13.

### 2026-10-31 — Goals and the week, phase 1 built (`docs/GOALS_AND_REVIEW.md` §9)
- Goals stay in `ledger_priorities`, so every existing `priorityId` link holds. A priority
  from before reads as a year goal for this year; Ledger asks its area once.
- **Goals are never deleted:** achieved or dropped, kept and reopenable.
- **One measure per goal:** none, a number (start, target, values), or Ledger records.
  Shown as counts and the gap, never a percentage (2026-09-29 stands).
- **A week is one record,** `ledger_weeks/{week start}`, owner-only like the plan.
  Outcomes carry a result (open, done, partly, not); phase 2's review will set it, and it
  can be set by hand now.
- **Moves** on an Action is one tap of an open outcome of its week. Removing an outcome
  unlinks its actions; they stay.
- Me → Focus is now **Me → Goals**; user-facing "priority" wording became "goal".

### 2026-10-31 — Next direction: goals, weekly planning and review (Shaun)
- **Not ad-hoc polish:** that happens as the app is used. Next is closing the Review →
  Adjust loop and tying planning to personal and business goals.
- **Shaun's answers:** year → 90-day → weekly outcomes; a Friday review (business) and a
  Sunday review (personal); Claude drafts the review and proposes next week, and he
  approves; number measures he updates himself.
- **Approved, with answers (§8):**
  - a Today card plus one notification for each review. This supersedes "no
    scheduled-reminder engine", for these two reviews only;
  - unlinked Actions take their area from their category;
  - calendar quarters;
  - existing priorities carry over as year goals.
- Phase 1 (goals and the week) is next. See `docs/GOALS_AND_REVIEW.md`.

### 2026-10-30 — Ask Claude at Home for Abi (Shaun; supersedes "owner only" in part)
- Home admins who aren't the owner (Abi) get Ask Claude **at Home**: "Plan" on her Home.
- **Scope:** everything at Home (daily tasks, repeating tasks, requests, checklists) and what
  Shaun already shares with her. Never his private Ledger.
- Proposals are applied by her own Ledger, as her, under Home's rules. 50 requests a day.
- See `docs/CLAUDE_ASSISTANT.md` §12.

### 2026-10-30 — Daily tasks at Home (Shaun's answers)
- **One list per person per day** (`D{uid}{YYYYMMDD}`, kind `daily`), in its own Home
  section, never among the requests. Abi adding to a day, and tasks moved on, land in the
  same list.
- **Who:** anyone an admin switches it on for (Magda first). Abi, Shaun and the person add
  tasks; only admins set repeating tasks.
- **Unfinished tasks carry over automatically overnight**; the person can still move them
  on by hand in the afternoon.
- **Repeating tasks** (every day, or chosen weekdays) are added each morning by the server.
- **One morning message** at a time an admin chooses (or off).
- Someone else adding to today's list notifies the person.
- See `docs/HOME_DAILY.md`.

### 2026-10-29 — Photos, checklist stars, moving items on, + menu (Shaun's answers)
- **Photos** on Actions and Home requests: phone-quality (about 1,600px JPEG), up to 4,
  stored in Firestore inside the record they belong to, so they follow its rules. No new
  service (Firebase Storage was offered and not chosen).
- **Ask Claude takes a photo** with the message; the photo is never kept.
- **A star** on a checklist item marks priority; starred items sit first.
- **Moving items on:** "Move what's left to tomorrow" on a list, plus "Move to tomorrow"
  or "Another day" on each item. Not automatic overnight.
- **Status** is larger: an Action's five states as coloured buttons; a request's status
  as a coloured badge.
- **The + menu** offers Ask Claude, Focus timer (how long, then one of today's or something
  new), Quick log and Quick add. The Inbox folds.
- See `docs/HOUSEHOLD_DESIGN.md` (2026-10-29) and `docs/CLAUDE_ASSISTANT.md` §11.

### 2026-10-29 — The focus timer full screen, and on the Lock Screen (Shaun: "Both")
- **Full screen in Ledger:** the timer button opens it once a timer runs, and so does
  choosing a length. It shows the focus, a ring and the time left, with Done, +5 min and
  Stop, and keeps the screen on while open.
- **A Live Activity on the iPhone:** the countdown on the Lock Screen and in the Dynamic
  Island, with Ledger closed. It says "Time's up" when the timer ends.
  - It supersedes "a Live Activity was offered and not chosen" (2026-10-28).
  - The open app starts, updates and ends it; nothing on the server.
- See `docs/NATIVE_MIGRATION.md` §12b (2026-10-29).

### 2026-10-29 — iPhone builds come from Xcode Cloud (Shaun)
- **Xcode Cloud** builds the iPhone app from `main` and sends it to TestFlight.
  - It starts by itself when `native/` changes; website changes need no build.
  - Shaun installs builds from TestFlight; a build lasts 90 days, so there is no more
    reinstalling every 7 days from Xcode.
  - Shaun preferred it to GitHub Actions, which needs more setup.
- See `docs/NATIVE_MIGRATION.md` §12d.

### 2026-10-28 — Admins tick off others' requests; tap a title to edit (Shaun)
- **Ticking off:** you and Abi may mark done, or reopen, a request someone else is doing
  (e.g. Abi → Magda). The person it was for is told.
  - This **supersedes** "an admin does not change someone else's work" for done and
    reopen only. Starting, planning and "Can't do" stay the assignee's.
  - It never applies to a request on someone's day as a private Action.
- **Editing:** a request's or ongoing task's title opens its edit when tapped. On the
  request sheet, who sees it and Delete now come before the Updates.
- **Rules:** `homeReqUpdate` is at Firestore's 1,000-expression limit (see
  `docs/HOUSEHOLD_DESIGN.md`).

### 2026-10-28 — Focus on training, a focus timer, and Food Plan order (Shaun's answers)
- **Food Plan:**
  - meals are dragged into order;
  - a meal's sheet has **Delete meal**, with Undo;
  - an eaten meal stays in the food diary.
- **Training in Focus:**
  - today's session ("Strength") can be the Current Focus, from the session's sheet
    ("Set as current focus") or the focus picker;
  - so can each of its exercises, from the picker;
  - Done on an exercise moves to the next one, then the session;
  - Done on the session opens its log, and logging ends the focus.
- **Focus timer:** optional, chosen on the Focus card (10–90 min).
  - It is stored on the focus, so every device counts down the same timer.
  - A new focus starts with none; moving to the next exercise keeps it.
  - The open app says "Time's up" (with +5 min).
  - The iPhone and Android apps alert through a notification scheduled on the phone
    (build 5).
  - The iOS Focus widget counts down.
  - A live Lock Screen countdown (Live Activity) was offered and not chosen.

### 2026-10-28 — Home: admins edit any checklist; private "tell me when ticked / done" (Shaun)
- **Admins edit any checklist:** you and Abi may tick, add and reorder any request's
  checklist.
  - This **supersedes** "an admin following Home sees the list but cannot tick, add or
    reorder" (2026-10-22).
  - It matches admins correcting any open request.
- **Watching:**
  - a bell on each checklist item, and "Tell me when it's done" on any request;
  - each wish is private to the person who set it (`ledger_home_watches`), so they are
    independent;
  - the person doing it never gets the controls or the notification.
- See `docs/HOUSEHOLD_DESIGN.md`.

### 2026-10-27 — Colours, and Today on cards (Shaun's answers)
- **Colours:** Settings → Appearance has a **Colour** choice beside Light / Dark / System.
  - The choices are Ledger (gold, with Parchment in light), Ocean (with Sky in light) and
    Plum (with Coral in light).
  - It is stored per device in `ledger_palette`; Ledger stays the default.
  - Only page, surface, text, hairline and accent tokens change. Category and status
    colours keep their meaning.
  - Forest and Sage were offered and not chosen.
  - **Playbook note:** §24 warns against "overly colourful". Each colour keeps one
    accent, so it stays within §16.
- **Today on cards:** each Today section sits on its own card, in every colour and mode.
  - This **supersedes** "text-first; no cards" (2026-10-09) for Today only.
  - Day notes, Quick log and Recorded activity share one card.
  - On phones the cards reach 16px from the screen edge.
- See `docs/DESIGN_SYSTEM.md` §1.

### 2026-10-27 — Home: pass to yourself; updates and "Waiting on" for ongoing tasks (Shaun's answers)
- **Pass it on** offers **Me** to whoever asked. This is the only way a request goes back
  to its asker; the rule allows it only when the asker takes it on themselves.
- **Ongoing tasks have Updates:**
  - admins and anyone with a step post them;
  - everyone who can see the task reads them;
  - everyone on the task hears them; admins not on it hear only if they follow Home.
- **"Waiting on"** lives on the ongoing task, not on its steps. It holds who, since when,
  and an optional chase date.
  - Admins set it and clear it ("They replied").
  - On the chase date the task shows in Home's Today for admins, and Shaun can put
    "Chase …" on his day.
- See `docs/HOME_ONGOING.md` §8.

### 2026-10-27 — Claude in Ledger phase 1: how it is built
- **The + button** is on every tab and offers **Ask Claude** and **Quick add**. Quick add
  is the existing Quick add sheet's own name; the design said "Quick capture".
  - It tucks away while scrolling down or typing, and comes back on scrolling up.
  - Every phone screen has room at its foot, so the last row scrolls clear of it.
  - Signed out, or as a partner, the + goes straight to Quick add.
- **The endpoint:** one HTTPS function, `assistant`.
  - The caller must have a Firebase ID token with the owner role.
  - Only Ledger's own pages may call it.
  - Limits: 200 requests a day.
  - The Anthropic key is in Secret Manager.
- **Where things are kept:**
  - The conversation stays on the server (`ledger_assistant_threads`), and no client
    can read it.
  - Proposals are in `ledger_assistant_proposals`. Shaun may read his own and change
    only their status and undo fields.
- **Applying:** Ledger applies each change through its own save functions. A row that
  changed since Claude read it is held back. Undo never overwrites a later edit.
- **Not yet built:** the 30-day clean-up, which comes with History (phase 3).
- See `docs/CLAUDE_ASSISTANT.md` §11.

### 2026-10-27 — Claude in Ledger: Shaun's answers; Vercel storage
- **Claude in Ledger:**
  - Ask Claude uses Sonnet 5.5;
  - it sits behind the floating + (Quick capture · Ask Claude);
  - History keeps 30 days;
  - connector proposals are reviewed and applied in Ledger, never in the chat;
  - the + is on every tab and must never hide content (room at each screen's foot; it
    steps aside for the keyboard and sheets).
- **Vercel** reached its free plan's 10 GB of deployment storage. Every push to any
  branch is a deployment of the whole root (`outputDirectory: "."`), about 5 MB each.
  - `.vercelignore` now leaves out everything the site doesn't serve: tests, functions,
    Firebase config, docs, the ledger and CLAUDE.md. These were also publicly readable at
    ledger.sgj.luxe.
  - Shaun sets Ignored Build Step → "Only build production", so branch pushes stop
    making deployments, and deletes old deployments.

### 2026-10-27 — One name per exercise (Shaun approved)
**Decision:** exercise names are matched loosely, by a key that ignores case,
punctuation, word order, plurals and the short forms DB/BB/KB/OHP/RDL (`exKey`).
- **Suggestions** while typing are Ledger's own (the datalist is gone). An empty row
  offers the most-used exercises not already in the session.
- **Written another way** ("Squats"): saved silently under the usual spelling.
- **A letter or two out** ("Dedlift"): Ledger asks "Did you mean Deadlift?", with
  **Use** or **Keep mine**.
- **New names** join the list without the old `confirm()` pop-ups.
- **Settings → Exercises:** merge or rename. Past sessions and plans are renamed, and the
  old spelling is remembered as an alias (`presets.exerciseAliases`).

### 2026-10-27 — Claude in Ledger: full access, with review before and Undo after (Shaun)
**Decision (Shaun):** Claude may read and change everything Shaun can, as long as he
reviews each change right before it runs and can undo it.

**Proposed design (`docs/CLAUDE_ASSISTANT.md`, awaiting approval):**
- **Claude only proposes.** Ledger applies the approved changes as Shaun, through its
  existing save code and rules. The before-images kept at that moment make Undo possible.
- **Two ways in:** Ask Claude inside Ledger (the `assistant` function) and a connector
  for Claude's apps (MCP with OAuth, owner only).
- **Never:** roles, membership, device and security records, or other people's private
  data.

### 2026-10-27 — Key tasks and the Flow on widgets; bulk move in Flow (Shaun's answers)
**Decisions:**
- **Key tasks:** a gold star on the widgets, keeping the Flow order.
- **The Flow widget:** the whole Flow (medium and large) — Actions, training and Reset
  Sprints in order, with times, ticks and the now line. A long day shows the stretch
  around now.
- **Bulk reschedule:** "Move what's left after this", in a timed step's ⋯ sheet. Every
  unfinished, untimed Action above it moves to just after it, in order. Done steps and
  anything with its own time stay.

**Implications:** widget snapshot version 4 and iPhone build 4
(`docs/NATIVE_MIGRATION.md`).

### 2026-10-27 — Flow's now line follows what is done
**Decision (Shaun's request):** the now line sits after the last timed item that has
started, or the last item ticked off, whichever is later. It never goes past a timed
item still to come. An untimed Action not yet done sits below the line, as still
ahead; ticking it off moves the line below it. The line used to sit just above the next
timed item, which put every unfinished Action before that item into the past.

### 2026-10-27 — A Reset Sprint's place in Flow is stored
**Decision:** `plan.dayFlow` may also hold `{ kind: 'sprint', id }`, written when the flow
is saved after a drag or a move. A placed sprint follows the item it was put after. A
sprint not yet placed goes just before the first timed item that starts after it, or
else just after the last timed item. Timed items, sprints included, then stay in time
order among themselves.
**Why (Shaun's report):** sprints were not stored, so each redraw rebuilt their place,
and Actions dropped below Strength, or between the sprint and Strength, jumped back.
**Implications:** this supersedes "sprints are not stored in the flow". Everything else
that reads the flow (the widget, the handoff, Overview) ignores sprint refs.

### 2026-10-27 — Morning Prime's plan step lands on Health & fitness; sheets never pan sideways
**Decision (Shaun's report):** the plan step (Shaun's label: "Health & Fitness") opens
the Day Plan with only Health & fitness expanded, scrolled until the whole section shows.
Actions stay collapsed with their summary, because they are chosen in the key-task step.
This supersedes "opens the Day Plan at Actions and Health & fitness" (2026-09-30). The
other Health & fitness links (Today's card, Flow's Add training) land the same way.
Every sheet is `overflow-x: hidden`: a sheet scrolls up and down only, and a strip meant
to move sideways scrolls inside itself.
**Why:** the Day Plan slid sideways on Shaun's iPhone. Chromium showed no overflow, at
any phone width or with long text, so the cause on iOS is still unknown. The guard is
on the sheet, never the page; the Mobile layout rule still applies to the page.

### 2026-10-27 — Widget snapshot version 3: the Focus widget; Morning Prime's full name
Shaun approved this through a Claude Chat handoff. The `ledger-focus-widget.patch` it
named never reached the repository, so it was rebuilt here to the same description.
- **Morning Prime:** the Today widget's row keeps the whole name, with short counts
  beside it (`prime.short`, e.g. "P 0/4 M 0/5"). It no longer cuts to "Morning P…".
- **A new iOS "Focus" widget,** small and medium:
  - **What it shows:** the Current Focus and nothing else, under a gold "FOCUS NOW"
    label, with what it is ("Action · 10:00" or "Reset sprint · …") and the time it was
    set.
  - **Where it comes from:** snapshot version 3's `focus`. Only a focus that still
    points at something live (`focusTarget`) is shown.
  - **Tapping it** opens that Action or sprint. With no focus, it opens Today and the
    focus picker (`?view=focus`).
- **Build:** 3 (`npm run bump`).

### 2026-10-26 — Admins edit any open request; Move to Ongoing clears the date; the widget's version 2
Shaun's requests:
- **Editing:**
  - An admin (Shaun, Abi) may edit any open request, whoever wrote it: wording, why,
    note and when, including **No date**.
  - The history keeps what it said before ("You edited it — it said …"). No
    notification is sent.
  - Whoever asked can still edit while it waits.
  - On Shaun's day, "Take it off my day" removes his Action, and the request waits
    again.
- **Move to Ongoing:** the request loses its own date, and comes off Shaun's day. Its
  steps carry the dates.
- **The rules:** the request update is now one function given the changed keys once,
  with the admin-edit branch first. Firestore's 1,000-expression limit was refusing it.
- **The Today widget, version 2:**
  - Morning Prime shows while it isn't done;
  - exercise, and Communications as counts only (as on Today, never names);
  - each is a switch under Edit Widget, on by default;
  - a large size is added;
  - titles take the full width. The early "…" was the title losing width to a spacer.

### 2026-10-26 — TestFlight internal testing for Abi (supersedes "external" below)
The iPhone users are Shaun and Abi, both App Store Connect users, so both are
**internal** testers: no Apple beta review, and no reviewer account. Magda uses Android,
through App Distribution. The nanny is **Magda**: "Maria" was the test suites' made-up
name, wrongly carried into docs and comments, and is now corrected.

### 2026-10-26 — The apps on other phones: TestFlight and Firebase App Distribution
**Shaun's choice:**
- **iPhone:** TestFlight with external testers. Apple reviews the first build, and it
  needs a privacy page: `privacy.html`, added to the site.
- **Android:** Firebase App Distribution. It is free, uses the existing project, and
  testers hear about updates.

**What changed in the project:**
- Release builds are signed with an upload key kept on Shaun's Mac only. The keystore
  and `keystore.properties` are never in git.
- `npm run bump` raises the build number for both apps, the widget included.
- iOS declares no non-exempt encryption.

The steps are in `native/README.md`, "Getting the app to other phones".

### 2026-10-26 — Native apps Phase 2 and the iOS widget: verified, merged
Shaun built `feature/native-push` on his iPhone. Everything worked:
- notifications arrive, and a tap opens the item;
- Ledger's links open the app;
- the Today widget works.

The branch is merged into `main`. The two Firebase config files stay out of git; each
Mac that builds the apps copies them in (`native/README.md`).

### 2026-10-26 — Native apps Phase 2 approved: push and app links (Shaun)
**Shaun approved Phase 2**, including:
- the push rules change (an additive `fcmShape` for `ledger_push_subscriptions`);
- one `vercel.json` header, so `/.well-known/apple-app-site-association` is served as
  JSON;
- the two `.well-known` files.

**From Shaun:**
- Team ID `W6S7LQWZY4`;
- an APNs key (Sandbox and Production, team-scoped), uploaded to Firebase;
- the iOS and Android apps added to Firebase;
- the Android debug key's SHA-256, in `assetlinks.json`. A release key is added when
  there is one.

**How it is split:**
- **On `main`** (inert for the web and for app builds without the plugin):
  - the rules;
  - the sender, which picks Web Push or FCM for each device, with
    `ledger_config/push.nativeEnabled: false` as the off switch;
  - the app's registration in `index.html`;
  - `.well-known` and the header.
- **The native project:** on `feature/native-push`, which includes the widget, until
  Shaun has tried it on his phone.

### 2026-10-26 — Home: ongoing tasks built (Shaun's answers)
Shaun's answers:
- **Name:** "Ongoing".
- **Who sees what:** Magda sees the title and "Why" of a task she has a step in, and
  only her own steps.
- **Who starts them:** admins only.
- **Finishing:** by hand.
- **Steps:** every step is for someone.
- **Move to Home:** yes.

Decided in the build (`docs/HOME_ONGOING.md` §6):
- A step never lands in the Inbox as new; it is decided in its task. Notifications
  are unchanged.
- An undated step stays out of Upcoming.
- "Move to Ongoing" files an existing request under a new task once, and the request
  stays the asker's.

Also 2026-10-26: the Today widget's web side (1423dfc) is on `main` (6781ce2). It is
inert on the web, and a no-op in an app build without the widget.

### 2026-10-26 — Firebase deploys from GitHub, started by hand (Shaun's request)
Shaun wanted to deploy rules and functions from his phone.
- **How:** the GitHub Actions workflow "Deploy Firebase", run by hand only. It runs
  the rules and functions tests first, and deploys `main`.
- **Signing in:** keyless Workload Identity Federation. Google accepts only this
  repository's id, in its `firebase` environment, on `main`. No key exists anywhere,
  and none is in a Claude Code session.
- **What the deploy account may do:** deploy and read settings, but not read
  Firestore data directly.
- **Guardrails:**
  - no deploy on push;
  - no `--force`, so it never deletes an index or a function.
- Runbook: `docs/DEPLOY_FROM_GITHUB.md`.

### 2026-10-25 — Home: checklists follow the Action; "Why it matters"; ongoing tasks designed first
Shaun's requests and answers:
- **A request's checklist follows its Action.** An Action taken on from a Home request
  shows the request's checklist. Ticking it there ticks the same items, as Shaun.
- **"Why it matters"** is a separate, optional field: up to 300 characters, the
  asker's words. It is available on a new request, several at once (one reason for
  all) and recurring (copied onto each occurrence).
  - It is shown first under the title, in the Inbox and in the Action's sheet.
  - Only the asker or writer may reword it, while the request waits.
  - It is written only when used, so Home works on the old rules until Shaun deploys.
- **Ongoing tasks with steps for different people:** designed first, for approval
  (`docs/HOME_ONGOING.md`). Each step is an ordinary request carrying the parent's id;
  it is not a separate task engine.

### 2026-10-25 — Native apps: Phase 1 merged; the first widget is today's Actions (iOS)
**Shaun approved:**
- merging `feature/native-apps` into `main`;
- Phase 3 starting on iOS with one read-only widget: **today's Actions**;
- enrolling in the Apple Developer Program, which App Groups, TestFlight and push need.

Before the merge, the web suites were all green: Home 183, Partner 209, Quick capture
24, native shell 28, settings sync 9, push e2e 76.

Opening Claude from the app uses Safari: the Claude app does not claim `claude.ai/chat`
links, so iOS has nothing to hand them to. That is not Ledger's to change.

### 2026-10-23 — Native apps Phase 1: approved and built as the shell
**Shaun approved:**
- Capacitor;
- `native/` in this repository;
- app id `luxe.sgj.ledger` (iOS and Android);
- loading `https://ledger.sgj.luxe` (the audit's option A);
- work on `feature/native-apps`, never merged into `main` automatically.

**Implementation decisions** (see `docs/NATIVE_MIGRATION.md` §12a):
- **Status bar:** Capacitor 8's core SystemBars replaces the StatusBar plugin.
- **Links:** no Browser plugin. Off-site links go to the system, as Capacitor does by
  default.
- **Android back:** closes the open sheet as its × would. With nothing open, Ledger goes
  to the background (`minimizeApp`, not exit). Tabs never become history.
- **Push:** the app never uses Web Push (`pushSupported()` is false in it), and registers
  no service worker. Native notifications are Phase 2.
- **Backups:** Android excludes the app's data from backups and device transfer.
- **Camera:** permission declared on both platforms, for the progress-photo field.
- **Deployment configuration:** `.vercelignore` keeps `native/` off the website;
  `_config.yml` excludes it from Pages; `vercel.json` is unchanged.
- **Before merge:** the page's hooks reach the app only when `index.html` is merged,
  because the app loads production.

### 2026-10-23 — Native iOS and Android apps: audit first (Shaun's brief, Phase 1)
**Decided by Shaun's brief:**
- Ledger becomes installable iOS and Android apps, with native home-screen widgets and
  notifications.
- The web app (`ledger.sgj.luxe`, desktop included) stays operational and remains the
  product.
- The five tabs and the shared Home architecture are kept.
- There is no second task engine and no duplicated records.

**Proposed by the audit, not yet agreed** (`docs/NATIVE_MIGRATION.md`):
- **Capacitor, not React Native.** Widgets and App Intents are native Swift / Kotlin
  either way; React Native would mean rewriting the 25k-line UI and keeping a second
  one forever.
- **The app loads production** (`server.url = https://ledger.sgj.luxe`) to start. One
  deploy pipeline; the auth origin, authorised domains, key restrictions and deep links
  are unchanged. A bundled offline page is shown with no connection. Bundling the web
  files is revisited after Phase 5.
- **Widgets draw a versioned snapshot** built by the web app's own logic (a pure
  `buildWidgetSnapshot`). They contain no Ledger logic.
- **Widget writes go through the user's own Firebase token,** so the Firestore rules
  still apply. They complete only items the app marks `inlineComplete`; a
  conversation-linked Action, the Current Focus or an unfinished checklist opens the
  app instead.
- **Native push is FCM on both platforms**, as an additive device-record shape beside
  Web Push, with one sender per transport in `sendPushToUser`.
- **No big-bang modularisation:** a guarded `isNative()` adapter, plus the snapshot
  builder.
- **Six phases, each with acceptance criteria and a rollback.** First milestone: the
  native shell (§12 of the doc).

### 2026-10-22 — Home: anyone adds a task of their own (Shaun's request)
- **Who:** anyone at Home — Shaun, Abi or the nanny. It works for one task (with or
  without a checklist), several at once, and recurring ones.
- **Whose idea:** "Asked by" says it.
  - **Their own** (requester, assignee and creator all them): shown as "Magda's task" /
    "Your task". It isn't news to them: no notification, no Home dot, never in Shaun's
    Inbox, and no "Can't do" or Withdraw. Admins following Home hear "Magda added a
    task".
  - **Asked in person** (requester = whoever asked; creator = them): this extends the
    2026-10-16 on-behalf decision to everyone, unchanged. It behaves exactly as if the
    asker had sent it ("Abi sent a request" to them; the asker hears nothing), and it
    shows "added by Magda". Only for themselves: a non-admin still never writes a
    request between two other people.
- **Visible to everyone:** "Everyone at Home can see it" is on by default for a task of
  your own (one, several or recurring), and can be switched off.
- **Rules:** create allows requester = assignee only when the assignee is the writer.
  A non-admin may name another member as requester only when the task is for
  themselves. A recurring template may be assigned to its creator. Creator provenance
  is unchanged: always the signed-in user.
- **Not done:** "Asked by" on several-at-once and on recurring tasks. Those are always
  your own idea.

### 2026-10-22 — Home: Recent updates can be hidden and cleared (Shaun's request)
- **Show / hide:** the Recent updates header opens and shuts the section in place,
  using the chevron-down pattern. Hidden, it shows its count. The choice is remembered
  per device (`ledger_home_recent_open`), and the section is open by default.
- **Clear all**, beside the chevron while the section is open:
  - it empties the section at once and shows "N updates cleared · Undo";
  - only after the Undo time (about 5s) is the clear kept, and those updates marked
    read, so the Home dot doesn't stay lit for something no longer shown.
- **What "cleared" means:** a moment, kept per person on this device
  (`ledger_home_recent_cleared`). Anything updated after it shows again by itself.
  It is not shared between devices, because the member record isn't the member's
  own to write and a rules change wasn't warranted. Nothing is deleted: All activity
  (now a link under the section) still shows everything.
- The same Home screen serves Abi's portal and the nanny's app, so they get it too.

### 2026-10-22 — Communications: Personal or Business; tags later (Shaun's addendum)
- **One primary category per conversation:** `category` on the conversation record is
  `personal` or `business`.
  - New conversations always get one. It defaults to the category being viewed, else
    the last one chosen on this device.
  - It can be changed in the conversation's details; each change is noted in its
    history.
- **Existing records are not classified for him.** A conversation without a
  `category` stays unset ("not set") until Shaun picks one. It shows under All, and
  under neither Personal nor Business. Nothing is inferred from names or notes.
- **The switch:** All | Personal | Business sits above the attention filters. It is
  remembered per device (`ledger_comms_category`), and it narrows:
  - the list;
  - the filter counts;
  - search;
  - the Matter grouping (a Matter shows only with a conversation in the category).

  Today's Communications summary is unaffected and counts everything.
- **Quick capture:** the list has a Category, and each line can override it. A line
  that updates an existing conversation keeps that conversation's category ("No
  category" if it has none) unless the line's own category is changed.
- **Tags, a future enhancement:** new conversations carry `tags: []`, for stable tag
  ids, independent of category. There is no tag UI, no tag management and no
  automatic (AI) tagging. Nothing reads tags yet.
- **No new tab, no rules change:** conversations stay owner-only. Nothing about
  categories reaches Home, Abi or notifications.

### 2026-10-22 — One header for the five tabs; Communications quick capture (Shaun's brief)
**Headers:**
- **One shape for every tab:** Plan, Today, Me, Comms and Home share the arrows, the
  kicker and title, and one meta line that is always there (`--hdr-meta-h`, 26px).
  The line holds Plan's week, Calendar's year or Today's line. Today's Today / Review
  day pills replace that line rather than adding one.
- **Phone:** the motto and the two-line quote are now wider-screen only. Today's line
  stays, as its meta line.
- **Spacing:** content starts `--hdr-gap` below (12px on a phone, 18px wide).
- **Measured:** the header is identical on every tab, at 320, 390, 768, 900, 1100,
  1440 and 1700px, in both themes.

**Quick capture** (Comms → Quick capture):
- **Parsing:** one person per line. The name is what comes before the first em dash,
  en dash or spaced hyphen; the rest is the current position. Bullets and numbers
  are removed; a hyphenated name stays whole.
- **Defaults:** every line becomes Needs me. The source is set once per list
  (WhatsApp, Email, Call, Other) and stored in the existing `channel`. Each line can
  change its source, follow-up and Matter.
- **Matching:**
  - The same name (case- and punctuation-insensitive) defaults to updating that
    conversation.
  - A name that only begins another ("Michael" / "Michael Brown") is a suggestion,
    never a merge.
  - A second line about someone new joins the first.
- **Updating keeps history:** the old position is logged ("Was: …"), the message is
  logged, the state becomes Needs me, and the Matter and channel are kept.
- **No Actions** are ever made by it.
- **Saving:** records are worked out once, so a retry writes the same thing. A failed
  write is rolled back locally and stays in the list to try again.

### 2026-10-22 — Navigation redesign and Home expansion (Shaun's brief; four milestones)
**Decision (Shaun):** the tabs are Plan · Today · Me · Comms · Home. Home becomes a
household coordination centre with lists, checklists and recurring responsibilities.
Built so far (Claude Code):
- **Me** is a switch over the existing Calendar, Progress and Focus views (nothing
  rebuilt). `currentView` stays the real view, so every render guard still works. The
  last one is remembered in `ledger_me_sub`; Calendar on first use; a link to a date
  opens Calendar on it (`goCalendarOn`). Tab switches add no browser history, as with
  native tab bars; deep links are unchanged. One function, `goView`, does all of it.
- **Comms** is a real tab, so Today no longer lights up for it and its header has no
  "back to Today" arrow. Today's Communications section and links stay.
- **Home screen**, one renderer for Shaun, Abi and the nanny: who and Add, then the
  summary-as-filters (For me / Assigned to others / Overdue), Today, Upcoming, Recent
  updates (14 days), People.
  - Due dates come from what the request says (§3 of `docs/HOUSEHOLD_DESIGN.md`).
  - The assignee ticks a row done, with Undo.
  - **Today's Home row is gone:** the tab and its dot replace it, and the Inbox keeps
    Shaun's decisions.
  - **The dot and gold "updated" text are only for requests you are in.** Admin
    oversight stays the opt-in notification.
- **Several at once:** deterministic line parsing, an editable preview, separate
  requests written five to a batch with ids fixed in advance. A summary record,
  `ledger_home_batches`, makes the server send one push per person. Individual
  "created" pushes skip any entry carrying a `batchId`.
- **Checklists (M3):** items are a subcollection, one document per item, so concurrent
  ticks and adds never overwrite. Only the people a request is between edit it; an
  admin following Home reads only. Done is never automatic, and Done with items left
  asks first. No notifications for ticks.
- **Recurring responsibilities (M4):** architecture first (`docs/HOME_RECURRENCE.md`),
  then built.
  - **Model:** a template (`ledger_home_recurring`). The server creates one ordinary
    request per due date (id `<template>_<YYYYMMDD>`, create-if-absent).
  - **Timing:** an hourly tick from 06:00 in the template's timezone, and at once when
    a template is written.
  - **Never stored ahead:** only today's is made; no future occurrences, no backfill
    after an outage.
  - **Missed:** the previous open one becomes `missed`, never done. Its person can
    still finish it late.
  - **Who:** a named person, or anyone at Home with "I'll do it" (claim rule).
  - **Removed members:** a removed assignee or creator blocks generation, shown as
    "Needs someone new".
  - **Changes:** edit the series from the next one, pause/resume without backfill, End
    (never deleted).
- **Authorisation note:** this brief explicitly authorises recurring Home
  responsibilities with server-side generation (Milestone 4). That supersedes the
  "not authorised: recurring" handoff note for Home only. Ledger's own
  reminder/scheduling ideas stay unauthorised and separate.

### 2026-10-22 — Anyone can create a sign-in; a role is still granted by hand
**Decision:** the sign-in screen offers "New here? Create an account", using email and
password. Before this, a new person had no way in: a failed sign-in pointed them to
"Set or reset your password", and Firebase sends no email to an address with no account.

A new account opens nothing. The rules still give it no data, and it lands on "This
account isn't set up" with its Account ID. Roles stay Console-only.

### 2026-10-19 — A request can be done on the spot
**Decision (Shaun):** some requests take less time to do than to plan. A request waiting
for Shaun now offers **Done** beside Today / Choose day. Where it appears:
- the Inbox row and the request sheet, for Partner Sharing requests;
- the Inbox row and the request detail, for Home requests that are his.

It completes the request with no Action and no day. For Partner Sharing it waits for its
Undo (like Dismiss) before anything is written, so an undone tap tells nobody. Then the
requester sees it done ("Shaun completed your request").

### 2026-10-18 — Home: Shaun's answers, and what was built from them
**Decision (Shaun, 2026-10-18, answering `docs/HOUSEHOLD_DESIGN.md`):**
1. **The nanny's account:** her own sign-in, with the `household` role.
2. **Membership:** only Shaun adds and removes people; Abi is an admin for oversight.
3. **Visibility:** the nanny sees only what she's in. Any request can be shared with
   everyone at Home, with one current assignee.
4. **Oversight:** admins aren't notified about requests between others unless they turn
   on "Requests between others".
5. **Can't do and Pass on:** both, for the assignee; an admin may also pass one on.
6. **Earlier requests:** they move into Home, private to Shaun and Abi.
7. **Name:** "Home".

**Built as** a separate namespace (`ledger_home*`), with rules enforcing every boundary
independently of the UI. Implementation notes:
- **Starting the move:** an owner-written `ledger_meta/homeMigration` triggers it,
  rather than a callable function, so no new client SDK is needed.
- **Migrated history:** never re-announced.
- **The nanny's list:** a composite index (`homeId` + `participants`), declared in
  `firestore.indexes.json` because the emulator doesn't enforce indexes.

### 2026-10-18 — Completed Actions step aside; they never lose their place
**Decision (Shaun's brief):** Today keeps outstanding Actions prominent in their own
order; completed ones collapse into one counted group (Overview) or can be hidden
(Flow). A preference per device, never a status. Reordering what is shown never moves
what is hidden, so a reopened Action returns to its slot.

### 2026-10-18 — Household Requests: designed first, built only after review
Phase B (Shaun, Abi and the nanny; requests in any direction) is a separate shared
namespace with its own membership and rules — never a third person bolted onto the
owner/partner model, never access to private Ledger. The design, migration and
rollback are in `docs/HOUSEHOLD_DESIGN.md`; implementation waits for Shaun's answers to
its open questions (his recommendation, 2026-10-18).

### 2026-10-16 — Requester, assignee and creator are separate facts
**Decision (Shaun's brief, Phase A):** Shaun may record a request Abi made in
person. The requester stays the partner (`partnerUid`), the assignee the owner
(`ownerUid`); who wrote it is recorded separately and immutably (`createdByUid` =
the signed-in user, `createdByRole`), enforced by the rules — no client can write
a request as someone else or rewrite provenance. Its history says "Created by Shaun
on Abi's behalf", never that she entered it. No household-member selector yet
(Phase B). **Notification (Shaun, 2026-10-16, superseding the first build's
silence):** nothing changes except the input — Shaun's devices get "Abi sent a
request" exactly as if she had sent it, including the device he typed it on; Abi
gets nothing, as for her own request.

### 2026-10-16 — Deleting a request is soft, final and leaves the Action alone
**Decision (Shaun's brief, Phase A):** Delete is for entries that should never have
existed; Withdraw (no longer needed, history kept) and Hide (out of Abi's list
only) stay separate. Abi may delete any of her requests, Shaun only one he
recorded on her behalf, after an explicit confirmation. Deletion marks the request
(`deletedAt`, `deletedByUid`, `deletedByRole`, a `deleted` entry) rather than
removing it, so a linked Action and the audit trail keep something to point at;
the text stays in Firestore for integrity and troubleshooting but is shown nowhere.
A deleted request never changes again (rules), never notifies, and is excluded
from every list and workflow. A linked Action is never deleted or edited; the app
derives "request deleted" from the request rather than writing to the Action.
Supersedes "requests are never deleted" (2026-10-07) only in this soft sense:
nothing is ever removed from Firestore by a client.

### 2026-10-16 — Life Context on the Calendar is a marker, not a layer
**Decision (Shaun's brief, Phase A):** one restrained champagne ring per covered
date (never a cluster), shown on every filter because context explains absences
of any activity; ongoing circumstances only through today. The day detail lists the
day's records and opens the one editor. Same data, no Calendar copy.

### 2026-10-15 — Life Context explains performance; it does not rewrite it
**Decision (Shaun's brief):** circumstances that affected a day (illness, injury,
poor sleep, family, unexpected work, travel, other) are recorded as **Life Context**:
owner-private, one record per circumstance (a multi-day illness is one record with
a start and an end, amendable or resolved — never a copy per day). One editor
reached from Quick log, the review step of Wind-down / Review day, and Catch-up
(which keeps its resumable return). The review step is optional and never blocks
closure. Reviews distinguish **completed**, **incomplete with context** and
**incomplete without context**; context never marks anything done and never
changes streaks, XP, percentages or completion. It is exposed to readers (the
Claude handoff) as structured evidence, explicitly "not a diagnosis or a cause".
**Privacy:** `ledger_life_context` is owner-only in `firestore.rules`; nothing
of it reaches Abi's view, shared snapshots, request updates or notifications.

### 2026-10-15 — Day Planning overflow: fix the geometry, not the symptom
**Finding:** an unbroken long Action title on Today made the document ~511px wide
at every phone width; on iPhone that widens the layout viewport and the fixed
sheets (Day Plan and others) are sized to it — hence the clipped heading,
controls and footer and the sideways drag. Catch-up, Review day and Flow had the
same pattern inside them. **Decision:** user text breaks anywhere inside
shrinkable boxes and iOS date/time inputs may shrink (see the Mobile layout rule
under Implementation conventions); no global `overflow-x: hidden`.

### 2026-10-10 — Claude handoff works on every device; Action age is a fact
**Decision (Shaun's brief):** the Claude handoff is cross-platform (iPhone, Samsung,
Mac; browser and installed app). The saved Claude conversation URL is an
Owner-private preference available on all his devices (`presets.claudeUrl`,
https claude.ai conversation links only; never public share links, never
credentials). **Copy & Open Claude** is the primary action; **Copy only** and
**Open Claude** stay independently available. Clipboard and pop-up limits always
have a graceful fallback — no blank tab after a failed copy, no "copied" unless it
was. No MCP or direct Claude integration. **Action age** uses the immutable original
`createdAt`; date moves and Backlog transitions never reset it; legacy records
without one show no age (nothing invented); done Actions stop counting. Age is
factual context, not a performance judgement — no colours, badges or warnings.

### 2026-10-09 — One primary button; everything else is a quiet action row
**Decision (Shaun's brief):** Ledger avoids stacked full-width secondary buttons.
Secondary actions use compact, text-led **action rows** (`.act-rows` / `.act-row`:
hairline dividers, a small icon where it means something, 46px tall for touch, no
fill or box; a chevron only when the row opens another surface). Only a genuine
primary action gets the strong gold button (`.btn-primary` / `.save-btn`, now
slightly shorter, 12px radius). Destructive actions stay clear but restrained: a
danger-coloured row after a hairline, never a bordered card. Paired choices in a
sheet's footer bar (e.g. Close day / Save and finish later, Copy / Share) stay
side-by-side buttons — they are alternatives, not a stack. Hierarchy: content →
current state → primary action → secondary utilities → destructive action.

### 2026-10-09 — Actions say what is actually happening; their Updates are private
**Decision (Shaun's brief):** Actions have a small execution state — not started,
in progress, waiting, blocked, done — and Waiting/Blocked may carry a few words of
context. Done stays the one completion (`status: completed`; ticks unchanged); in
progress is the existing `partial`; the evaluative review outcomes (partially
completed, disrupted, not done) are kept. Ordinary Action Updates are
Owner-private (`ledger_action_updates`, owner-only rules) and are a separate privacy
surface from Partner Request Updates: nothing — comments, waiting context, blocked
reasons — is copied to a partner request or projection; Shaun tells Abi explicitly.
The state survives date moves and the Backlog. Catch-up reflects execution state
rather than flattening everything to unfinished. Communications keeps its own
richer attention model; no silent sync either way. **Boundary:** Ledger Actions are
not becoming a task manager — no workflows, assignees, subtasks, dependencies,
status filters, Waiting tab or dashboard. The feature answers only "what is
actually happening with this Action?". Wind-down has no per-Action step today, so
the end-of-day handling lives in Catch-up.

### 2026-10-09 — Desktop Today reads: do the work → handle the context → capture and close
**Decision (Shaun's brief):** desktop Today has a primary execution column
(Backlog + Actions), an active-context column (Communications + Health & fitness)
and a quieter utility/closure column (Day Notes, Quick log, Recorded activity,
Wind-down, share links), weighted about 40 / 32 / 28 at ≥1600px. Between 1024 and
1599px the existing two columns stay: the context sits at the top of the right
column with the utilities under it. Communications is collapsible on Today like
the other sections: the header expands in place and only "Open Communications"
navigates; expanded, it gives a compact attention tally, never the Centre itself.
Chevrons share one alignment language across Today's sections — the same
right-hand column (the extra slot reserved), Evening Wind-down's included. Phone
order and feature set are unchanged; only Communications' header now expands
rather than navigates. **Refines** "the row opens the Centre" (2026-09-30).

### 2026-10-09 — Withdrawn requests: hide, or move to upcoming as a new request
**Decision (Shaun's brief):** withdrawn stays a historical state, but never a dead
end: the partner can **Move to upcoming** or **Hide from my list**. Hide, not
delete: requests are never deleted (2026-10-07 decision, `allow delete: if false`),
so "delete" is a partner-side `partnerHiddenAt` flag on withdrawn requests only;
the owner's record and the shared history are not modified. Move to upcoming never
revives the withdrawn record: it creates a new request linked both ways
(`renewedFrom` / `renewedAs`), once per withdrawn request, enforced by the rules,
and the owner sees it once as a new request. **Upcoming** is a partner-facing state
with the simplest internal model: `status: requested` + `requestedTiming: 'later'`
(still wanted, not asking to be scheduled; never an Action until the owner decides).
The partner list separates open requests from **Past** (done, set aside,
withdrawn). Not changed: owner-only fields (`linkedActionId`, `plannedDate`, owner
statuses), Actions, and set-aside requests (still the owner's decision).

### 2026-10-09 — Today has two tiers: primary sections and utilities
**Decision (Shaun's brief):** Primary — Actions, Communications, Health & fitness —
are what Shaun is actively managing today and stay the strong anchors (larger,
brighter titles, stronger summaries, more room). Secondary / utility — Backlog,
Day notes, Quick log, Recorded activity — recede (smaller, muted titles, tighter
rows, lighter chevrons) while keeping the same header shape, chevron family and
right-edge column, and staying obviously tappable. Visual only: no behaviour or
data changes; existing tokens only, tuned locally on Today. **Refines** the
same-day header pass below, which had made every section equally loud.

### 2026-10-09 — One header language on Today; Catch-up is a review you can leave and resume
**Decision (Shaun's brief):** Health & fitness is collapsible on Today, collapsed
by default, remembered per day on the device. Today's major collapsed sections
share one header/summary hierarchy (title, quiet summary, chevron). Actions
summaries contain only Action state; Health & fitness summaries contain Health &
fitness state, built from the records. Catch-up is a resumable review workflow:
editors opened from it return to the same review context after save or cancel;
on return it re-evaluates the actual records rather than assuming completion;
several days are reviewed oldest first, one after another. Normal editor
navigation outside Catch-up is unchanged. The context is session memory only —
no routes, no new records (closing still writes the one `ledger_day_status`
record).

### 2026-10-08 — Reset Sprint: clearing clutter is not committing
**Decision (Shaun's brief):** a Reset Sprint is a temporary list of small things to
clear before focusing. Its items are execution aids, never Actions, Key Tasks,
Backlog, priorities or Progress. Unfinished items are kept for another sprint,
made an Action (only by Shaun's choice, one ordinary Action) or dropped — never
put in the Backlog, which means committed work. A sprint is one Flow block, a
prominent panel only while it runs, and one quiet line after. Timer ends are
never failures. Stored owner-only in `ledger_sprints`; never in a Partner
projection.

### 2026-10-08 — Current Focus: one synced "doing now"
**Decision (Shaun's brief):** at most one Current Focus, in Firestore
(`ledger_meta/currentFocus`), pointing at an Action or a sprint item, never a
task of its own. Every Owner device follows it live; a push is a best-effort
extra. Done uses the Action's own completion (a sprint item: tick it and move
the focus to the next item, in one write). A dead reference is never left:
completed, deleted or moved targets are reconciled in a transaction. Starting a
sprint makes its first item the focus only if nothing else is in focus, or if
Shaun leaves the option on knowing it replaces the current one.

### 2026-10-08 — Push belongs to people and their devices; one engine
**Decision (Shaun's brief):** a device subscription belongs to the Firebase user
who enabled it (`ledger_push_subscriptions/{uid}_…`), owner or partner, readable
and changeable only by them. One server engine (`sendPushToUser`) sends every
push; recipients come from trusted records (the focus's owner; the request's
two sides checked against the active membership; the pin's owner), never from
the browser. Each event is sent once (`ledger_push_events`), no handler writes to
its trigger, dead devices are removed. Current Focus skips the device that set
it. Firestore stays the truth; a failed push changes nothing. The VAPID public
key is published in `ledger_config/push`; the private key lives in Secret
Manager. Lock-screen placement and persistence are the OS's; this is not a Live
Activity. **Supersedes:** the owner-only Pin now function and its owner-wide
device list (never deployed, #20).

### 2026-10-07 — Today: the challenge is collapsed by default; status recedes, work rises
**Decision (Shaun's brief):** the Challenge strip on Today is one collapsed status line
by default (name · day · day's count, chevron); its pills, weekly totals and progress
bar appear only when expanded, and the open/closed state is remembered per day on the
device. Inside it, the day's tasks lead and the week's totals are a quiet list, not a
second row of pills. Around it: Morning Prime's done row never truncates its time
("Completed 07:42"); the Overview/Flow switch is the one control for Flow, so once
Morning Prime is done it lights its Flow side instead of a separate gold button; the
gaps between the status rows and the switch are tighter so the first Actions show in
the first viewport. In the Actions header, Order/Groups and the count are quieter than
the title. A done Action recedes by colour (title and meta alike, still readable), not
opacity; its control is a quiet filled disc with a tick; a key-task star hangs in front
of the title in Overview as it already did in Flow.
**Why:** Today's execution list is the primary content; challenge and routines are
context around it. **Supersedes:** "Start the day in Flow" as a separate link (the
2026-09-30 Flow decision) and the always-open pills of the challenge strip.

### 2026-10-07 — ledger.sgj.luxe is the one production origin
**Decision (Shaun's handoff):** production is `https://ledger.sgj.luxe` on Vercel.
GitHub Pages is legacy/transitional: it still builds, links to the new address,
never redirects, and nothing in production depends on it. One URL strategy:
browsers work from their own origin; production is named once (`LEDGER_HOME`) for
emailed links (which return to production from any unknown host, the legacy copy
included) and the legacy note. Cloud Functions use the `APP_URL` param, default
`https://ledger.sgj.luxe/`. Deep links are query strings on the root, so no routes
or rewrites exist. The build stamp is written by a Vercel build step from Vercel's
own metadata, and the freshness UI no longer says "Pages". Origin-local state
(session, preferences, installed app, push permission) is re-established on the
new origin, never copied. Firebase, users, UIDs, roles and data are unchanged.
Blaze is enabled. Push comes next, per authenticated user, only on Shaun's say.
**Supersedes:** GitHub Pages as the deploy target in the 2026-09-29 build-stamp
decision. That stamp mechanism lives on for the legacy copy.

### 2026-10-07 — A challenge can carry weekly targets
**Decision (Shaun's request, Belly Must Go):** beside its daily tasks, a challenge can
have **weekly targets** (`weeklyTargets` on the challenge record). Each is a weekly
total built up across the week's days: a count (e.g. 350 press ups) logged per day on
that day's plan (`plan.challengeLog`, beside the daily tasks), or steps (e.g. 70,000)
summed from the daily Steps records. Either can have an optional daily goal. A steps
daily goal (10,000) also becomes the day's steps target in Health & fitness when no
daily steps task exists. **Weeks are the challenge's own:** Week 1 is its first seven
days from the start date (a group's "week one"), not the calendar week, and is always
shown with its dates. Targets are scoped like daily tasks: just this week or every
week from this week, edited or stopped per week (`fromWeek`/`untilWeek`, `versions`,
`weekEdits`). The challenge sheet shows them under Days complete with what is left
and roughly what a day needs. Today shows them as "Week N" pills. The share snapshot
lists them. **A weekly target's daily goal is also a daily task** (added
2026-10-07 at Shaun's request). It sits in Daily tasks and on Today's daily pills,
reads the same day figure (one log feeds both), counts towards the day's "x of y" and
Days complete, and is edited with its weekly target. Steps is skipped if the challenge
already has its own daily steps task.
**Why:** the challenge group set weekly totals for week one, possibly continuing.

### 2026-10-07 — Password first; the email link becomes the backup
**Decision (Shaun: the link is "too cumbersome" as the main way in):** the sign-in
screen is email + password ("Sign in"), with "Set or reset your password" and "Email
me a sign-in link instead" beneath. Both methods belong to Firebase's Email/Password
provider, so a password is just another way into the same account. UIDs, roles,
profiles and data are unchanged. A password is set through Firebase's password email
(which works for link-only accounts) or from Settings → Account → Password (the
partner: Password at the foot of her page). Google sign-in was considered and not
chosen: it needs auth-domain proxying to work in Safari and the Home Screen app.
**Why:** one step on a new device, filled by the phone's password manager, and the
daily link-email quota stops mattering.
**Supersedes:** "passwordless email link" as the sign-in method in the 2026-10-06
identity decision (the identity boundary itself is unchanged).

### 2026-10-07 — Partner Requests have Updates: a shared history, not a chat
**Decision (Shaun's Phase 2.5 brief):** every Partner Request has a shared
**Updates** timeline combining human comments (either side) and meaningful lifecycle
entries (asked, planned, moved, in progress, done, back to requested, set aside,
withdrawn). Category, key-task, Flow order and other private changes are never
logged. Human updates never modify the owner's Action ("Can this be Friday?" is
information; Shaun decides), never create Actions, and a request still maps to at
most one Action. Private Ledger text (Action fields, Day Notes, Communications)
never flows into Updates; lifecycle entries are structured facts (dates, statuses)
rendered as words, not stored prose. The current status stays simple; the timeline
carries the nuance. The Inbox surfaces both new requests and new partner updates on
processed requests, one row per request. Entries are append-only and rule-checked
against the request; the partner may record only her own comments and her own two
facts (asked, withdrawn), once each; system entries come only from the owner's
device, in the same transaction as the change they describe (idempotent across
re-renders and devices). Requests are no longer deleted: withdrawn is a state.
**Why:** "open a request and understand what has happened with it".
**Implications:** rules must be republished. Not built: general chat, attachments,
reactions, mentions, comments on other Actions, AI summaries, notifications.

### 2026-10-07 — Partner Sharing is a projection, published on purpose and live after
**Decision (Shaun's Phase 2 brief):** Ledger stays private; a partner sees only
projections the owner publishes, in the shared namespace, enforced by
`firestore.rules` (partner reads own, only while the relationship is active;
creates requests only through it; never touches owner-controlled fields). Never a
filtered client-side view of private data, and never automatic publishing. Once
published, a current day or week follows its records (live sync); a past one is
frozen. Presets are allow-lists (sections and, now, Action categories), so new data
types are not shared by default; Day Notes and Communications are never offered.
Partner requests are capture: they land in the **Inbox** (the name reserved on
2026-10-03, now used for exactly "captured, not yet decided") and become an Action
only by the owner's choice: one ordinary Action with provenance fields, category
Family by default — the request's origin is provenance, not a category. A request
never reads Done unless its Action is completed; a vanished Action returns it to
Requested. Dismissed is a status ("Set aside"), not a deletion. One partner;
roles are still granted only in the Console; the app's "Set up a partner" writes
the relationship only. Request ids must look generated (rules), and no
partner-chosen string is ever put into markup.
**Why:** a calm, trustworthy shared view for Abi without weakening the private
boundary built in step 1.
**Implications:** the published rules must be updated before sharing works
(`docs/SECURITY.md`). Not in Phase 2: notifications (scheduled or push), multiple
partners or admin UI, chat/comments, partner editing Actions, calendar sharing,
automatic sharing on plan change.

### 2026-10-06 — Firebase Auth is the identity boundary; private data is owner-only
**Decision (Shaun's direction, Partner Sharing step 1; supersedes "Firestore rules
left fully open", 2026-09-11):** Ledger signs in with Firebase Authentication,
passwordless email link (the installed iOS app gets a paste-the-link fallback,
since links open in Safari). Authority is a role in `ledger_users/{uid}` —
`owner` or `partner` — that no client can write. `firestore.rules` (now in the
repo, with emulator tests in `tests/firestore-rules/`) makes every private
collection readable and writable only by the owner role; the future shared
namespace is reserved and closed; anything unlisted is denied. **Ownership is the
owner role, not a per-record field:** no data is moved, copied or stamped (an
`ownerUid` on every record or a per-user path would mean migrating every
collection and every writer, with real data risk, for a single-owner app).
Startup is Firebase → auth → role → owner data / partner holding screen / sign-in;
nothing private is fetched or drawn before the owner is confirmed. Offline, the
last server-confirmed role for the account already signed in on the device is
used; the localStorage copy loads only for the confirmed owner (or a config-less
local build). Pin now: devices and pins are owner-only and carry `ownerUid`; the
Admin-SDK function (not subject to rules) sends a pin only to its owner's devices.
**Why:** Ledger holds health, family and business data, and a partner is coming;
open rules could not survive that.
**Implications:** `docs/PRODUCT.md`'s "no accounts" boundary is superseded by
explicit partner sharing. Rollout order matters (rules after the owner profile) —
`docs/SECURITY.md`. Partner UI, snapshots, requests and notifications are Phase 2+.

### 2026-10-06 — A plan can be saved unfinished; a planned session can be saved or logged from either place
**Decision (Shaun's request):** the Day Plan footer offers **Save draft** beside
**Finish planning** for a day not yet planned (it saves everything, including
training, meals and the Nutrition Plan, without setting `planReviewedAt`, so the
day reads Draft); a planned day keeps the single "Save changes". With Morning Prime
waiting, "Return to Morning Prime" takes its own line above the two. The training
form opened for a planned session offers both actions in both places: from Plan,
**Save to plan** (primary) and **Log activity** (only on a day that has come, it
saves the detail to the plan, records the session and marks the plan done); from
Today, **Log activity** (primary) and **Save to plan** (adds detail to the plan
without logging; not shown once the session is logged).
**Why:** closing the Day Plan dropped unsaved health choices unless the day was
declared finished, and a session could only be planned in Plan and only logged
from Today.

### 2026-10-06 — A day can be shared as an image, with presets
**Decision (Shaun's request):** "Share snapshot" draws the chosen parts of a day
onto one PNG (1080 wide, as tall as the content, capped at 9000px), in Ledger's
dark editorial style whatever the app theme, and shares it with the Web Share API
(files) or saves it. Sections: Challenge (day, progress, its tasks), Routines
(Morning Prime, Wind-down), Intention, Key tasks, Actions (Done only, or All with
what's left; key tasks not repeated when Key tasks is on), Training (recorded, then
planned-not-done), Nutrition Plan, Food Plan, Food Diary (with the day rating),
Steps (with the challenge target), Weight. Only sections the day has are offered;
each can be expanded to leave single items out for that share. **Presets**: two
built in (Health & fitness, Whole day) and any number of named ones (e.g. "Belly
Must Go"), which keep the sections, the Actions choice and any challenge tasks left
out; created from the current choice, updated when it changes, renamed, deleted.
A named preset's name appears under the date on the image. Presets sync in
`presets.shareTemplates`; the last one used is remembered per device.
**Why:** sharing the day with an accountability group, quickly and selectively.
**Implications:** the Health & fitness share icon now opens the snapshot with the
Health & fitness preset; the Claude hand-off stays at the foot of Today ("Share day
for Claude"), beside a new "Share snapshot" link. Per-share item choices (a diary
line, a single action) are not saved in presets — items other than challenge tasks
change from day to day.

### 2026-10-05 — Challenge tasks can be Actions; changes are scoped
**Decision (Shaun's request):** a challenge task can optionally **also be an Action**
(`asAction`), so it sits in the day's Actions and Flow. Adding a task asks **Just
today** or **Every day from today** (`fromDate`/`untilDate` on the task; a task
added mid-challenge leaves earlier days as they were). Editing or removing asks
**Just this day** (an exception on that day's plan:
`plan.challengeTaskEdits[challengeId][taskId]`), **From this day on** (a version on
the task, `versions: [{ from, patch }]`; removal sets `untilDate`) or **Every day
of the challenge** (the base, earlier days included and judged by it). The newest
instruction wins: from-on and every-day clear the edited fields from one-day
exceptions they cover. The type is fixed once a task is made. A day's Action is
made when that day is opened (Today, or a later day's Day Plan / day pane) — never
for past days, never the whole challenge in advance — with a fixed id per task and
day (`cz-<challenge>-<task>-<date>`, created only if absent), and the day's plan
remembers it (`plan.challengeActions`) so one deleted by hand is not remade.
Completing the Action counts a count or yes/no as met ("done in Actions"); steps
stay evidence-only. Logging in the challenge keeps the Action in step (met
completes it, dropping below target reopens it); its Log button opens the
challenge's own log. Open Actions follow later edits (retitled unless renamed by
hand; removed when the task or its Action option goes); completed ones are kept.
**Why:** the challenge's daily asks need to be ordered with the rest of the day,
and a target or task often changes for a day or from a day without rewriting
history.
**Implications:** supersedes "a changed target applies to every day" in the
previous entry — that is now the explicit Every-day choice. Days complete counts
only days that had tasks. Ending, cancelling or re-dating the challenge removes
its open Actions from today on.

### 2026-10-05 — A challenge can carry daily tasks
**Decision (Shaun's request; supersedes "time container only — no rules yet"):** a
challenge may list daily tasks on its record, `tasks: [{ id, title, kind, target,
unit }]`, with kind **count** (a number a day, e.g. 50 reps), **check** (yes/no) or
**steps** (at most one). A day's results are per-date state on that day's plan:
`plan.challengeLog[challengeId][taskId] = { value, at }`. A steps task stores
nothing: it reads the day's Steps record, so Steps logged in Health & fitness and
in the challenge are one number, and Health & fitness shows the challenge target
("10,500 / 10,000"). A task is met at or above its target (any amount when no
target); a day is complete when every task is met. Tasks are added, edited and
removed from the challenge sheet; editing builds on the task and keeps its id.
**Why:** the running challenge (10k steps, press ups, sit ups, crunches each day)
needed its daily asks visible and loggable where the day is lived.
**Implications:** challenge tasks are not Actions (no daily Action records, no
Flow/Backlog). A changed target applies to every day, past ones included; a removed
task leaves its logged values on the plans but stops counting. Handoff adds
"Challenge tasks: Steps 9,000 / 10,000; Press ups 50 / 50 reps (met); …". Tapping
the Progress tile or the Today strip opens the challenge detail; Edit challenge is
inside it. A new challenge opens straight onto its daily tasks.

### 2026-10-05 — Choosing key tasks is one question; the Backlog is a source
**Decision:** the "Choose your key tasks" sheet answers only which actions (up to
three) are key today. Sections: Selected (shown only when any are), Today, Backlog
(count, oldest four, "View all backlog"), then "+ New action". The whole row
selects/deselects (○ → gold ★); a separate ⋯ opens the Action editor. Choosing a
Backlog item moves the same record to today with the existing move fields
(`originalDate` kept, `movedFromBacklogAt`, all links/metadata kept) plus
`isKeyTask: true`, and appends it to today's `actionOrder`; it stays in the Backlog
section as "Moved to today" for the session. Un-choosing an item the sheet just
moved puts it back (date, flags, order) — choosing a key task never leaves a stray
move. "+ New action" is the only creating control ("What needs doing?", Return or
Add, marked key). Search is an icon shown only at 9+ candidates; it filters both
lists, labels each result's source, and never creates. At three, the rest mute and
a tap shows a quiet "Choose up to three". Done only sets `keysReviewedAt`; "No key
tasks today" (confirm only when some are selected) clears and reviews. The full
Backlog opens in a selection context ("Make key task", no day picker) and returns
with the sheet's lists, scroll and any half-typed new action intact.
**Why:** one input that both searched and created, Today-only candidates and a
heavy checkout button made a small daily decision feel like data entry.
**Implications:** no new record type; key tasks remain Actions with `isKeyTask`.
`moveActionToDate` now shares `movedToDate(c, date, extra)`; `createQuickAction`
takes an optional patch. The sheet is fixed height with an internal scroller and
updates rows in place, so taps and the keyboard do not move it.

### 2026-10-04 — Evidence matrix, weight trend, Steps and a Challenge Zone
**Decision:** Progress's **Last 7 days** is a rolling Training / Weight / Nutrition
evidence matrix (today and the six days before, never the week start). Training
cells show each recorded modality's colour; several on a day share the cell in
equal bands (none is picked). Planned training never fills a cell. Weight cells
mean "logged", never good or bad. Nutrition cells use the day's own rating — on
track, neutral, off track (a subdued hatch) — or a quiet dot when logged but not
rated. Every cell has an accessible label and opens the day, the weigh-in or the
nutrition record. **Weight detail** plots actual weigh-ins and the rolling 7-day
average (the mean of whatever weigh-ins fall in that date and the six before; no
interpolation), with Week/Month/Quarter/Year as rolling 7/30/91/365-day windows.
The **weekly check-in** is the 7-day average now minus the 7-day average 7 days ago.
One primary weight per date: a dedicated Weight log wins over Strength bodyweight;
within a kind the most recently logged wins. **Steps** is a new daily evidence type
in `ledger_sessions` (`{ type: 'steps', date, steps, loggedAt, updatedAt }`), one
canonical value per date (the most recently logged); relogging a date edits it,
totals are never summed, averages cover logged days only, and Steps never counts
as training. **Challenge Zone** is a lightweight `ledger_challenges` record
(`id, title, startDate, endDate, status active|completed|cancelled, createdAt,
completedAt, notes`); day numbers are inclusive calendar days (start = Day 1),
"Starts in N days" before and "Ended" after. It appears in Progress, on Today
(above Morning Prime) and on Plan weeks/Day Plans that overlap it. It is a time
container only — no rules or compliance yet.
**Why:** the stacked bars were ambiguous; daily weight is noisy; steps and
time-bound challenges were missing.
**Implications:** Handoff adds "Challenge: <name> · Day X of Y" under the date and
"Steps: N" in Health & fitness. Steps is a Focus evidence type and a Calendar
filter. Challenge creation lives in Progress, not Settings. Progress sections are
id-wrapped blocks (`pgFocus`, `pgLast7`, `pgFreq`, `pgPair`, `pgCards`); the desktop
grid no longer depends on heading order.

### 2026-10-04 — Training days and modality frequency are different measures
**Decision:** Ledger counts two things. A **training day** is a unique date with at
least one qualifying session (HIIT + Padel on Tuesday = 1 day); its target is
`daysPerWeek` over the activities that count. **Modality frequency** is recorded
sessions of one type (that Tuesday = 1 HIIT and 1 Padel; two genuine HIIT sessions
on one day = 2). Each of Padel, Strength, HIIT, Cardio and Mobility may have an
optional `weeklyTarget` and `monthlyTarget`, stored in
`presets.trainingTarget.modalities[type]`. They are separate, deliberate values —
a monthly target is never derived from a weekly one — and null means show the
count only. Week follows Week starts; Month, Quarter and Year are calendar
periods; only Week and Month compare with targets. Actual counts are never capped
("3 / 2 · Target exceeded"), the target is secondary, and no percentage or
consistency score is shown without an explicit target.
**Why:** the HIIT target (2 a week) is a session count, not a day count; one
number could not answer both.
**Implications:** only recorded sessions count. A logged planned session is one
session record linked by `sessionId`; plans are never counted, so nothing counts
twice. The Calendar summary follows the display filter (All/Training → training
days; a type → its sessions). Progress has one Training frequency section with a
per-device period choice (`ledger_freq_period`). Settings splits Overall training
from By activity.

### 2026-10-04 — Calendar weeks vs rolling 7 days; a real training target
**Decision:** **Week starts** is a preference, Monday or Sunday (default Monday),
stored as `presets.weekStartsOn` so it follows Shaun across devices. A **calendar
week** follows it and is used by Plan, the Calendar grid and historical weekly
buckets (the 8-week charts in Progress details). **Rolling 7 days** is today plus
the previous six and ignores the preference; it answers "how have I been doing
recently?" — Progress's Last 7 days chart, the Strength/Mobility "Sessions, last 7
days" stats and the Focus evidence "N in the last 7 days" (all previously labelled
"this week" over an 8-day window). Month counts stay monthly. One set of helpers
(`weekStartFor`, `weekEndFor`, `weekDatesFor`, `weekdayLabels`, `rollingDays`,
`dateRangeLabel`…) replaces every `getDay()` week calculation. Changing the
preference regroups immediately and never moves a stored date; Plan rebuilds the
shown week around its chosen day, else today, else its middle. The Calendar's
"Consistency" (training days ÷ days elapsed) is replaced by a configurable
**training target**: `presets.trainingTarget = { types: [...], daysPerWeek }`,
counting days not sessions (two included sessions on a date = one day). No
days-per-week = no target, and the Calendar invites one instead of inventing it
(4 is offered as a suggestion only). Target inclusion is separate from the
Calendar display filter: the Training view shows every training type; Weight can
be viewed with any target. Phones use one Show picker instead of the sideways chip
row.
**Why:** Plan and the Calendar were hard-coded Sunday-first; "this week" metrics
were rolling windows in disguise; days-elapsed percentage was not a goal.
**Implications:** No data migration. Calendar summary uses the target's types for
both the week and the month figure, so they never contradict. Weight-only days no
longer count as training days in the Calendar summary.

### 2026-10-04 — Key tasks are up to three; Morning Prime steps can be skipped for the day
**Decision:** key tasks are "up to three", not exactly three. The Key Tasks step is
complete when it has been intentionally reviewed — Done (or "No key tasks today")
in the sheet sets `morningPrime.keysReviewedAt` — at any count 0–3; zero shows
"None today". A full three also counts (nothing is left to choose; keeps earlier
days complete). Any Morning Prime routine item, custom ones included, may be
skipped for a date: `morningPrime.skipped[itemId] = { at, reason: null }`.
Skipped resolves the step (counts toward Plan/Move and completion) but is not
evidence: no record is created, it shows as a muted dash with "Skipped today" and
Undo, and real evidence or a tick outranks it (a tick also clears the skip).
Wind-down does not skip. Today's Actions `+` opens one inline field: Return
creates a plain action and stays ready for the next; full details are edited after
creation by tapping the row. The Quick add / Detailed add split is removed from
Today. The light theme had a hierarchy/contrast refinement (tokens only, plus a
lifted card and raised mode tab in light); dark is unchanged.
**Why:** exactly-three made a deliberate lighter day look failed; Morning Prime
done late or partly had no honest state; choosing between two add modes was
friction; light cards disappeared into the page.
**Implications:** Handoff notes skips once ("completed at 07:07 (3 skipped)" or
"5 of 9 steps complete, 2 skipped"). New actions sort last by creation (order hints
are sparse), so no order is written. Light tokens: bg `#f2eadd`, surface
`#fdfaf4`, surface-2 `#ece3d4`, surface-3 `#e2d7c4`, lines 0.12/0.23, text
`#261d16`/`#5a4d3e`/`#73624d`; hero less sepia. Plan's "+ Add action" still opens
the editor; it can reuse `createQuickAction` later.

### 2026-10-04 — Strength, one training row, one Nutrition Plan, meals as a list
**Decision:** "Resistance training" displays as **Strength** everywhere (Plan,
Today, Flow, Quick Log, Recorded activity, Calendar, Progress, Focus evidence,
Handoff); the stored type stays `resistance`, so history needs no migration. The
five training cards fit one row on a phone. Diet and Fasting become one
**Nutrition Plan** picker: Not set, Fasting, No / Low Carb, Normal, High Carb (in
that order). Meal fields take Return to keep the meal and open a focused row below.
**Why:** five cards scrolled sideways; Diet + Fasting allowed "Fasting · Normal";
meals needed a tap on Add meal for every row.
**Implications:** no schema change. Not set = fasting false, carbLevel null;
Fasting = fasting true, carbLevel null; the others = fasting false with the
existing `low`/`normal`/`high`. A record holding both (pre-change) reads as
Fasting everywhere and is left as stored until the picker is changed. Labels:
"No / Low Carb", "High Carb". Today shows "Nutrition Plan · X" on its own line;
one-line summaries say "Fasting", "No / Low Carb", "High Carb" or "Normal
nutrition" (never a bare "Normal"). The Daily Handoff's "Diet:" block becomes one
line, `Nutrition Plan: X`. Return on a blank row adds nothing, Add meal reuses a
blank last row, blank rows are never saved, removing every row leaves one blank.
Toggling a training card from the keyboard now keeps focus on it.

### 2026-10-04 — The Day Plan sheet holds still; Clear belongs to Health & fitness
**Decision:** on phones the Day Plan sheet has one stable height (90dvh) and its
content scrolls inside it; sections animate open and closed (about 220ms, none
under reduced motion) and an opened section's header stays where it was — the
sheet scrolls only enough to show the start of new content hidden under the
footer. The plan-wide action is a sticky footer: **Finish planning** (filled
gold) for unplanned or draft days, **Save changes** (gold tint) for planned days,
replacing "Update plan". **Clear health & fitness** moved from the foot of the
sheet into the Health & fitness section as a quiet text action, shown only when
that section holds a rest day, training or training details, a diet, fasting, or
a meal with text; it confirms first and leaves the sheet open.
**Why:** the bottom-anchored sheet resized with its content, so opening a section
moved the whole sheet by over 200px; a global button cleared only one section.
**Implications:** save semantics unchanged (owned fields, `planReviewedAt`,
siblings kept). Clear patches only the health fields and is skipped when there is
no stored record; intention, actions, constraints, notes, Morning Prime, orders,
recorded sessions and food entries are untouched. The desktop inspector keeps
its full height; its footer now sits at the inspector's foot. Day notes in the
sheet now use the app's text-field style (it rendered as a bare textarea).

### 2026-10-03 — One section language on Today; Wind-down closes the day
**Decision:** Today's sections share one header — title, muted status/count,
chevron, reserved extra slot — and one icon language: `>` opens another surface,
`˅` expands in place, `+` adds, share shares; no "Open"/"Edit"/"View" text. Empty
sections collapse to their header (no "Nothing needs attention", "Nothing planned",
"Nothing logged yet"). Evening Wind-down moves below Recorded activity and becomes
a quieter sibling of the Morning Prime card. Recorded in UX_PLAYBOOK §41 and
DESIGN_SYSTEM §7e.
**Why:** headers mixed verbs, arrows and chevrons, and empty sections spent space
saying they were empty.
**Implications:** Today order: Morning Prime, Overview/Flow, Backlog, Actions,
Communications, Health & fitness, Day notes, Quick log, Recorded activity, Evening
Wind-down, Share day for Claude. Health & fitness never shows a bare diet word
("Normal diet", "3 meals · Normal diet · Fasting"). No data or behaviour changed.

### 2026-10-03 — Backlog is Backlog; Inbox is reserved; Today has one hierarchy
**Decision:** the Today section briefly called Inbox is Backlog again: Actions
assigned to an earlier date and not completed. "Inbox" is reserved for a future
concept — something captured but not yet decided (what it is, which date, whether
it is an Action, Matter or note); no Inbox data model exists and none was built.
Backlog moves above Actions and is collapsed by default, as quick triage before
the day. Today's typography uses a small set of roles: display serif for the
date, accent serif italic for the quote only, sans 600 headings (Actions 17px,
other sections 15px) in sentence case without rules, sans 15px action titles,
sans 12px meta, quiet sans empty states. Communications and Health & fitness on
Today are short summaries; done rows recede.
**Supersedes:** the Inbox naming in the 2026-10-02 decision.
**Why:** headings were weaker than the rows beneath them, empty states were the
loudest text on an empty day, and unfinished old work was taking space before
being asked for.
**Implications:** no data or behaviour changed beyond Backlog's position and
collapsed default. Today order: Morning Prime, Overview/Flow, Backlog, Actions,
Communications, Health & fitness, Day notes, Quick log, Evening Wind-down,
Recorded activity.

### 2026-10-03 — Lower cognitive load: rows, quiet secondary sections, gold for meaning
**Decision:** a simplification pass across every screen, taking principles (not
looks) from Things 3, Linear, Sunsama, Structured, Apple Health, Superhuman and Bear:
lists are hairline-divided rows rather than cards; secondary sections are quiet
sentence-case rows; gold is kept for importance, selection and primary actions;
explanatory text goes once a control is obvious; empty and done things recede;
secondary editor fields sit behind one disclosure. Recorded as UX principle 12b and
DESIGN_SYSTEM §7c.
**Why:** Ledger has enough capability; the problem had become seeing what matters.
**Implications:** no function, data or schema changed. Measured on the realistic
seed: Today on a phone went from 19 boxed containers to 3, 11 uppercase labels to
7, 13 gold marks to 4, and shows all 6 actions on the first screen instead of 4.

### 2026-10-02 — Optional times; the timeline takes Structured's calm
**Decision:** Shaun chose, from Structured (the daily planner), optional times,
a clean timeline with icon capsules, and an Inbox, for Today and Plan. Actions may
now carry a time and duration; timed items sit at their time, untimed items keep
their order. Every action row (Today, Plan, Communications, Calendar day) uses one
anatomy: capsule · title and a meta line (time · state · category · matter) ·
tick. Backlog is presented as the Inbox.
**Supersedes:** the 2026-09-30 decision that Flow is "an order, not a schedule"
and that nothing time-blocks — in part. Untimed items are still a sequence; Ledger
still never assigns or moves a time on its own.
**Why:** Shaun wanted Structured's uncluttered, non-distracting timeline, with times
where he chooses to give them.
**Implications:** no new collections; two optional fields on actions. The Handoff
leads timed lines with their time range and instruction 6 explains timed vs
untimed lines. Overview's Order view no longer numbers rows or shows a grip — the
capsule is the handle. Not taken: the week strip and per-action colour/icon
choice (colour comes from the category).

### 2026-09-30 — One selection control: the Ledger picker
**Decision:** raw browser-native selects are no longer visible anywhere in
Ledger. Every `<select>` is upgraded, wherever it is rendered, into a Ledger
field that opens a bottom sheet on phones or a compact anchored popover on
desktop; the hidden select stays as the value holder. Selection UI now follows
one app-wide pattern: segmented controls or chips for 2–3 options, the picker
for a small list, the picker with search for a long one.
**Why:** native selects brought browser bevels, arrows, radii and colours that
broke the design language and ignored the light theme.
**Implications:** no stored value, schema or save path changed — forms still
read `.value` and listen for `change`. New selects need no extra code.

### 2026-09-30 — Communications: who has the ball, not another inbox
**Decision:** Phase 1 of the Communications Centre models Matter → Conversation →
Action (§34 of the brief):
- Matter = the wider ongoing piece of life/work.
- Conversation = the communication thread/context.
- Action = the existing executable commitment (`ledger_commitments`).
- Waiting is a state, not a task — Ledger never creates "Wait for X" actions.
- Completing a communication Action does not close its Matter.
- Communications are whole-life, not business-only (areas: Business, Family,
  Personal, Friends, Other).
- Future external messaging integrations (Gmail, WhatsApp) attach to this model
  through `channel` and `externalRef` on the conversation.
**Why:** the question Shaun needs answered is "who has the ball?", which neither a
task list nor an inbox answers.
**Implications:** Today counts Needs me, Waiting (on them or a third party) and
follow-ups due (date today or earlier, conversation still active). Waiting never
enters Flow. No ingestion, sending, AI triage, contact sync, CRM or notifications
in Phase 1. Wording states position, never blame ("Waiting on solicitor").

### 2026-09-30 — Planned is a declared state; Flow is an order, not a schedule
**Decision:** a day's readiness is Unplanned / Draft / Planned, derived by
`getPlanReadiness(date)` from the day's actions and plan fields, with Planned
meaning `planReviewedAt` is set. Today gains Overview (the editable day) and Flow
(the execution sequence), backed by `plan.dayFlow` — references to actions and
planned training, never copies.
**Why:** the week could not tell a considered day from a half-started one, and
`actionOrder` could only order actions, so a workout could not sit between tasks.
**Implications:** order arrays alone never make a day a Draft. A planned day stays
Planned when edited. The default flow is the actions in day order, then training,
so Flow is never empty just because it was never saved. The Daily Handoff gains
TODAY'S FLOW ("FLOW UPDATED" when it changed since last sent), plus an
instruction that the numbers are sequence, not times. Nothing was added that
schedules, time-blocks or auto-orders.

### 2026-09-30 — Plan is the whole-life Day Plan, not a Health & Fitness form
**Decision:** a selected day in Plan is a Day Plan of five sections — Direction,
Actions, Health & fitness, Constraints, Day Notes — over the same records Today
uses. No schema was added: actions are `ledger_commitments`, key outcomes are
`isKeyTask`, priorities come via `priorityId`, and intention, notes and
constraints are the existing plan fields. Morning Prime's plan step is now
"Review today's plan" and opens the Day Plan at Actions and Health & fitness;
saving it still sets `planReviewedAt`.
**Why:** the rest of Ledger already plans work, family, communication and
success; Plan only showed food and exercise.
**Implications:** Health & fitness keeps its explicit Save; the intention and
Day Notes save as you type (as they do on Today); actions save as records.
"Clear plan" became "Clear health & fitness" and clears only those fields — it
used to delete the whole day record, taking notes, intention and Morning Prime
with it. Backlog can move an item onto the planned day (same record, original
date kept). Plan now refreshes when actions change (it previously went stale).
The action editor takes a target date and a return path; the Backlog sheet takes
a target date. A stored Morning Prime label still reading "Finish health &
fitness" shows the new wording; a renamed one is left alone.

### 2026-09-30 — Desktop Calendar: the day pane cannot move the month
**Decision:** from 1024px the Calendar is `minmax(0, 1fr)` + a day-pane column of
`clamp(340px, 26vw, 400px)`, set by the viewport, never by content. The pane
spans the month column's rows with the month grid in a flexible last row. The
divider is drawn by the section, and wider screens reserve the scrollbar gutter.
The pane is sticky, and it never scrolls on its own.
**Why (root cause):** the pane shared the month column's grid rows. A busy
day's height was spread over the summary and chip rows, pushing the chips and
month grid down by up to about 430px. Its changing height also toggled the page
scrollbar, which on always-visible-scrollbar setups narrowed everything by 15px.
**Implications:** measured identical positions for the month heading, summary,
chips, weekday row, grid, cells, pane and divider across sparse, busy, today,
single-plan and long-title days at 1024–2560px. Long titles wrap inside the pane.

### 2026-09-30 — One responsive Ledger for phone, laptop and ultrawide
**Decision:** the normal URL adapts by width (768 / 1024 / 1200 / 1600px). The
tab bar is the sidebar; Today's sections sit in four presentation wrappers that
are `display: contents` on a phone and grid columns from 1024px; sheets become a
right inspector from 1024px; the workspace is capped at 1680px.
**Why:** on a laptop the phone column wasted the screen, and Actions, the plan
and Day Notes could not be seen together.
**Implications:** mobile is verified pixel-for-pixel against the previous build
(28 dark + 14 light screenshots at 390/430px; one Morning Prime frame differs by
at most 6/255 in colour, invisibly). Day Notes on desktop autosaves through the
same `saveDayNotes` and never redraws under the cursor. Plan's pane and Today's
Health & fitness are one renderer (`renderPlanWidget`). Keyboard: Escape closes
a sheet via its own close button (so save-on-close still runs); Cmd/Ctrl+Enter
presses its primary action; keyboard focus is outlined. Hover styles apply only
to fine pointers. Between 768 and 1023px sheets remain bottom sheets.

### 2026-09-29 — Focus is direction, Progress is evidence, Calendar is what happened
**Decision:** the three tabs keep distinct jobs and are joined by shared records,
not by a new layer. Focus holds priorities (outcomes) and active focus
(behaviours/skills now; may support a priority, never has to). A priority may
optionally name its evidence (`evidenceType` on the priority record: weight,
all training, one training type, nutrition or linked actions). Progress opens
with **Towards your focus** for linked priorities; its detail sheets say which
priority they support and open Calendar filtered to that activity.
**Why:** the tabs were three unconnected views of the same records.
**Implications:** no scores, percentages or pass/fail colour: signals are counts
and the weight gap only (e.g. `96.1kg → 90kg · 6.1kg to go`, `2 sessions this
week · 3 this month`), and missing data reads as "none logged", never failure.
Qualitative priorities are valid with no link. Actions reuse their existing
`priorityId`; completed linked actions show on any priority. Weight uses the one
target under Targets rather than a second target on the priority. Counts reuse
the Progress cards' windows so the two tabs agree. XP is untouched. The priority
and focus editors now build on the stored record.

### 2026-09-29 — A saved plan is the plan immediately
**Decision:** `savePlanForDate` updates the in-memory plan before the Firestore
write and keeps it until that write settles; the plans listener re-applies any
plan still in flight. Training Details returns the plan it saved, and the Plan
sheet reopens from that plan, not from a lookup.
**Why (root cause):** with Firestore live, the plan changed only when the
snapshot arrived. Details saved without waiting, then reopened the Plan sheet
from the stale plan (training type unselected, details gone); pressing Save plan
then wrote that stale sheet over both. Reproduced under 700ms latency for HIIT:
after Save plan the stored plan had no types and no details. Every training type
was affected; localStorage mode never showed it.
**Implications:** verified for all five types (time, location, duration, notes
and each type's own fields) through reopen, close, reload, Today and the
Handoff. `activityTime` is now kept on planned details and shown in the Today
summary and Handoff. Plan deletion still waits for the snapshot (not changed).

### 2026-09-29 — Review Day answers are held by the sheet until the record confirms them
**Decision:** Review Day keeps its own record of what was chosen in the sheet,
reads every row through it, advances on the tap, and persists in the background;
the Firestore listener then confirms into the same sheet and the held choice is
released. One tap per step.
**Why (root cause):** with Firestore live, `saveCommitment` does not touch the
in-memory `commitments` — the `onSnapshot` listener does, one round-trip later.
The sheet re-rendered from `commitments` straight after the tap, so it drew the
same item again, and the handlers wired by that render still pointed at it. The
**second tap was saved against the first item**: reproduced under 700ms latency,
tapping Completed / Partial / Disrupted for three different actions wrote all
three to the first one and never reached the last two. It never showed with the
localStorage fallback, which updates memory synchronously.
**Implications:** each record is merged onto the latest copy, so `isKeyTask`,
`originalDate` and order survive. The item a grid answers for travels with the
grid (`data-id`), not in a closure. The overall-status stage now treats a day
closed by Wind-down as resolved, like the entry points already did. The item
title is now written as text rather than interpolated as markup. A failed save
releases the choice and says so.

### 2026-09-29 — The build says which commit it is; the app says whether that is current
**Decision:** Ledger adopts Money Padel's build stamp unchanged in principle —
the Pages build renders the commit into `buildInfo.js`, loaded with the page —
and adds what Money Padel does not have: an in-app comparison against what Pages
is serving and what GitHub has, and a quiet refresh offer.
**Why:** Shaun needs to know he is looking at the newest build, and which way
round it is when he is not.
**Implications:** No token exists in the client; the one GitHub read is public
and anonymous. **Money Padel's redeploy trigger is a Claude Code practice, not
app code** — a push that produces no Pages run is repaired by making the last
change through the GitHub API — and Ledger adopts it the same way (`CLAUDE.md`).
An in-app "redeploy" button was not built: it would need a server-side bridge
holding a GitHub token, and with Firestore rules fully open (#5) anything a
client can write could trigger deploys. The refresh offer never auto-reloads,
never shows over an open sheet or a focused field, disappears when typing
starts, and is not offered twice for a build a refresh already failed to load
— so it cannot loop. Money Padel considered and declined an update prompt
because a plain reload could come back out of Pages' 10-minute cache; Ledger's
Refresh first re-fetches the page and the stamp with `cache: 'reload'`.

### 2026-09-29 — Day Notes are context, and never become Actions
**Decision:** Each date carries freeform Day Notes, stored as `plan.dayNotes` on
that day's plan record and merged onto it like every other per-day field. Today
shows one compact row — the first line in serif, a line count when there is more
than one — which opens a sheet that autosaves as you type. The Handoff carries
them when non-empty, headed `DAY NOTES UPDATED` when they have changed since the
last copy or share (tracked per date in `localStorage`, since "what I already
gave Claude" is a device fact, not day data).
**Why:** This absorbs the freeform role NotePlan was doing, without Ledger
growing a second task system.
**Implications:** Nothing in Day Notes is ever parsed into Actions. "Call Mark
tomorrow" stays a sentence until Shaun writes it as an action himself — Day
Notes is thinking, Actions is committed work.

### 2026-09-29 — HIIT is a training type, not a flavour of Cardio
**Decision:** HIIT joins Padel, Cardio, Resistance and Mobility as a first-class
type (`hiit`), with its own accent, icon, planned details, logging, Recorded
Activity, stats card, Quick Log tile, calendar indicator and Handoff line. Its
planned detail is a freeform `outline` beside the shared location and duration —
not a workout builder. Historical Cardio is untouched; HIIT applies only to
sessions explicitly recorded as HIIT.
**Why:** It is a distinct kind of session, and folding it into Cardio would have
made both unreadable in reporting.
**Implications:** The warm end of the accent palette was full — every warm
candidate sat closer to gluten or padel than the tightest existing pair
(yoga/weight, 15.0 CIE76). HIIT takes violet (`#8f7ab8` / `#6a5599` light) at
23.0, the one open slot at proper spacing. Its icon is a work/rest square wave:
Cardio already owns the continuous pulse line and Quick add owns the bolt. Five
cards no longer fit the Plan selector, so that row scrolls horizontally, bleeding
to the sheet edges so the next card peeks.

### 2026-09-23 — The Handoff reports yesterday so Claude can reconcile, not re-create
**Decision:** Every Daily Handoff opens with `PREVIOUS DAY CLEANUP`, derived from
the previous day's real records: what was completed, what is partially completed
and still unresolved, and what was deliberately rescheduled to a later date.
Categories are kept in brackets for cross-tool matching; no ids are exported.
The instruction footer now leads with reconciliation, then today's work.
**Why:** External tools keep yesterday's tasks after Ledger has moved on, so the
day starts with duplicates and stale items. Ledger knows what actually happened;
it should say so.
**Ledger does not integrate with Todoist, FlowSavvy or Google Calendar.** This is
an export, read-only. The section derives from the same records Catch-up, the
backlog and the day record read — no second history system — and mutates
nothing: no status changes, no reschedules, no completions.
**Implications:** Completed and partial are read from the previous day's action
status. Moved-forward is `originalDate === previous day` and `date > previous
day`, so the three lists cannot overlap. **A "Dropped / no longer active"
subsection is not implemented** — Ledger has no cancelled state, and `not_done`
means it did not happen, not that it was abandoned. It is left out rather than
guessed. A task moved *onto* the previous day from an earlier one and then moved
again is not detectable, because `date` is overwritten and only the first
`originalDate` survives.

### 2026-09-22 — Morning Prime is Plan and Move
**Decision:** Morning Prime has two sections tracked separately. Plan is what
Shaun can do from the phone before getting up; Move is the physical start. The
header reads `Plan ✓ · Move 3/5` and Prime completes only when both enabled
sections do. It stays guidance, never a gate on the rest of Today.
**Why:** The existing four steps were all phone-bound. The morning routine that
actually happens has a physical half, and merging the two into one list would
have hidden which half was outstanding.
**Implications:** `mpState` returns `planSec`/`moveSec` section states. Move
ticks live in `plan.morningPrime.checks.move`, keyed by routine item id.

### 2026-09-22 — Routines are editable definitions, completion is evidence
**Decision:** Morning Prime (Plan, Move) and Evening Wind-down are ordered lists
Shaun can reorder, disable, rename and extend. The definition lives in
`presets.routines` (`ledger_meta/presets`) — a preference, so it follows him
across devices. Completion belongs to the date, and where Ledger already holds a
structured record, completion is *derived* from that record rather than stored
again. A manual tick exists only where no record can answer.
**Why:** A checklist that has to be ticked alongside the record it describes is
two versions of the truth, and the first one to drift wins.
**Implications:** A routine item carries a `key` (the link) and a `label` (the
display). Renaming changes only the label. Ten keys derive from records: meals,
key tasks, the day's plan, the intention, the weight log, the daily photo,
nutrition closure, the nutrition day rating, the exposure check and tomorrow's
plan. Everything else — supplements, water, a stretch, the accountability
check-in, anything custom — is a plain tick. Built-in steps are switched off
rather than deleted, because `getRoutine` re-appends missing defaults so later
versions can add steps without a migration.

### 2026-09-22 — Evening Wind-down closes today; Catch-up recovers what it didn't
**Decision:** Wind-down is same-day closure and Catch-up is the next-morning
recovery layer. They are one flow with one closure concept: completing Wind-down
writes `windDown.completedAt` and `closedAt` on the day record, and Catch-up
stops listing that day as pending. Opening it anyway shows "closed itself last
night" with the resolved facts reported rather than re-asked. When Wind-down was
only partial, Catch-up reports what is already settled as ✓ lines and keeps its
controls only for what is genuinely unresolved.
**Why:** Two independent reviews of the same day would make the evening pointless
and the morning tedious.
**Implications:** `ledger_day_status/<date>` gains `windDown { checks, completedAt }`
and `closedAt`. `computeCatchUpDates` treats an evening closure as resolved.
Training already logged and nutrition already closed no longer render a
segmented control. The calendar reports "Closed at HH:MM" for a day that was
closed without an overall status being chosen.

### 2026-09-22 — Next-morning symptoms stay dated to the symptom
**Decision:** Wind-down only asks whether a suspected exposure happened *today*;
it never asks about symptoms. Catch-up may prompt the next morning, with three
answers — No symptoms, Log symptoms, Not sure — and logging opens the symptom
episode dated to today with a *possible* link to yesterday's exposure.
**Why:** Symptoms usually appear the following morning. This preserves the
2026-09-15 separation rather than letting a closing routine collapse it.
**Implications:** "Not sure" records `symptomsUnknown` alongside
`symptomsChecked` — asked and unanswered is a real answer, and is not "no".

### 2026-09-22 — The day's plan grid is named for what is in it
**Decision:** The Today section previously labelled *Today's plan* is now
**Health & fitness**. The Daily Handoff heading becomes `HEALTH & FITNESS PLAN`
and its status line `- Health & fitness plan reviewed`. Morning Prime step 3
becomes "Finish health & fitness". The label no longer varies by date — the
header already says which day it is.
**Why:** The grid holds training, meals, diet and whatever got in the way of
them. "Today's plan" implied it covered the whole day, which Actions and
Morning Prime already do.
**Supersedes the naming in:** 2026-09-15 "Morning Prime includes Today's Plan as
a step" and 2026-09-15 "Daily Handoff is a stable structured export". The
structure and the fixed section order are unchanged; only the heading text
moves. Anything parsing the old `TODAY'S PLAN` heading needs updating.

### 2026-09-22 — Add action belongs to the Actions header
**Decision:** The "Add action" card is replaced by a `+` in the Actions section
header, styled as part of that row (same muted colour and weight as the
chevron and the count). It rotates to a gold × when open, and the panel it
opens — Quick add and Detailed add — sits under the list as before.
**Why:** A 68px card to reach a control used a few times a day, sitting between
the day's work and the backlog.
**Implications:** `.sec-head` is a container with two buttons where Actions is
concerned, because a button cannot nest a button. The section header gains a
32px minimum height as a result. Collapsing Actions hides the `+` and closes the
panel. The panel is scrolled into view on open only when it would land under the
tab bar.

### 2026-09-22 — The hero is a band, not a poster
**Decision:** The Today header establishes mood in a shallow band and then gets
out of the way. The photograph is scaled past its band (`--hero-size`) and
positioned on the ridge, so a shorter header crops the view without shrinking
the mountains. The quote is capped at roughly half the header width so it can
never grow a third line and push the day down the screen.
**Why:** The header behaved like a poster: 147px of a 844px viewport, permanently,
since it is sticky. The first screen was the header rather than the day.
**Implications:** Header 147px → 108px (iPhone) and 163px → 106px (S24); Today's
Plan moved ~300px up and now lands in the first viewport. Scroll-collapse was
considered and rejected — a sticky header occupies flow space, so shrinking it
mid-scroll pulls the page up under the thumb. A permanently shorter header gets
the same space back without the jump.

### 2026-09-22 — Today surfaces the backlog; it does not become the backlog
**Decision:** The Today shelf and the full Backlog sheet are two shapes of one
row (`backlogRowHtml(c, { compact: true })`). On the shelf the category folds
into the meta line, the disruption *reason* is dropped (the state word stays),
the meta is held to one line, and the two controls become icon buttons. The
full sheet keeps its labels and its spacing.
**Why:** Three backlog rows were consuming 485px — more of Today than Today.
**Implications:** Rows 148px → ~70px, panel 485px → 245px. Both actions stay one
tap; the icon controls are 38×38 with `aria-label` and `title`. The trade is
discoverability: on the shelf you have to recognise + and the calendar glyph.
The backlog logic itself is untouched — membership, ordering and dates are as
they were.

### 2026-09-22 — Capture is separate from implementation; GitHub holds the backlog
**Decision:** GitHub Issues become the canonical backlog for discrete work,
with a two-axis label taxonomy (`type:` × `area:`). Workflow status and
priority live on the GitHub Project, never on labels. Durable product
definition moves to `docs/PRODUCT.md`, interaction standards to
`docs/UX_PRINCIPLES.md`, the visual audit to `docs/DESIGN_SYSTEM.md`, the
quality framework to `docs/ROAD_TO_SHIPPABLE.md` and the release gate to
`docs/RELEASE_CHECKLIST.md`. An Issue existing does not authorise
implementation — Claude Code builds only on an explicit ask from Shaun or an
active handoff here.
**Why:** Recording a problem had come to imply fixing it immediately, which
made every observation expensive to mention. A backlog lets an idea be
captured, and deliberately not built, without pressure.
**Implications:** This file stops being the place discrete problems are
listed; reference Issue numbers instead. `docs/DESIGN_SYSTEM.md` is an audit
of what the UI currently is, including its inconsistencies — it is not a spec
to conform code to, and items it marks *Needs design decision* are product
calls, not cleanups.

### 2026-09-21 — Theme is a device-level setting over semantic tokens
**Decision:** Ledger supports Dark, Light and System. The preference is a
device-level UI setting stored in `localStorage` (`ledger_theme`), never in
Firestore. System follows `prefers-color-scheme` and reacts live; an explicit
Dark or Light ignores the OS. Dark remains the default and the primary visual
identity. All visual components depend on semantic theme tokens rather than
assuming dark.
**Why:** The same product should work in an evening and on a desk in daylight
without becoming a different app — and without a second stylesheet to maintain.
**Implications:** Only tokens change between themes; no component knows which
theme it is in. Light is a deliberate palette (parchment / cream / espresso /
antique gold), not an inversion. The hero photograph is theme-driven via
`--hero-*` tokens — lit at night, a pressed watermark on paper. Colours that
carry meaning (the eight category accents, four day-status colours, six rank
tiers) keep their hue and are adjusted only for legibility. Contrast was
measured, not eyeballed: light finished at 1 flagged item against dark's 97
existing.

### 2026-09-18 — Two independent action orderings
**Decision:** Order view and Groups view maintain separate stored orderings
(`plan.actionOrder`, `plan.groupOrder[category]`); neither is derived from the
other.
**Why:** They answer different questions — "what next?" vs "how is my day
organised?". A single ordering forced one to destroy the other.
**Implications:** Both stored per date on the plan record. Sparse hints mean no
migration and free bottom-append for new actions. Today's Actions no longer
groups by linked priority — Groups view is category-only.

### 2026-09-18 — Key-task standing does not survive a date change
**Decision:** `isKeyTask` is cleared whenever an action is rescheduled.
**Why:** Each day's Morning Prime chooses its own three. A moved task would
otherwise arrive pre-flagged on a day that never selected it, and silently
consume that day's allowance.
**Implications:** Applies to both the Backlog move and the action editor.

### 2026-09-15 — Exposure and symptoms are separate dated records
**Decision:** Suspected gluten exposure stays on the nutrition record for the
day the food was consumed (source, meal/time, confidence, note). Symptoms are a
separate `type: 'symptom'` session with their own onset date/time and an
optional `possibleExposureId`.
**Why:** Symptoms usually appear the following morning. Collapsing both onto one
date would make later pattern analysis dishonest.
**Implications:** Links are stored and worded as *possible*, never causal. Stats
count exposures and symptom episodes separately and report only recorded links.
Catch-up may prompt for symptoms after a previous-day exposure but must never
assume they occurred.

### 2026-09-15 — Catch-up closes the real day record
**Decision:** Catch-up derives every block from that date's own records and
merges its result onto `ledger_day_status/<date>`.
**Why:** It was a disconnected status picker that ignored everything Ledger
already held.
**Implications:** "Open nutrition" opens that date's actual entry preloaded;
training hands over to the real activity form. Only the judgements no record can
infer (overall status, notes) originate in the sheet.

### 2026-09-15 — Daily Handoff is a stable structured export
**Decision:** A fixed section order (date, intention, key tasks, other actions,
today's plan, roadblocks, status) rendered as plain text, with an optional
Claude-instruction footer.
**Why:** Ledger is the source of truth for planning; Claude is the bridge into
external tools. A predictable shape makes it parseable.
**Implications:** No ids or storage fields are emitted. Nothing is invented — an
action with no recorded time has none. Backlog items appear as context only,
explicitly marked as not today's work.

### 2026-09-15 — Morning Prime includes Today's Plan as a step
**Decision:** "Finish Today's Plan" is step 3; completion is recorded as
`plan.planReviewedAt` when the plan sheet is saved.
**Why:** Planning was two disconnected systems. Reviewing and saving the plan is
the honest completion signal — it does not demand every field be filled.
**Implications:** Morning Prime guides the plan rather than restating it, and
cannot complete until the plan step passes.

### 2026-09-13 — Backlog is a recovery layer, never auto-carry-forward
**Decision:** Unfinished past actions surface in a Backlog derived at read time;
nothing moves to an active day unless deliberately pulled there.
**Why:** Backlog is unresolved history; Today is consciously chosen work.
**Implications:** Membership is a filter (past date, not completed, not a
roadblock). `originalDate` preserves when an action was first written down;
`date` is where it is scheduled now.

### 2026-09-12 — Morning Prime reuses existing records
**Decision:** Key tasks are ordinary actions flagged `isKeyTask`; the meals step
is a view over `plan.meals`. No parallel Morning Prime task or meal type.
**Why:** One source of truth; nothing to keep in sync.
**Implications:** Editing meals in Morning Prime immediately changes Today's Plan
and Nutrition sync.

### 2026-09-12 — Forms must preserve the record they edit
**Decision:** Every editor builds on top of the existing record rather than
constructing a fresh object.
**Why:** Rebuilding silently dropped fields the form did not name — this
destroyed `isKeyTask` (action editor) and `morningPrime` (plan sheet) before
being caught.
**Implications:** Treat "rebuild from scratch" as a bug pattern in review.

### 2026-09-11 — Firestore rules left fully open
*(Superseded 2026-10-06 by "Firebase Auth is the identity boundary".)*
**Decision:** `allow read, write: if true`, accepted knowingly for a
single-user app with no login.
**Why:** No auth exists; the app must work immediately on Shaun's phone.
**Implications:** Anyone with the project ID could read/write all personal data
or write to `ledger_pins` to push arbitrary notifications. Revisit before any
wider exposure — see Open Questions.

---

## Current Task

Owner: Shaun (publish, deploy, then set up the screen)
**The kitchen screen, life goals and Magda's hours** (`docs/HOME_DASHBOARD.md`).
1. Publish `firestore.rules`.
2. Deploy the functions: `assistant` and the Home update trigger, or all of them via Deploy Firebase.
3. Create the screen's login, set its `ledger_users` role to `kitchen`, then add it in Settings → Home → Kitchen screen.
4. Add Magda's usual week (Home → Magda's hours) and any children (Settings → Home → Children).

Owner: Shaun (connect, then try it)
**The two-way calendar** (`docs/CALENDAR.md`): set up and deployed (Deploy Firebase run 42,
2026-12-14, from f7ad1c5). In Settings → Calendars, choose **Connect Google Calendar**
(Advanced → Go to Ledger → Allow) and **Allow calendar** for Outlook. Events show in Today's
Flow, and a "Ledger" calendar appears in each account.

Owner: Shaun (once Xcode Cloud's build is in TestFlight)
**The Lock Screen** (`docs/NATIVE_MIGRATION.md` §12g). Update Ledger from TestFlight, then:
- long-press the Lock Screen → Customise → Lock Screen → add **Ledger → Intention**;
- set a focus with no timer: it stays on the Lock Screen until it's done or cleared.

Owner: Shaun (try it; it arrives as an update)
**Ledger Native: the full Action sheet** (`docs/NATIVE_EXPO.md` §2). Tap any Action: status
with waiting/blocked words, any day from the calendar, time, duration and Remind me, its
checklist, category, S&J, Moves, goal and links, private updates, Pin now and Delete (Undo on
Today). Done on a conversation's Action now asks what happens next, right there; a matter's
logs the movement. The Comms sweep and Replies work here too (Prime's sweep step, Replies'
sheet, ticking Replies off). Morning Prime's meals and weigh-in, Later for a step, "Finish
the rest later" and "Skip Morning Prime today" happen here too, and so do the Day Plan
(Prime's plan review, and "Edit plan" under Today's new Health & fitness) and logging or
planning training (from Health & fitness or Flow). And now **Plan**, a tab (iOS's own tab
bar): the week with its switcher, Outcomes, the seven days and Meal ideas, each day opening its
Day Plan. And **photos and PDFs** (a new TestFlight build, 2026-12-14): Prime's body photo
(camera or library), and Photos and Files on the Action sheet (a PDF opens in iOS's viewer).
Install the new build from TestFlight; iOS asks for the camera the first time. Prime's
Plan and Move now fold, and Settings → Morning Prime sets a daily reminder that pops Prime up. And
**Comms**, a third tab (2026-12-15, an update): Replies, then the Communications Centre with its
filters and counts, conversation, matter and person sheets, + Conversation, + Matter and Quick
capture. And **Home**, a fourth tab (2026-12-15, an update): the pinned meals, lists and daily
tasks, the counts that filter, Today, Upcoming, Ongoing, Recurring, Lists and Recent updates;
ticking a row off (with Undo), a request's sheet (take it on, onto his day, done, can't do, pass
on, edit, checklist, updates), new requests, lists, daily tasks, the week's meals and ongoing
tasks. Setting Home up and the recurring and ongoing forms stay in Ledger. And **S&J**, a fifth
tab (2026-12-15, an update; with six tabs iOS puts S&J and Home behind its own More): the three
counts, Today, Overdue, Waiting on others, Coming up, business Comms, Clients and Team, each
client's or team member's page (open Actions, linked conversations, notes, Edit details, Archive),
New client… / Someone new… in the Action sheet, and "Client · with Name" on Today's rows. And
**Me** (2026-12-15, an update; Plan, Today, Me, Comms, S&J, Home, with the last three behind
More): Calendar (the month, Show, the summary and weekly target, a day's Actions, plan, records,
life context and outcome, and logging weight, steps or training for any day), Progress (your
goals, following through, last 7 days, training frequency, steps, the health cards and their
details) and Goals (this week, goals and their pages, new and edit goal, focus areas, the target
weight). Since 2026-12-16 (phase 1 of "move everything so it doesn't need the Ledger app", Shaun's
choice: the app's hand-offs first, in phases, then the web-only features) the weekly and quarter
reviews, Catch-up, the nutrition and symptom forms, a body photo for any day, the challenge and
Ask Claude are native too, and (phase 2) all of Home: setup, people, notifications, recurring,
ongoing, lists, daily tasks, several at once and the request extras, and (phase 3) Comms' Outlook &
Teams check, Focus on replies and Quick capture, the routine editor, Settings and Appearance. Nothing
in the app hands off to Ledger now. And (phase 4) Day notes, Quick log, the focus timer and sprints,
Evening Wind-down, reminders, connected calendars and sharing the day with Abi or Claude, with an
in-app sign-in and System appearance (a TestFlight build). Still only in Ledger: Partner Sharing's
setup and presets, Abi's partner requests, the snapshot image, exercise rename/merge, password, export.

Owner: Shaun (on the Mac, then use it for a few days)
**Ledger Native, the Today prototype** (`docs/NATIVE_EXPO.md`). It's on Shaun's iPhone through
TestFlight, built on EAS (project `sgj-92/ledger-native`), and he's signed in (2026-12-10).
Use it for a few days, then tell Claude what feels better or worse than Ledger. A new build:
`cd app && npx eas-cli build --platform ios --profile production`, then
`npx eas-cli submit --platform ios --latest`.

Owner: Shaun (try them)
**Deployed in run 40 (2026-12-11, from 78b089a):**
- **Ask Claude, full access** (`docs/CLAUDE_ASSISTANT.md` §14). Try: + → Ask Claude → "add
  Acme as an S&J client, turn the nudges off, and remove Tom from People".
- **Who's cooking:** the 8am notification and Ask Claude's cook tool.
- **Strength "A class"** in Ask Claude's training log.

**Deployed, to try** (the ledger said these were waiting, which was wrong):
- **The coach** (run 38, 2026-11-26; `docs/COACH.md`): why lines on new Actions, the focus
  block's push, nudges when the day slips (11:00, 15:00, 18:00), and Me → Progress →
  Following through.
- **The week's meals at Home** (run 39, 2026-12-01): Abi, go to Home → Meals this week →
  Change and rename the boys, then plan meals and use "Same for…".

**Before that**: Owner: Shaun (try it)
**Food from Ledger to aCcountable**: deployed (Deploy Firebase run 37, 2026-11-25; the ledger
said it was still waiting, which was wrong). A day aCcountable couldn't take is retried
every half hour. Try it: Nutrition → Add food → "banana". It shows as "sending", then appears in
   aCcountable's diary with its calories.

**Before that**: Owner: Shaun (try it)
**"ledger:" in Teams** and the aCcountable carbs change are deployed (2026-11-25). Nothing
needs restarting. Try it: type `ledger: test from Teams tomorrow` in any Teams chat; within
about two minutes it's an S&J Action for tomorrow, and the phone says "Added to Ledger".

**Before that**: Owner: Shaun (check the aCcountable sync)
Fully set up (2026-11-23): the Firebase secret and deploy, and Supabase's
`LEDGER_SYNC_SECRET` and `LEDGER_SYNC_URL`. To check:
- change a training time or a food in aCcountable, and it shows in Ledger;
- change a session, tick a meal or weigh in, in Ledger, and it shows in aCcountable.

Settings → aCcountable should read "Synced …". "Not connected yet" means the secrets
don't match. "Couldn't send · aCcountable answered N" means aCcountable refused.

**Before that**: Owner: Shaun (review)
**Smith & Johnson and Outlook & Teams** (2026-11-18): Firebase is deployed and Microsoft
365 is connected (Shaun). S&J is showing. Next: add clients and the team, mark business
Actions as S&J, try **Check Outlook & Teams** in the Comms sweep, then send feedback.

**Before that**: Owner: Shaun (use it)
**Packing checklist**: open the Action → "+ Add a checklist" → paste or type the list. And
"Skip Morning Prime today" is under Morning Prime's steps when a morning doesn't allow it.

**Before that**: Owner: Shaun (device check)
**Offline**: open Ledger once online, then try it in aeroplane mode, both in Safari and
(once the new TestFlight build is installed) in the iPhone app. Your data should be there,
and anything you tick should sync when you're back online.

**Before that**: Owner: Shaun (tidy up, then check settings)
**Duplicate goals**: open each duplicate → Edit goal → Delete goal (tap twice). Then check
Settings, since an offline start may have reset them: target weight, Morning Prime and
Wind-down routines, sweep channels, week start, weekly training target, the Claude link.

**Before that**: Owner: Shaun (look)
**Me → Goals and Progress**: each goal now says where it stands, the time left, and this week's
outcome or when it last got time; Progress opens with Your goals. Audit items 5–10 wait on Shaun.

**Before that**: Owner: Shaun (try it)
**PDFs on Actions**: open an Action → Files → Add a PDF, then open it on the iPhone app.

**Before that**: Owner: Shaun (try it tomorrow morning)
**Morning Prime → Later**: on a short morning, tap "Skip a step, or do it later" and choose
Later, or tap **Finish the rest later**. The steps wait on Today as "Prime · …" Actions.

**Before that**: Owner: Shaun (deploy, then look)
**Goals, rebuilt**: Actions → Deploy Firebase → Everything. This deploys the new
`ledger_quarters` rule and the quarter prompt; until then, closing a quarter stays on that
device. Then open Me → Goals, tap a goal, and add a value. The quarter review first
appears on 25 December.

**Before that**: Owner: Shaun (deploy, then use it on Friday)
**Weekly reviews**: Actions → Deploy Firebase → Everything. Friday at 15:00 the review
appears on Today; Draft with Claude, edit, approve. Sunday does the personal one and plans
the week.

**Before that**: Owner: Shaun (set up, deploy, connect)
**Outlook & Teams sweep**: follow `docs/MICROSOFT_365.md` (Azure app registration, then the
`MS_CLIENT_ID` variable), deploy Everything, then Connect in Comms sweep channels.

**Before that** — Owner: Shaun (deploy, then set them)
**Reminders**: Actions → Deploy Firebase → Everything (functions and the new index). Then
Settings → Reminders, and make sure notifications are on for each device.

**Before that**: Owner: Shaun (build the apps)
**Widget Quick add + "N left"**: rebuild the iPhone app (Xcode or Xcode Cloud) and the Android
app to get the new widget. Mind Dump is already live on the web. Deploy functions for Ask
Claude to use it.

**Before that**: **Save and finish later** on training — live on the web.

**Per-set strength logging** — live on the web: Sets on an exercise → a line per set, +
Add set. For Ask Claude to see each set, deploy functions (Actions → Deploy Firebase).

**Flow Select** — live on the web: Today → Flow → Select, choose, then After this on an
event (or Move after… / Tomorrow / hold one to drag the group).

**Before that**: **Comms sweep** — live on the web (decision above): Morning Prime → Comms sweep tomorrow
morning; Settings → Comms sweep channels to set his own.

**Before that** — Owner: Shaun (build and send the Android app)
**Android widgets** (§12e): `cd native && git pull && npm install && npm run bump && npm run
sync`, Android Studio → Run on the phone, add the widgets; then a signed APK to App
Distribution as usual. The page's side is already live.

**Before that** — Owner: Shaun (deploy functions, then try Ask Claude again)
**Ask Claude fix** (decision above): "Deploy Firebase" → functions. Pinned lists and their
rules are already live (Firebase 21191db, 2026-11-03 04:59).

**Before that** — Owner: Shaun and Abi (try it)
**Pinned lists on Home; headings that collapse** — built 2026-11-03 (Decisions above).
- **Deploy needed:** "Deploy Firebase", everything: Rules (standing lists; until then making a
  list is refused) and functions (Claude sees lists). Keep in touch is already live (Firebase
  462c266, 2026-11-03 03:39).
- **Try:** Home → Add → "A list for everyone" → Food shopping (and the week's food plan).
  Magda's daily tasks pin there once Abi switches them on.

**Before that** — Owner: Shaun (deploy, then try it)
**Keep in touch** — built 2026-11-02 (Communications above).
- **Deploy needed:** "Deploy Firebase", everything: Rules (`ledger_people`; until then
  people don't save beyond the device) and functions (Claude's `list_people` and
  `log_spoke`). Everything before is live (Firebase c8aa7e8, 2026-11-01 07:15).
- **Try:** Comms → People → Add a person, link their conversation, pick a rhythm.

**Before that** — Owner: Shaun (deploy, then try it)
**Ask Claude phase 2: logging and the rest of Ledger** — built 2026-11-01
(`docs/CLAUDE_ASSISTANT.md` §13).
- **Deploy needed:** "Deploy Firebase", everything (the new functions). Goals phase 1's
  `ledger_weeks` rule is already live (run of 2026-10-31 07:32, 7516ed3).
- **Try:** + → Ask Claude: "legs last night, 88.4kg, chicken salad for lunch", then
  "what's missing today?" and answer it.

**Before that** — Owner: Shaun (deploy rules, then try it)
**Goals and the week, phase 1** — built 2026-10-31 (`docs/GOALS_AND_REVIEW.md` §9).
- **Deploy needed:** "Deploy Firebase", Rules (`ledger_weeks`). Until then the week's
  outcomes are refused by the live rules and don't survive a reload; goals work now.
- **Shaun:** Me → Goals — give each priority its area, add 90-day goals and their numbers;
  Plan → Outcomes for this week; link actions under Moves; key tasks from the outcomes.
- **Next, on his go-ahead:** phase 2, the Friday and Sunday reviews (§5, §6).

**Before that** — Owner: Abi and Shaun (try on their phones)
**Everything to date is deployed** (Firebase 6c0f611, 2026-10-31 01:27, green; Vercel
up to date).
- **Abi:** set up Magda's daily tasks (Home → Add → Daily tasks → Magda, then her
  repeating tasks), and try "Plan" (Ask Claude at Home).
- **Shaun:** try Morning Prime as the focus and Pin now; the Live Activity is in the
  TestFlight build after build 7.
- **First real checks still to come:** the overnight carry-over and the morning message
  (`docs/HOME_DAILY.md`), and Abi's Claude against the real model.

Status: **Deployed 2026-10-27** (Deploy Firebase, everything, green).
- **Claude in Ledger phase 1:** + → Ask Claude, for Actions and the Food Plan, with
  review and Undo (`docs/CLAUDE_ASSISTANT.md` §11).
- **Home:** Pass it on → Me, and Updates and Waiting on for ongoing tasks
  (`docs/HOME_ONGOING.md` §8).
- **Set up once:**
  - the key `ANTHROPIC_API_KEY` is in Secret Manager;
  - the functions may read it, granted in Cloud Shell (`docs/DEPLOY_FROM_GITHUB.md`);
  - a monthly spend limit in the Anthropic Console (set by Shaun).
- **Verified by Shaun (2026-10-27):** Ask Claude added meals to future days, reviewed
  and applied on his phone. It is the first real Claude reply.
- iPhone build 4 (key-task stars, the Flow widget) is on Shaun's iPhone (2026-10-27).

**Before that:** Claude in Ledger designed and answered (2026-10-27).

**Before that — built 2026-10-26:**
- request editing and Move to Ongoing without a date. Deploy rules with "Deploy
  Firebase", Rules and indexes.
- widget version 2. Rebuild the app in Xcode; on phones from TestFlight, upload a new
  build.

Before that: **Getting the apps onto Abi's iPhone (TestFlight) and Magda's Android (App Distribution)** (2026-10-26). Shaun uses both. The project is
ready; Shaun does the account steps in `native/README.md`.
- He sends the upload key's SHA-256, for `assetlinks.json`.

**Before that:** Native apps Phase 2 and the iOS Today widget were verified on Shaun's
iPhone and merged into `main` (2026-10-26).
- **Not started, each needs Shaun's go-ahead:**
  - Android widgets;
  - Phase 4, the widget refreshing without the app open;
  - release builds and TestFlight for Abi and Magda, which bring a release key and its
    SHA-256 in `assetlinks.json`.
- **Vercel's deployment-storage warning (75%):** Shaun to set "Only build production"
  and a short retention policy. The optional `.vercelignore` trim waits for his yes.

Earlier: **Home requests of 2026-10-25.**
- A request's checklist now shows in its Action, and "Why it matters" is built
  (87c3122). It is deployed: the rules and functions went out on 2026-10-26, through
  "Deploy Firebase".
- Ongoing tasks: approved 2026-10-26 and built (`docs/HOME_ONGOING.md`).

Before that: **native apps.** Phase 1 was merged into `main` on 2026-10-25.
- **Shaun approved Phase 3, iOS only first:** a read-only home-screen widget for
  **today's Actions**. Phase 2 (notifications) is not started.
- **Shaun is enrolling** in the Apple Developer Program. App Groups — the app and the
  widget sharing data — need it on a real device; the simulator does not.
Earlier, still open: device checks (Next 1).
- **Navigation Redesign & Home Expansion:** all four milestones are built and deployed
  by Shaun (2026-10-22: rules, indexes, all eight functions, Cloud Scheduler enabled).
- **Unified headers and Communications quick capture:** built 2026-10-22; Vercel
  only, nothing to deploy.
- **Communications categories (Personal / Business) and tag-ready records:** built
  2026-10-22; Vercel only, nothing to deploy.
Objective: Shaun's brief of 2026-10-22, in four milestones.
Acceptance criteria: each milestone tested and reviewed for UX; deploy requirements
recorded in Next 1; device checks listed for Shaun.

The backlog exists as GitHub Issues (#5–#19). None of it is authorised for
implementation — see the workflow rules in `CLAUDE.md`.

---

## Open Questions

Each question that became a discrete piece of work now has an Issue. The Issue
carries the detail; this list records that the question is still open.

1. **Firestore rules vs "Privacy by design".** *Being resolved (2026-10-06): auth +
   owner-only `firestore.rules` are in the repo and emulator-tested; live once Shaun
   deploys them after creating his owner profile (`docs/SECURITY.md`).* Previously:
   rules fully open and not in the repo (no `firestore.rules`; `firebase.json`
   deployed functions only).
   Knowingly accepted, but it conflicts with the stated principle. Options
   previously offered: scope rules per collection, App Check, or real auth.
   → **#5** (proposed P0). Sharpened by audit: the repository is public and the
   client config is committed, and `ledger_pins` is writable by anyone, which
   means arbitrary push notifications to the phone. Since 2026-09-30,
   `ledger_matters` / `ledger_conversations` hold names, positions and notes about
   clients and family under the same open rules — raising the stakes of #5.
2. **XP is not yet "earned and explainable".** `computeXP()` is
   `sessions.length × 10 + completed focus items × 25` — every session counts
   equally regardless of effort or evidence quality, and nothing in the UI
   explains where XP came from. Conflicts with the gamification principle.
   → **#11** (proposed P2). Needs a product decision before implementation.
3. **Two overlapping day-review flows.** *(Review Day's first-tap bug fixed
   2026-09-29; the overlap question itself is unchanged.)* `openReviewDaySheet` (older,
   per-action status then overall day) still exists and is reachable from the
   header and calendar day detail, alongside the newer `openCatchUpSheet`.
   → **#12** (proposed P2). **Reassessed 2026-09-22:** Wind-down and Catch-up
   now cover everything Review day does *except* its one-action-at-a-time
   status prompt — Catch-up links out to the day instead. Recommendation: move
   that sequential pass into Catch-up, then route both Review day entry points
   there and delete `openReviewDaySheet`. Not done here: it changes two
   entry points' behaviour, which is Shaun's call. Its buttons already hide on
   a day Wind-down closed, so the two do not collide today.
4. **Priority grouping was dropped from Today.** Groups view is category-only.
   Priorities remain on the action, in its editor and in the Handoff export.
   Confirm this is the intended end state, or whether priority deserves a
   third view. *No Issue filed* — this is a question about intent with no
   confirmed problem behind it. It becomes an Issue if the answer is “no”.
5. **Light-mode refinements still open.** The six rank-tier colours are fixed
   values set inline by JS; on parchment the level chip needs a darkening
   overlay to stay legible, and Rookie/Grinder read faintly as ring and XP-bar
   fills. A tier palette that adapts per theme would be cleaner, but the
   colours carry rank meaning so it is a product decision, not a styling one.
   → **#15** (proposed P3).
6. **No automated tests or CI.** Verification to date has been manual Playwright
   scripting in the working session, none of it committed. Decide whether a
   minimal smoke suite belongs in the repo.
   → **#18** (proposed P2), with a staged approach so it can stop where it
   stops paying for itself.

7. **The GitHub Project does not exist yet.** GitHub Projects v2 is a
   GraphQL-only API, and GraphQL is blocked from Claude Code sessions, so the
   board, its Status column and its Priority field could not be created here.
   Until Shaun creates it, workflow status and priority live only as proposed
   values written into each Issue body. The intended configuration is recorded
   in the delivery report and takes a few minutes in the GitHub UI.

---

## Handoffs

### ChatGPT

No active handoff.

### Claude Chat

No active handoff.

### Claude Code

**Claude in Ledger phase 1: built 2026-10-27.** No active handoff.
- **Phase 2** (health, Comms, Home, settings, duplicates) and **phase 3** (the
  connector, History, the 30-day clean-up) wait for Shaun to try phase 1 and say go.

**Done 2026-10-26:**
- Phase 2, notifications and app links (§12c);
- Phase 3, iOS, the "Today" widget (§12b).

Both were verified on Shaun's iPhone and merged into `main`. No active Claude Code
handoff.

**When there is a release build:** add its key's SHA-256 to `assetlinks.json`.

**Earlier:** native apps Phase 3, iOS — the "Today" widget (`docs/NATIVE_MIGRATION.md`
§4).
- Read-only, showing today's open Actions in Ledger's order. A tap opens that Action.
- Built from the web app's own snapshot (`buildWidgetSnapshot`), through an App Group.
- No new collections or rules.

Native apps Phase 1 is done and merged (2026-10-25).

**Phase 2 handoff, ready when Shaun approves it** (`docs/NATIVE_MIGRATION.md` §5, §6,
§11):
- **Native push over FCM:**
  - the Capacitor Firebase Messaging plugin;
  - an additive `fcmShape` branch for `ledger_push_subscriptions` in the rules, with
    rules tests;
  - `sendPushToUser` choosing a sender per record (`web-push` / FCM);
  - Android notification channels;
  - a tap → `openLedgerLink(url)`;
  - Settings → Notifications for "this app";
  - a `nativeEnabled` rollback flag.
- **Links:**
  - Universal Links (AASA) and App Links (`assetlinks.json`) on `ledger.sgj.luxe` —
    needs Shaun's approval for `vercel.json` headers;
  - `appUrlOpen` → `openLedgerLink`.
- **Needs from Shaun:**
  - the Apple Developer team;
  - iOS and Android apps registered in Firebase, plus the APNs key in the Console;
  - the Android signing key's SHA-256.

**Not authorised until Shaun approves:** Phase 2 or later, widgets, rules changes for
push devices, `vercel.json` headers, merging `feature/native-apps`. Navigation Redesign & Home Expansion (M1–M4) is built (2026-10-22)
and waits on Shaun's deploy and device checks. **Not authorised:**
- giving Abi or the nanny access to private Actions or Ledger data;
- more Homes per owner;
- a separate task engine. **Not authorised:** a scheduled-reminder engine (timed reminders, "X
minutes before", recurring/accountability).

---

## Recently Completed

- 2026-12-31 — Kitchen screen, life goals and Magda's hours (web; hours via Ask Claude on web and Ledger Native). Rules 969, functions chain 13/13 files, native 461, kitchen e2e 116 at 1180 and 1440 and 113 at 390 (both themes), Partner Sharing 209, Home 380 (the 2 light-theme Ocean checks expect the dark background; unrelated). Needs the rules and functions deploys and the kitchen login.
- 2026-12-28 — Home dashboard on the web (four boxes, Home's calendar, calendars shared with Home). Rules 877, calendar server 50, dashboard e2e 60 at 390, 1024 and 1440 in both themes, home e2e 382, meals 43. Needs the rules deploy and the calendar functions deployed.
- 2026-12-28 — aCcountable sync: steps in (Ledger's half), 8 new emulator checks (83 pass). Awaiting `accountableSync` deploy and aCcountable sending `steps`.
- 2026-12-28 — Home lists: recipes (tag, filter, add a recipe in one go) and dragging between shops, web and Ledger Native; rules `recipesOk` with 8 new rules tests (855 pass); web emulator e2e 109/109 at 390 and 1200px; native 460 tests. Rules deploy outstanding.
- 2026-12-25 — The Day Plan inside Morning Prime, key-task stars on Actions (web, Ledger Native); Ledger Native sheets keep
  a focused field above the keyboard (Day notes was hidden).
- 2026-12-25 — Ledger Native widgets: the day's quote on the Lock Screen and the Today and Flow widgets while they wait
  for the app (over the air; shows after the app opens once with the update).
- 2026-12-21 — Strength log by type, Bodyweight removed (web, Ledger Native); Ledger Native's Replies Action can add a name
  to a channel.
- 2026-12-21 — Ledger Native: slim Today top after Prime; Minimum day and Reset sprint in the ⋯ menu.
- 2026-12-21 — Ledger Native: a planned training session can be set as the current focus, with a timer (Live Activity).
- 2026-12-21 — Signing fixes: Ledger Native signs on a full-screen page (the sheet moved under the pen), and strokes are
  stored as strings on both apps (nested arrays crashed the save).
- 2026-12-21 — Food Plan ↔ aCcountable: `foodPlan` out, `planLineId` merge in (`functions/accountable.js`, web, Ledger
  Native `core/meals.ts`); awaiting Shaun's deploy (`functions:accountableSync,functions:onPlanForAccountable`).
- 2026-12-21 — Prime "Ready?" notification with Yes / Not yet… (`core/primeAsk.ts`, `data/notify.ts`, `/prime-later`,
  Settings' Prime timer); Comms sweep ticks only with "Done with <channel>" (web and native).
- 2026-12-19 — Word kept: signed-for vs done, Me → Progress card and history (web `index.html`; Ledger Native
  `core/wordKept.ts`, `data/wordKept.ts`, `ui/me/WordKept.tsx`, `/word-kept`); server `functions/wordkept.js`,
  awaiting Shaun's deploy (`functions:wordKept`).
- 2026-12-19 — Sign Morning Prime: "Commit to today" with a signature pad (web `index.html`; Ledger Native
  `core/signature.ts`, `ui/Signature.tsx`, `app/prime.tsx`, Today's Prime card).
- 2026-12-17 — Ledger Native Home Screen widgets: Today, Flow, Focus with ticking (`app/src/widgets/home.ios.tsx`,
  `core/widgetModel.ts`, `data/store.tsx`, `patches/`); docs/NATIVE_EXPO.md §7. Needs the TestFlight build.
- 2026-12-16 — Flow: tick off calendar events and move timed things past untimed ones (web `index.html`,
  Ledger Native `core/doneEvents.ts`, `core/flowMove.ts`, `ui/Flow.tsx`, `app/event.tsx`).
- (2026-12-16) — **Let people know on Home lists** (server 3337f3f; Ledger and Ledger Native button). Checks: Home push 67, web e2e 23/23 and shops 41/41, native jest 364. Needs Shaun's functions deploy before the button ships.
- (2026-12-16) — **Shops on Home lists** (Ledger, for Shaun, Abi and Magda, and Ledger Native): Shop row on an item, grouped by shop with Any shop last, + under a shop, remembered per item. Checks: web e2e on the emulators 41/41, Home e2e 382, native jest 360.
- (2026-12-16) — **Ask Claude reads Teams** (`read_teams_chat`, `functions/connect.js` `readChat`; `propose_create_action` takes `sj`). Server only; **needs Shaun's Firebase deploy of functions** (`assistant`) before it works. Tests: connect 41, assistant 116, assistant-full 53 pass.
- (2026-12-16) — **Ledger Native: Focus timer, Reset sprint and Ask Claude sheets fixed** (Shaun's screenshots: blank, blank, header jumbled). Cause: react-native-screens stretches a ScrollView it finds among a formSheet's top-level views to the whole sheet; a painted wrapper sent it off-screen, and Ask's thread was stretched over its head. Rule written in `docs/NATIVE_EXPO.md` §4.
- (2026-12-16) — **Hide done and past in Flow** (Ledger and Ledger Native): a quiet switch at the foot of Flow replaces the old top toggle (same `ledger_flow_hide_done` key on the web; `flowHideDone` in native prefs); done items, ended events and past free time move to a collapsed "Done and past" section above Hidden events (`app/src/core/flowDone.ts`).
- (2026-12-16) — **Hidden events** (Ledger and Ledger Native: Hide from Flow per occurrence on the plan's `hiddenEvents`, a Hidden events section at the foot of Flow; no server change — `onPlanForCalendar` ignores the field and `calendarPrefs` is untouched because writing it starts a full sync) and **moving things in Flow natively** (hold to drag, ⋯ Move up/down, Select with After this / Move after / Tomorrow, VoiceOver actions; `app/src/core/flowMove.ts`). Also: the native toast has ✕ and clears after 3 s, and Prime asks today's minimum in place.
- (2026-12-16) — **Minimum day**, in Ledger and Ledger Native (`docs/PRODUCT.md`). Settings' per-area defaults; Prime's "How's today?" and Today's switch open "What will you commit to today?" (the day's own minimums); Today folds everything else; Prime and Wind-down shrink; Catch-up's `minimum` status; the evidence-only Showed up line and Progress card. Web functions `minimumsOf` … `showedUpStats` mirrored in `app/src/core/minimum.ts` (15 tests). No rules or Firebase changes.
- (2026-12-16) — **Ledger Native, phase 4: the web-only features** (`docs/NATIVE_EXPO.md` §2–3). Day notes, Quick log, Share snapshot (Abi's projection exactly as the web writes it; Claude's handoff text), the focus timer and Reset sprints, Evening Wind-down, Reminders, Calendars; `expo-web-browser` for an in-app sign-in that closes itself, and `userInterfaceStyle: 'automatic'` for System appearance (a new TestFlight build). 309 tests; checked in the web preview. No rules or Firebase changes.
- (2026-12-16) — **Ledger Native, phase 3: nothing in the app hands off to Ledger** (`docs/NATIVE_EXPO.md` §2–3). Comms: Check Outlook & Teams on Ledger's `connections` server, the sweep's channels with Connect/Disconnect, Focus on replies, Quick capture's per-line fields (`core/commsMs.ts`). Prime's routine editor (`core/primeRoutine.ts`). Settings in Ledger's groups and Appearance (Dark/Light, Ledger/Ocean/Plum; `core/appearance.ts`). Plan takes `?week=`. 273 tests; checked in the web preview. No rules or Firebase changes. Microsoft's sign-in returns to the Ledger website, not the app; System appearance and an in-app sign-in return wait for a native build.
- (2026-12-16) — **Ledger Native, phase 2: nothing at Home hands off to Ledger** (`docs/NATIVE_EXPO.md` §2–3). Set up Home, People and Notifications (`core/homePeople.ts`); recurring responsibilities and ongoing forms, Move to Ongoing, Chase today (`core/homeForms.ts`); new lists, daily-task setup and repeats, several at once, the full + Add menu, checklist moves, watches and request photos (`core/homeLists.ts`); Ask Claude's remaining Home change kinds. 257 tests; checked in the web preview. No rules or Firebase changes. Still web-only: dragging checklist items or steps to reorder.
- (2026-12-16) — **Ledger Native, phase 1: nothing on Me hands off to Ledger** (`docs/NATIVE_EXPO.md` §2–3). The Friday/Sunday and quarter reviews (`core/reviews.ts`), Catch-up (`core/catchup.ts`), the nutrition and symptom forms (`core/nutrition.ts`), a body photo for any day, the challenge's sheets (`core/challenges.ts`) and Ask Claude (`core/assistant.ts`, `core/assistantApply.ts`), all tested (225 tests) and checked in the web preview. Ask Claude calls Ledger's existing `assistant` function; no rules or Firebase changes. Not yet native: a few Home changes Ask Claude proposes ("made in Ledger for now"), and Today has no "Yesterday needs finishing" entry into Catch-up (Calendar's Review day opens it).
- (2026-12-15) — **Ledger Native: the Me tab**, everything natively but the reviews, Catch-up, the nutrition log and the challenge's detail (`docs/NATIVE_EXPO.md` §2–3). Calendar, Progress and Goals behind one switch, as Ledger's; new goal, focus area, target weight, training target, life context and steps sheets; the weigh-in takes any day. Rules ported to `app/src/core/me.ts`, `goals.ts`, `progress.ts` and `calendar.ts`, with tests (164 in the app). A training session logged from the Calendar for an unplanned day no longer touches that day's plan, and a recorded session opens by its id.
- (2026-12-15) — **Ledger Native: the S&J tab** (`app/src/core/sj.ts`, tested; `(tabs)/sj.tsx`,
  `sj-record.tsx`, `sj-form.tsx`, `ui/ActionRow.tsx` shared with Today). Web rules and strings
  (index.html's Smith & Johnson block); `ledger_sj` writes build on the record; a page reads its
  Actions by `clientId`/`teamId`. Business in Comms opens Comms on Business. Checked in the web
  preview; no rules or Firebase changes.
- (2026-12-15) — **Ledger Native: the Home tab** (`app/src/core/home.ts`, tested;
  `app/src/data/home.ts`, `homeStore.tsx`). Membership confirmed from the server before anything
  at Home is read; the overview, filters, row ticks with Undo, the request sheet with Ledger's
  actions, new requests, lists, daily tasks, meals and ongoing tasks, each write key for key as
  Ledger's; his requests follow his Actions (live or fresh from the server only). No rules or
  server changes. Ships as an update.
- (2026-12-15) — **Ledger Native: the Comms tab** (`app/src/core/commsCentre.ts`, tested). Replies
  (today's sweep, add a name), the Communications Centre (search, Personal/Business, Needs me,
  Waiting, Follow-up, People, All with Closed), the conversation, matter, new-record and person
  sheets, and Quick capture, writing Ledger's records in Ledger's shapes; Add action from a
  record links it (and its S&J client or team). No rules or server changes. Ships as an update.
- (2026-12-14) — **Ledger Native: Prime's folding sections and daily reminder**
  (`app/src/core/primeReminder.ts`, tested). Plan and Move fold once resolved; Settings sets the
  shared Morning Prime reminder (first on: every day); the phone schedules its notifications
  two weeks ahead (none today once done) and opens Prime itself once a day. Ships as an update.
- (2026-12-14) — **Ledger Native: photos and PDFs** (`app/src/core/media.ts`, tested). Prime's
  body photo (a `photo` session, 900px JPEG as the web makes it), and an Action's Photos (up to
  four, full-screen viewer with Delete) and Files (PDFs to 5 MB in 700,000-character parts,
  written in one batch; opened with Quick Look). New native modules (expo-image-picker,
  expo-image-manipulator, expo-file-system), so it ships as a TestFlight build: build 5, the
  first started by the workflow, which needed a gitignored stand-in GoogleService-Info.plist
  on the runner so eas-cli can read the config (the real one is still EAS's file variable).
- (2026-12-14) — **Ledger Native: the Plan tab** (`app/src/core/plan.ts`, tested). A tab bar
  (Plan, Today) using iOS's own tabs, already in the app, so it ships as an update. The week
  switcher, Outcomes (add, edit, result, linked Actions, remove), the day rows with Ledger's
  summaries, readiness and calendar line, Meal ideas, and the Day Plan for any day.
- (2026-12-14) — **Ledger Native: the Day Plan and training** (`app/src/core/training.ts`,
  tested). The Day Plan sheet in Ledger's sections, a Health & fitness section on Today, and
  Ledger's activity form for padel, strength, cardio, mobility and HIIT, to log, finish later
  or plan. Ships as an update.
- (2026-12-14) — **Ledger Native: Prime's meals, weigh-in, Later and skipping the day**
  (`app/src/core/meals.ts`, tested; `prime.ts`). The food plan with ticks that keep the food
  diary in step, the weigh-in session, Later as Ledger's Prime Actions (which open their step
  and tick themselves off), and skipping the day with Undo. Ships as an update.
- (2026-12-14) — **Ledger Native: the full Action sheet**, in Ledger's order and with its
  rules (`app/src/core/sheet.ts`, tested): status, day, time, duration, reminder, checklist,
  category, S&J, Moves, goal, links, minimum version, private updates and notes, focus, Pin
  now, Delete with Undo. iOS's own date and time pickers (SwiftUI, already in the build), so
  it ships as an update. Photos and files on an Action come with the next native build.
- (2026-12-14) — **Ledger Native: Today finished** (decision above).
  - **Flow:** an Overview / Flow switch on Today, with the calendar's events among the
    Actions, all-day chips, the focus block, free time and the now line. An event opens read
    only, with a link to Google Calendar or Outlook.
  - **The Backlog:** a row on Today, and a sheet to bring things to today, tick them off or
    open them.
  - **The Lock Screen:** the Intention widget and the focus as a Live Activity
    (`expo-widgets`). It needs one build from the Mac.
  - **In Ledger too:** the focus block's place among events (decision above).
  - Tests: Ledger Native 49 (Jest), typecheck, e2e calendar 20, coach 29. The screens were
    checked in the design preview.

- (2026-12-11) — **The two-way calendar** (`docs/CALENDAR.md`; decision 2026-12-11).
  - Google and Outlook events show in Today's Flow (in their places, all-day ones as chips)
    and on Plan's day rows. An event opens read only, with a link to it.
  - Actions with a time, the focus block and timed training go to a "Ledger" calendar in
    each account. A move, rename or delete there comes back to Ledger.
  - Settings → Calendars: the accounts, which calendars show, and Sync now.
  - Ledger → calendars at once; calendars → Ledger every five minutes. Instant webhooks
    are a later step.
  - Tests: calendar (server) 39, connect 30, rules 835, e2e calendar 19.
  - **Deployed** in run 42 (2026-12-14).

- (2026-12-11) — **Reset Sprint: rename or remove a thing** (decision above). Checked in a
  headless browser (11 checks: rename, Escape, tick, remove, Undo, the focus following).
  Tests: execution 86.

- (2026-12-11) — **The Lock Screen, in Ledger's iPhone app** (`docs/NATIVE_MIGRATION.md` §12g).
  - An **Intention** widget for the Lock Screen: rectangular, and inline above the clock.
  - The **focus pinned** as a Live Activity with no timer, showing "on it for …". It ends
    when the focus is done or cleared, and is pinned again when Ledger comes back (iOS ends
    Live Activities after about eight hours).
  - Tests: native-shell 93. The Swift is checked by Xcode Cloud's build.
- (2026-12-11) — **Ledger Native: over-the-air updates** (`docs/NATIVE_EXPO.md` §6). The
  workflow's first run passed; it waits for the `EXPO_TOKEN` secret.

- (2026-12-11) — **Catch-up: Skip all days** (decision above). Checked in a headless
  browser:
  - 3 days waiting, skipped: the day with a status and journal kept them, and an
    already-closed day was untouched;
  - Undo restored all three records exactly;
  - with one day waiting, there's no skip button.

- (2026-12-10) — **Ledger Native, the Expo prototype of Today** (decision above). Code in `app/`.
  - Expo SDK 58, React Native Firebase 27 and Expo Router.
  - Today's rules are ported into `app/src/core`: ordering, tick off, moves, the why line,
    the focus record and timer, the focus block, and Morning Prime's routines and
    completion.
  - Unit tests: 34. Typecheck clean. `expo prebuild` for iOS runs, with the bundle ID and
    dynamic frameworks.
  - The screens were checked as a browser preview with made-up data, at 390px: Today, the
    Action sheet, Add, Morning Prime, key tasks, the focus block, focus, sign-in. The
    preview also drove tick, Undo, add and a Prime tick.
  - **On Shaun's iPhone (TestFlight), signed in, 2026-12-10.** Getting there:
    - local builds need Xcode 27 (SDK 58), and the Mac has 26.3, so it's built on EAS;
    - push was turned off: the focus alert is local, so no Push capability is needed;
    - the plist reaches EAS as the file variable `GOOGLE_SERVICES_PLIST`.
  - App Store Connect named it "Ledger Native (af838c)", because the name was taken.
- (2026-12-07) — **Strength: "A class"** (Shaun: "allow me to just note that I attended a
  class instead of list all the exercises").
  - The Strength sheet has a "What you did" switch: Exercises or A class. A class is its
    name (Body Pump, Spin), with no exercises to list.
  - It works when planning and when logging. It's saved as `className`, on the session or
    on the day's planned training.
  - It shows as "Class: Body Pump" on Today, in Flow and in the history.
  - Ask Claude's `log_training` takes `class_name`, and Claude's training log reads "Class:
    Body Pump".
  - Checked in a headless browser: switching, saving and reopening in Class mode. Server
    tests: assistant 111, assistant-full 53.
  - **Live once functions are deployed:** Claude's `class_name`.
- (2026-12-03) — **Tick off from the Backlog** (Shaun, with a screenshot: "allow the empty
  circle to be tickable").
  - In the Backlog sheet, a row's circle now marks the Action done. It uses the same
    completion code as Today, so pins, the focus and linked conversations follow.
  - The Action stays on its first day, so Following through counts it as done.
  - The row stays on screen, struck through with "Done", until the sheet reopens. Tapping
    the circle again reopens it, and the toast offers Undo.
  - The circle's touch target is 44pt.
  - Checked in a headless browser (local build, light theme): tick, toast Undo,
    tick-and-reopen, and the done Action gone after reopening.
- (2026-12-01) — **Who's cooking** (decision above). Tests:
  - server: `meals.test.js` 10 (new), `assistant-full.test.js` 53;
  - rules: 828;
  - e2e: `meals.test.js` 43, `assistant-full.test.js` 31.
- (2026-12-01) — **Ask Claude, full access** (decision above). Live once functions are
  deployed.
  - **Tests:**
    - Server: `assistant-full.test.js` 49 (new); `assistant.test.js` 111, updated for the rule.
    - e2e: `assistant-full.test.js` 31 (new: the real server on the emulator, so the server
      and the page agree); `assistant.test.js` 68.
  - **Caught by the new e2e and fixed:**
    - turning nudges off was held back;
    - Undo skipped an Action;
    - a changed checklist would have been held back.
- (2026-12-01) — **The week's meals at Home** (decision above). Live once the rules are
  deployed.
  - **Tests:**
    - Rules: 827 (19 new).
    - e2e: `tests/e2e/meals.test.js`, 35 checks, covering Shaun, Abi and the nanny at 390px,
      and Abi on a Mac.
- (2026-11-25) — **The coach** (decision above). Live once Firebase is deployed; the app
  parts are live on push.
  - **Tests:**
    - Server: `tests/functions/coach.test.js`, 29 checks; reminders 37 (5 new: the focus
      block's push).
    - e2e: `tests/e2e/coach.test.js`, 29 checks.
    - Rules: 3 new (`ledger_nudges` is server-only).
  - **Checked in the browser at 390px:**
    - the why line and its sheet field;
    - the focus block's step, sheet, Today card, Start, Flow band and link;
    - the Progress card;
    - the Settings switch.
- (2026-11-25) — **"ledger:" in Teams** (decision above).
  - `tests/functions/connect.test.js`: 30 checks (9 new).
  - Live once Firebase is deployed.
- (2026-11-23) — **aCcountable sync, Ledger's side** (decision above). Not live until the
  secret is set and Firebase is deployed (Current Task).
  - **Tests:**
    - Server: `tests/functions/accountable.test.js`, 37 checks.
    - Rules: 805.
    - e2e: execution 86 (5 new: the real endpoint refuses a tampered body and a wrong
      signature, accepts a signed day and writes it); assistant 68, offline 16,
      settings-sync 13, native-shell 90, goals 42.
  - **Checked in the browser:** both sessions on Today, meals with time and kcal, an
    aCcountable meal ticked without touching the diary, the read-only food, and a save
    keeping it.
- (2026-11-22) — **Native feel** (decision above).
  - **Tests:**
    - The suites that used browser dialogs now answer the sheet instead, via
      `tests/e2e/confirm-sheet.js`. It fails if the sheet is ever covered by another
      layer. That caught the sheet sitting under the household and partner portal;
      it is now fixed.
    - H25 read the server copy without waiting, a race; it now waits.
    - Every e2e suite passes: home 382, partner-sharing 209, native-shell 90,
      execution 81, assistant 68, comms-capture 50, goals 42, sj 25, action-files 24,
      offline 16, settings-sync 13, offline-start 8.
  - **Checked by script:**
    - No field under 16px on a touch screen.
    - No selectable button.
    - The confirm sheet: Cancel keeps, Delete deletes, and no browser dialog appears.
    - The tabs and Action sheet are pixel-identical before and after at 390px.
- (2026-11-18) — **Strength sheet** (decision above): checked in the browser, light and
  dark. Execution 81, offline 16.
- (2026-11-18) — **Action sheet reordered** (decision above). Every suite that uses the
  sheet passes: execution 81, sj 25, action-files 24, goals 42, comms-capture 50,
  offline 16, partner-sharing 209, assistant 68, home 382. One Home check (H9, Abi's
  notification setting) failed once on timing and passed on the re-run.
- (2026-11-18) — **Smith & Johnson tab** (decision above).
  - **New `tests/e2e/sj.test.js` (25 checks):** the sections and tiles, a client saved and
    shown live on a second device, an Action from the client's page, marking an existing
    Action, others untouched, linking a conversation, notes.
  - **Rules 802.** Every other suite passes unchanged: partner-sharing 209, home 382,
    assistant 68, execution 81, native-shell 90, comms-capture 50, goals 42,
    action-files 24, offline 16, offline-start 8, settings-sync 13.
- (2026-11-15) — **Checklists in Actions; skip Morning Prime** (decision above). action-files
  e2e 24 (4 new: a pasted list saved at once, a tick saved with when, Today's count live on
  another device, Save keeping the ticks). Execution 81, offline 16.
- (2026-11-15) — **The weekly review, tidied** (Shaun: "too messy").
  - **The week:** three number tiles (Actions done, moved a goal, waiting on others; or
    training days and Morning Primes for Sunday), then quiet lines. "N still open" folds
    into a list.
  - **The counts agree:** "moved a goal" now counts the review's own days, not the whole
    week.
  - **Outcomes** shows only when there are some.
  - **Your review:** one box to start; Wins, What didn't move, Patterns and Next week are a
    tap away, and stay once they hold text. A draft from Claude opens the ones it filled.
  - **Tests:** assistant 68 (now reading fields by name), goals 42.
- (2026-11-14) — **Offline** (decision above). New `tests/e2e/offline.test.js`, 16 checks:
  - the worker stores the shell;
  - Ledger opens offline, signed in, with his Actions and goals;
  - a tick made offline survives reopening and reaches the server when he's back online;
  - sign-out leaves no documents.
- (2026-11-14) — **Delete goal; the offline-start fix** (decision above).
  - offline-start e2e: 8 checks, 4 of which fail on the old code.
  - goals e2e: 42 (4 new: delete asks twice, gone everywhere, the quarter record kept).
  - settings-sync 13, native-shell 90.
- (2026-11-13) — **Me: where each goal stands** (decision above). goals e2e 38 (3 new: the period
  and week lines, no repeated linked-action line, Progress → Your goals). Browser at 390 and
  1280: Progress, Goals, and the pages of a weight goal and a training goal.
- (2026-11-12) — **PDFs on Actions** (decision above). New `tests/e2e/action-files.test.js`, 20
  checks: add, the exact bytes, live on a second device, the viewer draws every page, a
  1.6 MB file in four parts read back whole, non-PDFs and over 5 MB refused, delete with its
  parts. Rules 797 (3 new).
- (2026-11-12) — **Morning Prime: a step for later** (decision above).
  - Browser: Later on one step; Finish the rest later (Prime closed, 8 Actions); tapping the
    sweep's Action opens the sweep; ticking an Action marks its step done; Undo removes
    the Action; a tick in Prime ticks the Action off.
  - native-shell e2e re-run.
- (2026-11-11) — **Deploy fix: `MS_CLIENT_ID`.** The Deploy Firebase workflow failed with
  "no value for MS_CLIENT_ID". The CLI doesn't use a param's default when it can't prompt.
  The workflow now always writes `MS_CLIENT_ID` (`not-set` unless the variable is set) and
  `APP_URL`. Shaun: run Deploy Firebase → Everything again.
- (2026-11-11) — **Me → Goals rebuilt; the quarter review** (decision above).
  - Tests: rules 794 (8 new: `ledger_quarters` owner-only), remind 32 (5 new: the quarter
    prompt), goals e2e 35 (12 new: This week, the goal page with a value added, a quarter
    closed through Firestore and seen live on the Mac).
  - Browser: the strip; a goal's page (chart, a value added, effort bars, history, edit
    and back); a quarter closed end to end (carry, drop, achieve, a Q1 goal added, the
    record, the Today card clearing); `?open=review-quarter`. Light and dark at 390px.
- (2026-11-11) — **Weekly reviews + goal line** (decision above). Ask Claude end-to-end 68 (6
  new: the draft from the review link to approval, under the rules); assistant 111;
  remind 27 (6 new: the review prompts). Browser: the Friday and Sunday reviews (evidence,
  outcome results, a measure saved, approve, Plan next week), the goal line on Plan and in
  the Wind-down, the Today card clearing once approved.
- (2026-11-11) — **Outlook & Teams in the sweep** (decision above). connect.test 21 (stand-in
  Microsoft), rules 786 (5 new), comms-capture 50 (8 new: button, mapping, no duplicates).
  Not tried against real Microsoft: that needs Shaun's app registration.
- (2026-11-11) — **Reminders** (decision above). remind.test 21 on the Firestore emulator:
  minute, once, days, timezone (Dubai), skip-when-done for each built-in, grace window,
  Actions (done, other days, re-arm, moved). Added to the deploy workflow's test gate.
  Browser: Settings sheet, Remind me with shortcuts, row meta, `?open=prime|sweep`.
  Regression: execution 81, native-shell 90, partner-sharing 209.
- (2026-11-10) — **Fix: Comms sweep channels reset to the defaults.** The presets listener
  rebuilds presets field by field and had no line for `sweepChannels`. The list saved, but
  other devices and reloads never read it back, and their next presets save wrote the
  defaults over it. It now reads `sweepChannels` and keeps any field it doesn't name
  (`PRESET_NAMED`), so a new preset can't be lost this way again. settings-sync 13 (4 new;
  3 fail on the old code). Shaun needs to enter his channels once more.
- (2026-11-10) — **Replies: each channel folds.** The channel heading is a button with a
  chevron, wherever the list appears (Comms, the sweep, the Replies Action). The choice is
  remembered per device (`ledger_sweep_folded`). Until he chooses, a channel with everyone
  replied to starts folded. Browser-checked; comms-capture 42.
- (2026-11-09) — **Prime Plan order = Day Plan order** (decision above). Browser-checked:
  default, saved old order (moves) and a custom order (kept), with the intention box under
  its step. Execution 81.
- (2026-11-09) — **Mind Dump + widget Quick add** (decision above). Browser-checked: Quick
  add opens on Mind Dump and the saved Action is `mind`, with its own icon. native-shell 90
  (adds: `left`, and Quick add from the widget link). assistant 107. The Android widget
  classes compile (javac against android-36). Swift was reviewed by eye; no Swift compiler
  here.
- (2026-11-07) — **Journal in Review/Catch-up** (decision above). Browser-checked: two
  prompts and typing give "Went well: …" and "Tomorrow: …"; closing the day stores them as
  the day's notes.
- (2026-11-06) — **New-build offer now reaches an app left open.** Shaun saw no "New
  Ledger build available". Before, the check ran only at start and on return to the
  foreground (10-minute floor), and an offer held back by an open sheet or typing waited for
  the next check. Now the site's own `buildInfo.js` is asked every 2 minutes while the app is
  visible (GitHub still at most every 10), on window focus too, and a held-back offer
  appears once the sheet closes or typing stops. Browser-checked on a fake clock;
  native-shell 87.
- (2026-11-06) — **Undo in the exercise editor**: removing an exercise or a set shows the
  app's Undo toast ("T-Bar Row removed · Undo") for 5 seconds, putting it back in its
  place with its sets. Browser-checked; undo after the sheet has closed does nothing.
- (2026-11-06) — **Training: Save and finish later** (decision above). Browser-checked: save
  half a workout from Flow, reload, carry on, log it (one session, plan Recorded, no stray
  fields); an unplanned HIIT from Quick log joins today's plan in progress. Execution 81.
- (2026-11-06) — **Per-set strength logging** (decision above). Browser-checked: an old
  3×12 at 20 kg record opens as three sets; varied sets, Add set, remove a set and save
  all round-trip. Functions tests: assistant 107. The server change needs a functions deploy.
- (2026-11-06) — **Flow multi-select** (decision above). Browser-checked at 390 and 1280:
  After this on Padel, Move after… to an untimed step, a group drag, Tomorrow, and
  persistence through a reload. Execution 81.
- (2026-11-06) — **Replies in Comms, as an Action, per name** (decision above). Tests:
  comms-capture 42 (the Action made and done, Move to Comms, live across devices); execution 81,
  partner-sharing 209, settings 9, goals 23, native-shell 87, assistant 62.

- (2026-11-04) — **Comms sweep** (decision above). Tests: comms-capture 36 (the sweep from the
  phone, stored on the plan, no conversation made, live on the Mac); execution 81,
  partner-sharing 209, settings 9, goals 23, native-shell 87, assistant 62.

- (2026-11-03) — **Android: widgets and the focus countdown** (decision above). Java compiled
  against the Android 16 framework here; native-shell e2e 87. Needs an app build.

- (2026-11-03) — **Home's top and collapsing headings** (decision above). Tests: rules 781,
  Home e2e 382 (H27), functions assistant 102; partner-sharing 209, assistant e2e 62,
  comms-capture 30, native-shell 86, goals 23, settings 9, execution 81.

- (2026-11-02) — **Keep in touch** (decision above): People in Comms, the person sheet
  (rhythm, category, note, linked conversations, Spoke today, pause), Today's line, a
  "Keep in touch with" picker on a conversation, and Claude's `list_people` / `log_spoke`.
  Rules: `ledger_people` owner-only (rules 756). Tests: functions assistant 98, e2e
  assistant 62, comms-capture 30; execution 81, partner-sharing 209.
- (2026-11-02) — **Comms: close a conversation.** Closed joins the state chips in a
  conversation's detail (before, there was no way to close one off there).

- (2026-11-02) — **Home: a request on your day can be ticked from Home.** Its circle (and
  Done in its sheet) ticks the linked Action, which marks the request done, so the two
  agree; with the Action gone, the request itself is marked done. Before, the circle was
  inert and the sheet had no Done. Home e2e 364 (H21b).
- (2026-11-01) — **Review screen lists every Action of the day.** Open first, then those
  marked not done, disrupted or partly done (each with Done · the next day · Another day),
  then the done ones, which still open to edit their date or status. Moving a not-done or
  disrupted Action to today or later plans it again.
- (2026-11-01) — **One review screen; Wind-down simplified** (decision above). Tests:
  partner-sharing 209, settings 9, execution 81, and a browser run of each entry point.
- (2026-11-01) — **Catch-up: log the planned session** (Shaun: "I can't log the planned
  activity as completed"). Each session planned that day and not yet logged shows as a
  row: **Done as planned** logs it from the plan's details and ticks it on the plan, in one
  tap; **Edit first** opens the form filled from the plan. Both come back to Catch-up.
  Before, "Logged" only offered a blank session that never ticked the plan.
- (2026-11-01) — **Keyboard: Done and Return** (Shaun, from the iOS app).
  - One-line fields show iOS's blue "done", which closes the keyboard; quick capture says
    "next".
  - Fields of several lines (the intention, notes) keep Return for a new line. In the
    iPhone app the bar above the keyboard, with its Done, shows for them (the Keyboard
    plugin's `setAccessoryBarVisible`, already in the app: web only, no rebuild).
  - Leaving Morning Prime's intention keeps it, without completing Morning Prime.
- (2026-11-01) — **Ask Claude phase 2: logging, and the rest of Ledger** (§13).
  - Logs for training, weight, steps, food (as written), goal numbers, notes, intentions,
    conversations and Life Context. They save at once with Undo; anything replacing
    something waits for review.
  - Reads for health, goals, the week and Comms, plus "what's missing". Changes to goals,
    outcomes and conversation states, for review. His Home's tools too.
  - **Tests:** functions assistant 92, e2e assistant 60.
  - **Then the same day:** "here's what I did" checks before writing; duplicate guards on
    the server; corrections and removals for review; certain tick-offs saved at once.
- (2026-10-31) — **Goals and the week, phase 1** (`docs/GOALS_AND_REVIEW.md` §9).
  - Me → Goals: Business and Personal; year goals with 90-day goals; number measures;
    priorities carried over (area asked once); achieved/dropped, never deleted.
  - Plan → Outcomes (`ledger_weeks`), Moves on Actions, the outcome line on Today, and
    key tasks started from the week's outcomes.
  - **Rules:** `ledger_weeks` owner-only. **Tests:** rules 751, goals 23 (new), home 360,
    partner-sharing 209, native shell 83, assistant 33, comms 24, settings 9, execution 81.
- (2026-10-31) — **Morning Prime as a focus, pinned; Plan and Move fold** (Shaun).
  - Current Focus `type: 'prime'` (today's, until completed). It is in the focus picker
    first, on the widget, and in the full screen. Done opens it on Today.
  - "Pin now" sends Morning Prime and its progress to the phone.
  - Plan (with the intention) and Move fold separately; each device remembers which.
  - **Rules:** `focusShape` allows `prime`. **Tests:** rules 743, push 61, native shell 83,
    execution 81, settings 9.
  - **Needs:** "Deploy Firebase" (the rule, and the focus notification's link).
- (2026-10-30) — **Ask Claude at Home for Abi.** (Logged in Decisions.)
  - `functions/assistant-home.js`: her Home-only tools and proposals.
  - `index.html`: "Plan" on her Home; apply and Undo as her.
  - `firestore.rules`: each person's own proposals.
  - **Tests:** rules 741; assistant 47; Home e2e 360 (H26); execution 81 (a non-admin at
    Home is refused); partner 209; native shell 83; Ask Claude e2e 33.
- (2026-10-30) — **Daily tasks at Home.** (Logged in Decisions.)
  - **Server:** `functions/daily.js`, plus `onDailyTick`, `onDailyWritten` and
    `onDailyRepeatWritten`.
  - **Rules:** `ledger_home_daily` and its repeats; a day's list as a second route to
    creating a request.
  - **App:** the Daily tasks section, the day sheet, setup, repeating tasks.
  - **Tests:** rules 736 (35 new); functions: daily 23; Home e2e 347 (H25); partner 209,
    native shell 83, execution 81.
  - **Needs:** "Deploy Firebase", everything.
- (2026-10-30) — **Food Plan sheet's foot (Shaun).** Done is the one big button, on its
  own below a rule; "No meals to plan today" sits well below it and shows only when nothing
  is planned; Add is outlined, so Done is the sheet's primary.
- (2026-10-29) — **Photos, stars, moving items on, the + menu, status.** (Logged in
  Decisions.)
  - **Tests:** rules 701; functions: assistant 33; Home e2e 329 (new H24).
  - **Checked in the browser:** + → Focus timer (new and existing), Quick log from Plan,
    the Action status buttons.
  - **Fixed on the way:** a new Action given an id up front (pinned or focused) was
    not saved in the local-only fallback.
- (2026-10-29) — **The focus timer full screen, and as a Live Activity.** (Logged in
  Decisions.)
  - **Web:** `#focusFull`, with the Screen Wake Lock.
  - **iPhone:** `FocusLiveActivity`, `LedgerWidget.focusActivity`, `endFocusActivity` and
    `keepAwake`, and `NSSupportsLiveActivities`.
  - **Tests:** native shell 83; execution 81.
  - **Checked in the browser:** no timer, running, "Time's up"; phone sizes, side-on
    and desktop; light and dark.
  - **Not verified here:** the Swift compiles (the Xcode Cloud build checks it).
- (2026-10-29) — **Xcode Cloud set up, with TestFlight; build 7 succeeded.**
  - **In the repository:** the shared App scheme, and `ci_post_clone.sh`.
  - **Shaun's settings:** the Default workflow (`main`, changes to `native/` only), and
    the four `FIREBASE_*` variables.
  - Build 7 carries the focus timer and the widget countdown, the code that was to be
    build 5.
- (2026-10-28) — **Admins tick off others' Home requests; tap a title to edit; request
  sheet order.** (Logged in Decisions.)
  - **Tests:**
    - rules: 681;
    - functions: Home 63;
    - Home e2e: 311 (new H23);
    - Partner: 209;
    - native shell: 74;
    - execution: 81.
  - **Renaming a request between Abi and Magda:** it already worked in the data rules
    and end to end. The way in is now the title itself, which was the missing piece.
  - **Deploy:** "Deploy Firebase", everything.
- (2026-10-28) — **Food Plan order and delete; training in Focus; the focus timer.**
  (Logged in Decisions.)
  - **Tests:**
    - rules: 674;
    - functions: push 61, Home 62;
    - native shell: 74 (the timer's alert on iPhone and Android, stand-in bridge);
    - Home: 299;
    - Partner: 209;
    - execution: 81;
    - Ask Claude: 33;
    - settings: 9.
  - **Checked in the browser:** Food Plan drag, delete and Undo; focus on Strength,
    then each exercise; the timer counting down, and "Time's up".
  - **Also fixed:** the planned-meal sheet wrote the meal's text into markup; it is now
    set as a value.
  - **To do (Shaun):**
    - run "Deploy Firebase", everything;
    - make app build 5 (iPhone; Android when Magda's is next built).
  - **Not verified:** the Swift and the alert on a real phone.
- (2026-10-28) — **Home: admins edit any checklist; "tell me when ticked / done".**
  (Logged in Decisions.)
  - **Tests:**
    - rules: 669;
    - functions: Home 62, push 59;
    - Home e2e: 299;
    - Partner: 209;
    - native shell: 67;
    - execution: 81.
  - **Deploy:** "Deploy Firebase", everything (rules, plus the new `onHomeItemWritten`).
- (2026-10-27) — **Colours (Ocean/Sky, Plum/Coral) and Today on cards.** (Logged in
  Decisions.)
  - **Checked at 390px:** Today and Flow, before and after, in all six versions; every
    tab in Ocean and Coral; Settings → Appearance; wide Today and Flow at 1280px.
  - **Tests:** Home 291 (adds the Colour choice in Abi's portal and Maria's app),
    Partner 209, native shell 67, Ask Claude 33, settings 9, Comms capture 24,
    execution 81.
  - Website only. Nothing to deploy to Firebase, and no app build.
  - **Follow-up (2026-10-28, Shaun):**
    - every Today card now lines up: Health & fitness was set in by an older margin;
    - Wind-down's gap matches the rest;
    - the Today section is titled **Comms**, so "need you · waiting" fits.
- (2026-10-27) — **Home: pass to yourself; ongoing Updates and "Waiting on".**
  (Logged in Decisions.)
  - **Tests, all passing:**
    - rules: 651;
    - functions: Home 55, push 59;
    - Home e2e: 287 (new H22);
    - Partner: 209;
    - native shell: 67;
    - Ask Claude: 33;
    - execution: 81.
  - **Deploy:** rules and the new `onOngoingUpdateCreated` function.
- (2026-10-27) — **Claude in Ledger, phase 1.** (Logged in Decisions.)
  - **What:** the `assistant` function, its rules, the + menu, the Ask Claude sheet, and
    the review card with Apply, held rows and Undo.
  - **Tests, all passing:**
    - functions (stand-in Claude): 29;
    - rules: 623;
    - Ask Claude e2e: 33;
    - execution: 81;
    - native shell: 67;
    - Home: 256;
    - Partner: 209;
    - Quick capture: 24.
  - **`privacy.html`** now says that requests go to Anthropic.
- (2026-10-27) — **Vercel storage cleared.** (Shaun, with the CLI.)
  - Ledger is down from 135 deployments to the one in production.
  - mp-dashboard-beta-v2's old deployments are removed.
  - The merged branches `feature/native-apps`, `-push` and `-widgets` are deleted.
  - Settings now: Ignored Build Step "Only build production"; retention 1 day
    (canceled, errored, pre-production) and 1 week (production).
  - `.vercelignore` trims each deployment to what the site serves.
- (2026-10-27) — **Exercise names: suggestions, near-miss check, merge in Settings.**
  (Logged in Decisions.) Checked in the browser end to end; native shell 67, Home 256,
  settings 9.
- (2026-10-27) — **Reset Sprint: drag to reorder.** (Shaun's request.)
  - Each thing has a drag handle; Next follows the new order, and the focus stays put.
  - Something added shows at once, with the field kept open for the next one. Before,
    it appeared only after leaving the field.
  - Checked in the browser; execution e2e 76, native shell 67.
- (2026-10-27) — **Strength: exercises by name alone.** (Shaun's request.)
  - Each row is the name, with **Sets** to open sets, reps and weight when wanted; a row
    that already has numbers shows them.
  - Return adds the next exercise, and a pasted list becomes one exercise per line.
  - The form edits copies, so the stored session changes only on Save.
  - Checked in the browser (names only saved; one with 3 × 8 at 60 kg kept); native
    shell 67.
- (2026-10-27) — **Key-task stars and a Flow widget (build 4); "Move what's left after
  this" in Flow.** (Logged in Decisions.)
  - **Tests:** native shell 67, and the bulk move checked in the browser.
  - **Not verified here:** Swift isn't compiled, and the look is checked in Xcode.
- (2026-10-27) — **Widget: status in Settings, and a refused update is retried.** Shaun's
  widget stopped showing new Actions (a Home request's Action was missing) though the app
  was open. The cause isn't found yet. Two changes:
  - **Retry:** a send the app refuses is no longer remembered as sent; the next render
    tries again.
  - **Settings → Home Screen widgets** (iPhone app only) shows "Updated 09:51 · 4
    Actions", or "Not updated at …" with the reason. Tapping it sends today again.

  Tests: native shell 62.
- (2026-10-27) — **Widget stuck on "Waiting for today's Actions": fixed.**
  - **Cause:** Settings showed it. "Loaded" was set only by a snapshot the server had
    confirmed. After the app comes back from the background and reconnects with nothing
    changed, that confirmation arrives as a metadata-only change, which wasn't asked for.
    Plans, Actions and challenges could stay unconfirmed for the whole session.
  - **Fix:** those three listeners now use `includeMetadataChanges` (`confirmedSnapshot`),
    only to set the flag, never to redraw. The widget also goes ahead once its data has
    arrived at all: there is no offline cache, so anything held came from the server.
  - **Tests:** the exact phone state couldn't be reproduced on the emulator. Native shell
    62, Home 256, Partner 209, Quick capture 24, settings 9, push e2e 76.
- (2026-10-27) — **Flow's now line follows what is done.** (Logged in Decisions.)
  Checked in the browser; native shell 58 and Home 256 pass.
- (2026-10-27) — **Flow: Actions stay where they are dragged around a Reset Sprint and
  timed items.** (Logged in Decisions.) Reproduced and fixed in the browser: below
  Strength, between the sprint and Strength, after a reload, and with Move up/down.
  Native shell 58 and Home 256 pass.
- (2026-10-27) — **Health & Fitness opens where it should; the Day Plan no longer slides
  sideways.** (Logged in Decisions.) Tests: native shell 58, Home 256, Partner 209,
  Quick capture 24, settings 9. The sideways drag needs Shaun's check on the iPhone.
- (2026-10-27) — **Food Plan adds stay open; key-task field stays above the keyboard.**
  (Shaun's report.)
  - **Food Plan:** the new-meal field and **Add** sit on one row. After Add or Return,
    the meal is saved, the field clears, and focus and keyboard stay for the next meal.
    Several lines pasted or typed become several meals (up to 20), using the "Several
    at once" parsing.
  - **Any open sheet:** when the view shrinks (the keyboard opens), the focused field is
    scrolled into view. Before this, the key-task field sat under the keyboard.
  - **Tests:** reproduced in a 390×500 view (field at 692px before, 374px after). Home
    256, native shell 58, Partner 209, Quick capture 24, settings 9.
- (2026-10-27) — **Focus widget, Morning Prime's full name, snapshot version 3.**
  - `index.html`: `widgetFocus`, `prime.short`, and `?view=focus` opens the picker.
  - New `FocusWidget.swift`, added to the LedgerWidget target
    (`native/scripts/add-ios-focus-widget.rb`).
  - Build 3.
  - **Tests:** native shell 58 (a focus set on the Mac reaches the widget; a focus on a
    finished Action never does; short counts; the picker link), Home 256, settings 9.
  - **Not verified here:** Swift isn't compiled, and the UX pass on device is Shaun's.
- (2026-10-26) — **Requests: admins edit any open request; Move to Ongoing clears the
  date; Today widget version 2.** (Logged in Decisions.)

- (2026-10-26) — **Native notifications, app links and the iOS Today widget merged**
  (`feature/native-push` → `main`), after Shaun verified them on his iPhone.

- (2026-10-26) — **Native apps Phase 2, web and server side** (on `main`):
  - **Rules:** `fcmShape`.
  - **Sender:** `sendPushToUser` sends an app device by FCM, with the same payload, an
    Android channel by kind, and collapse by tag. A dead token is removed, and there is
    an off switch.
  - **`index.html`:** Settings → Notifications for "this app", a tap opens the link,
    token refresh, and sign-out removes the device.
  - **Links:** AASA, assetlinks and the `vercel.json` header.
  - **Tests:**
    - rules 606;
    - functions 47 / 37 / 59;
    - push e2e 76;
    - native shell 50;
    - Home 240, Partner 209, Quick capture 24, settings 9.
  - **Deploy:** Shaun runs "Deploy Firebase", Everything.

- (2026-10-26) — **Home: ongoing tasks.**
  - **What was built:**
    - the rules (`ledger_home_ongoing`, `ongoingId` on requests), plus an index;
    - in the app: the Ongoing section, the task sheet, Add steps, drag to reorder,
      Mark finished / Reopen, Move to Ongoing, and "Part of" on steps and Actions.
  - **Tests:**
    - rules 593;
    - Home e2e 240 (H20);
    - Partner 209 (a fixed-pause race in check 9 now polls), Quick capture 24, native
      shell 39, settings sync 9, functions 47 / 37 / 49, push 76.
  - **Deploy:** Shaun runs "Deploy Firebase" (Rules and indexes).
- (2026-10-26) — **The Today widget's web side is on `main`** (6781ce2). It is inert on
  the web; native shell 39, Home 201.

- (2026-10-26) — **"Deploy Firebase": a manual GitHub workflow.**
  - `.github/workflows/deploy-firebase.yml`: tests, then deploys everything, rules and
    indexes, or functions.
  - `scripts/setup-github-deploy.sh`: a one-time Cloud Shell setup (service account,
    roles, Workload Identity pool).
  - Runbook: `docs/DEPLOY_FROM_GITHUB.md`.
  - **Live, 2026-10-26:**
    - Shaun ran the setup;
    - run #2 deployed everything from `600554a` (tests passed, then rules, indexes
      and functions).
  - **Run #1 failed:** a region pasted with a terminal's trailing "%". The workflow
    now names a mistyped setting instead of deploying it.

- (2026-10-25) — **Home: checklists in the Action; "Why it matters"** (87c3122).
  - **Checklists:** an Action from a checklist request shows and ticks the list in its
    sheet, with "n of m items" on Today.
  - **"Why it matters":** on new, several and recurring requests; shown in the request,
    the Inbox and the Action.
  - **Changes:** rules (`homeWhy`), and `recur.js` copies it.
  - **Tests:**
    - rules 560;
    - functions 47 / 37 / 49;
    - Home e2e 201 (H18, H19);
    - Partner 209, Quick capture 24, native shell 28, settings sync 9, push 76.
  - **Deploy:** Shaun deploys rules and functions.
  - **Next:** the design for ongoing tasks, `docs/HOME_ONGOING.md`, for review.

- (2026-10-24) — **Fix: the Claude conversation link now follows the account.**
  - **What was wrong:** it was saved in `ledger_meta/presets`, but the presets listener
    didn't read it, so other devices never saw it. Worse, any other presets save on
    such a device (week start, routines) erased it.
  - **Fix:** the listener now reads it.
  - **Tests:** `tests/e2e/settings-sync.test.js` (9: phone and Mac, set, survive
    another save, clear). Without the fix it reproduces the bug. Home 183, Partner
    209, Quick capture 24.

- (2026-10-23) — **Native apps Phase 1: iOS and Android shells** (`feature/native-apps`,
  not merged).
  - Capacitor 8 projects in `native/`, loading production, with Ledger's icon and splash.
  - Safe areas, the status bar, the keyboard, Android back, and the offline page.
  - Native hooks in `index.html`, inert on the web.

  Tests:
  - `native-shell` e2e 27 and offline page 13;
  - web screenshots byte-identical to `main`;
  - regression suites green (rules 553, functions 131, Home 183, Partner 209, Quick
    capture 24, push e2e 76).

  Not compiled here (no Apple tools; Google's SDK downloads are blocked in this
  environment): on Shaun's Mac.

- (2026-10-23) — **Native iOS and Android apps: architecture and migration audit**
  (`docs/NATIVE_MIGRATION.md`):
  - the recommendation (Capacitor, loading production);
  - feature-by-feature preservation and adaptation;
  - widgets (snapshot contract, freshness, interactive completion);
  - background limits, native push, deep links, auth, offline;
  - modularisation (targeted seams only);
  - a six-phase roadmap with acceptance criteria and rollback;
  - the first milestone, and what Shaun needs to prepare.

  No product code changed.

- (2026-10-22) — **Home: anyone adds a task of their own** (see Decisions). Add →
  "Something I'll do"; Me in For on every form; Asked by for in-person instructions.

  Tests:
  - rules 553;
  - engine 47, recurrence 35, push 49;
  - Home e2e 183 (H17: the nanny's own task, an in-person one, several, a recurring
    one, and Shaun's own not in his Inbox), at 390 and 1440;
  - Partner Sharing 209, push e2e 76.

  **Needs rules and functions deployed** (the live rules refuse a task for yourself).

- (2026-10-22) — **Home: Recent updates can be hidden, and cleared with Undo** (see
  Decisions).

  Tests: Home e2e H16 (hide, remembered, clear, Undo, kept after Undo, a newer update
  returns, All activity intact) at 390, 1100 and 1440; Home 162.

  **Also fixed:** on screens 1024px and wider, every Home row was about 280px tall.
  The wide Actions rule gave titles a 240px flex basis, which in Home's stacked rows
  became their height. Rows are now 58px, with a test guarding it.

- (2026-10-22) — **Communications categories, and records ready for tags.**
  - Every new conversation is Personal or Business; existing ones stay unset until
    chosen.
  - The All | Personal | Business switch works with the filters, counts, search and
    Matter grouping, and is remembered per device.
  - Quick capture has a list category and a per-line override.
  - New records carry `tags: []`.

  Tests:
  - local QA: 42 checks at 320, 390, 900 and 1440, in both themes;
  - `tests/e2e/comms-capture.test.js` now 24 checks (a Business batch, the
    Mac's filter, a category set on the Mac shown on the phone, an existing record not
    reclassified, Abi refused);
  - Home 152, Partner Sharing 209, push 76, navigation 27.

  No rules, indexes or functions change; Vercel only.

  **Also fixed:** the recurring-responsibility form's delayed focus no longer takes
  the cursor from a field already being typed in. It caused an intermittent H15
  failure, where the checklist text ended up in the title.

- (2026-10-22) — **Unified tab headers, and Communications quick capture.**

  Tests:
  - header measurement: 5 tabs × 7 widths × 2 themes;
  - quick capture locally: 30 checks, at 320, 390, 900 and 1440;
  - `tests/e2e/comms-capture.test.js`: 18, covering two of Shaun's devices, a partial
    failure and retry, and Abi refused;
  - regression suites green.

  No rules, indexes or functions change; Vercel only.

  **Also fixed:** the sign-in screens' delayed first-field focus no longer moves the
  cursor while someone is typing. It had once put a password into the email field, and
  it caused the intermittent H12 failure.

- (2026-10-22) — **Fix: Home flashing (and its tab dot).**
  - **Cause:** any refused Home read restarted all of Home's data 4 seconds later.
    Until the new rules are deployed, the recurring-responsibilities read is
    refused, so Home blanked and reloaded every 4 seconds.
  - **Fix:** each read now retries on its own, backing off to two minutes, and never
    clears the others.
  - **Verified:** reproduced against the live (undeployed) rules; fixed. Home e2e
    152.

- (2026-10-22) — **Recurring responsibilities (M4):** `functions/recur.js`
  (`onRecurringTick` hourly, `onRecurringWritten`), the template rules, the claim rule
  and late done. In the app: the form, the Recurring section and sheet (Edit, Pause,
  End), the repeat mark, "I'll do it" and Missed.

  Tests:
  - recurrence engine 35 (new);
  - Home engine 43, push 49;
  - rules 547 (33 new);
  - Home e2e 152 (26 new);
  - push e2e 76: real generation through the Functions emulator, one notification,
    and no duplicate on pause/resume.

  Also fixed, found while testing:
  - **The Partner Sharing step H flake** (about 1 run in 3). It was a real race:
    tapping "Waiting" focused "Waiting on" 30ms later even when a person had already
    moved on, so a private update typed quickly landed in "Waiting on". The delayed
    focus now never takes focus from another field. Five runs green since.
  - **The functions now use the modular `FieldValue`.** In the Functions emulator,
    `admin.firestore.FieldValue` was undefined, so occurrences failed to generate.
- (2026-10-22) — **Checklists in Home requests (M3):**
  - "Shopping or checklist", live "3 of 8 items", tick, edit, paste a list, drag to
    reorder, "Ticked · N";
  - Done with items left asks first.

  Tests: rules 514 (26 new); Home e2e 126 (17 new). That includes two people ticking
  at once and Shaun's read-only view.
- (2026-10-22) — **Navigation redesign (M1) and Home screen + Add several tasks (M2):**
  - five tabs, the Me switch, a Comms tab, and a Home tab for Shaun, Abi and the nanny;
  - bulk entry, with one summary push per person.

  Tests:
  - rules 488 (15 new);
  - engine 39 (8 new);
  - Home e2e: 109, at 390 dark and 1440 light;
  - navigation QA: 27 checks at 320, 390, 900 and 1440;
  - Partner Sharing 209;
  - push 73, including one push for a three-request list.

- (2026-10-22) — **Create an account from the sign-in screen,** plus clearer wording:
  - a failed sign-in now says "New here? Create an account";
  - "already an account";
  - reset: "no email is sent if this email has no account".

  Home e2e 80 (7 new), Partner Sharing 209.

- (2026-10-19) — **Done, straight from a request:** Partner Sharing (Inbox and sheet,
  with Undo) and Home. No rules or functions change: it uses the existing owner status
  write and its "status" entry. Partner Sharing e2e 209 (8 new; 320, 390 dark, 1440
  light) and Home e2e 73.

- (2026-10-18) — **Home (Household Requests, Phase B):**
  - rules (473 tests: 93 new);
  - push engine and migration (31 new, push 49);
  - the app for Shaun, Abi and the nanny;
  - Home e2e, three browsers: 73, at 390 dark and 1440 light;
  - push e2e: 72, including Home pushes through the real triggers and the migration run
    by the Functions emulator, announcing nothing.

  Regression green: Partner Sharing 201, completed Actions 24, Life Context 23, Calendar
  18, overflow 0. Found and fixed in testing:
  - Home's reads now wait for a server-confirmed membership, and retry if refused;
  - the new-request form wrongly reported "offline" outside Shaun's Ledger;
  - the migration's copied history would have re-announced old requests.

  **Needs deploying:** rules, index and functions.

- (2026-10-18) — **Phase A verified on Shaun's devices** (his confirmation,
  2026-10-18): rules and functions deployed; Calendar rings, on-behalf requests (and
  their "Abi sent a request" notification), deletion and the selected-date fix.
- (2026-10-18) — Completed Actions: the collapsed Completed group in Overview (Order
  and Groups) and Hide/Show completed in Flow. QA 24/24 at 390 and 1440, dark and
  light (incl. real drags: completed slots kept in `actionOrder` and the flow, reopen
  returns to its place, preferences survive a reload, no status changed); normal
  screens pixel-identical; overflow 0; Partner Sharing e2e 201 (390 dark, 1440 light;
  its sign-in checks now look for an open Action, and its "another day this week"
  fixture no longer fails on Sundays), push e2e 67. Household Requests design written
  (`docs/HOUSEHOLD_DESIGN.md`) — not implemented.

- (2026-10-16) — Phase A follow-up: on-behalf requests now notify Shaun exactly as
  if Abi had sent them (engine 49, push e2e 67: the iPhone that typed it, the Mac
  and the Samsung all get "Abi sent a request"; Abi nothing). The Calendar's
  selected date keeps its gold fill when the day has activity (was an inline tint
  hiding an ink number; contrast now 9.7 dark / 5.3 light). **Needs functions
  deployed** as well as the rules.
- (2026-10-16) — Phase A: Life Context on the Calendar; requests recorded on Abi's
  behalf; confirmed soft deletion of requests. Rules 380 (58 new: on-behalf
  create/forgery/provenance, delete permissions, frozen deleted requests, renewal
  and Updates after deletion); push engine 46 (3 new: on-behalf and deleted stay
  quiet); Partner Sharing e2e 200 (34 new, OB1–OB6 and DEL1–DEL6, incl. one
  Action from a double tap, stale-device writes refused, Abi denied
  `ledger_life_context`) at 390 dark and 1440 light; push e2e 66; Calendar QA
  17/17 (320, 390 dark/light, 1440); Life Context QA 23; normal-data screens
  pixel-identical, overflow scan 0. **Needs the rules redeployed** (functions
  unchanged). In 7 Partner Sharing e2e runs at 390 dark: one owner console error
  "request sync failed" with no detail (the sync error now logs its code), and one
  run stopped in the existing private-update step (Add button stayed disabled);
  neither in the new steps, neither reproduced.

- (2026-10-15) — Life Context (records, Quick log, Wind-down / Review day / Catch-up
  step, Progress context row, handoff evidence) and the mobile horizontal-overflow
  fix (Today, Day Plan, Catch-up, Review day, Flow, date inputs). Life Context QA
  23/23 (320 and 390 dark, 390 light, 1440); overflow scan 0 views over every tab
  and main sheet at 320 / 375 / 390 / 430 / 768 / 1024 / 1440 with long content;
  normal-data screens pixel-identical before/after; rules 322; Partner Sharing e2e
  166, push e2e 66. **Needs the rules redeployed** (new collection).

- (2026-10-10) — Share with Claude (saved conversation, Copy & Open / Copy only /
  Open Claude, fallbacks) and Action age. QA 46/46 (390 dark, light, 1440) incl.
  real clipboard reads, tab opening, refused-copy and no-copy paths, keyboard; age
  across both UK clock changes; all suites, Partner Sharing e2e 166, push e2e 66.
  Real-device checks are Shaun's (see Next).

- (2026-10-09) — Action rows: the Action editor's Set as current focus / Pin now /
  Delete, the new-Action Pin now / Add and pin now, the activity sheet's alternate
  (Log activity / Save to plan), Log symptoms now and Reopen Nutrition became quiet
  rows; every Delete across Ledger is a restrained danger row; primary buttons a
  touch smaller. Row QA 20/20 (390, 1440), all suites and both e2e green.

- (2026-10-09) — Action status + private Updates: five states with waiting/blocked
  context, editor Status chips and Updates timeline, row/Flow/Backlog meta,
  Catch-up waiting handling, `ledger_action_updates` with owner-only rules. Rules
  318 (19 new), scenarios A–G 26/26 (dark, light, 1440), Partner Sharing e2e 162
  (private update never reaches Abi; she is denied the collection), push e2e 66,
  browser suites green. **Needs the rules redeployed** (until then the Updates
  timeline is unavailable; states work).

- (2026-10-09) — Desktop Today hierarchy: Communications moved beside Health &
  fitness (active context), 40 / 32 / 28 columns at ≥1600, level column heads,
  collapsible Communications with a tally and Open Communications, Wind-down's
  chevron in the shared column. Layout QA 88/88 at 390–1728; browser suites,
  Partner Sharing e2e (1440) 154 and push e2e 66 green.

- (2026-10-09) — Withdrawn Partner Requests: Past grouping, ⋯ with Move to upcoming /
  Hide from my list, the Upcoming state, provenance links both ways, the push
  wording. Rules 299 (28 new), engine 43, Partner Sharing e2e 154 (22 new), push
  end to end 66 (renewal pushes once). **Needs the rules (and functions) redeployed.**

- (2026-10-09) — Today two-tier hierarchy: primary (Actions, Communications,
  Health & fitness) vs secondary (Backlog, Day notes, Quick log, Recorded
  activity), phone and desktop. Tier QA 14/14 in dark and light (contrast,
  chevron column, tap heights, behaviour unchanged); browser suites green.

- (2026-10-09) — Today header polish + Catch-up as a resumable review: Health &
  fitness collapse with a records-based summary, one header geometry across seven
  sections, Actions summary only Actions, a quiet Catch-up entry, return-to-review
  from Action, training, nutrition and symptom editors, oldest-day-first chaining
  and a restrained close. New QA 30/30 (dark and light, Scenarios A–F); browser
  suites, Partner Sharing e2e 132 and execution e2e 63 green.

- (2026-10-08) — Reset Sprint, Current Focus and the cross-device Push Foundation
  (rules, the one push engine in `functions/`, Settings → Notifications for owner
  and partner, service worker tags and in-app deep links, `?sprint=`). Rules 271,
  engine 41, end to end 63 (three Owner devices and Abi, on the Auth, Firestore and
  Functions emulators, with real Web Push encryption to a local endpoint), Partner
  Sharing e2e 132, and the browser suites. Not deployed: Shaun's setup is in
  `docs/SECURITY.md`.

- (2026-10-07) — Today polish pass: Challenge collapsed by default (per-day memory,
  quieter weekly list), Morning Prime "Completed HH:MM", Flow suggested by the switch,
  tighter status spacing (five Actions in the first viewport at 390px, was about
  one and a half), quieter Actions header, readable done rows. Also fixed a button-
  padding bug that drew every status tick as a symmetric "v" (read as a chevron).

- `4325821` + `43bbd64` (2026-10-07) — Vercel + custom domain migration audit:
  `ledger.sgj.luxe`
  canonical (`LEDGER_HOME`; emailed links return to production from unknown
  hosts); deep links `?openAction=`/`?request=`/`?view=` on the root; Vercel build
  stamp (`vercel.json` + `scripts/vercel-build-info.js`); host-neutral freshness UI;
  legacy Pages "moved" link with no redirect; `APP_URL` default →
  ledger.sgj.luxe; origin-local state and Blaze documented. End to end 132 checks
  (emulators); live-domain checks pending Shaun (not reachable from Claude Code).
  The first Vercel build with the stamp step failed (no `public/`); `43bbd64` set
  `outputDirectory: "."` and deployed. Production stayed on the previous build
  meanwhile.
- (2026-10-07) — Challenge weekly targets (counts and steps, optional daily goal,
  per-week scope), on the challenge sheet, Today and the share snapshot.
- (2026-10-07) — Password sign-in as the main way in (email link as backup):
  sign-in screen, password email, Settings and partner password sheet; e2e 121
  checks, including a link-only account gaining a password with the same UID.
- (2026-10-07) — Sign-in on ledger.sgj.luxe: root cause was the daily email-link
  quota hidden behind "Something went wrong". Errors now named, with the Firebase
  code; continue URL limited to known hosts; e2e covers the quota refusal and a
  reload staying signed in.
- (2026-10-07) — Partner Sharing Phase 2.5: request Updates timeline (comments +
  lifecycle entries), owner/partner request detail with composer, read marks and
  "updated" signals, Inbox update rows, transactional accept/dismiss/sync, withdraw
  as a state; rules 205 and end-to-end 104 checks.
- (2026-10-07) — Partner Sharing Phase 2: shared-namespace rules (143 emulator
  tests), owner publish (day/week, Abi preset, review, live sync, checkpoint),
  partner view (Today / This week / requests), owner Inbox with request → Action
  provenance and completion/move/delete sync, Settings → Partner sharing, end-to-end
  suite in `tests/e2e/` (71 checks, real SDK on emulators).
- (2026-10-07) — Auth + owner-only rules rolled out and verified on Shaun's devices;
  #5 closed. Pin now found never deployed (Spark plan) → #20.
- (2026-10-06) — Partner Sharing step 1: Firebase Auth (email link) gate with
  owner / partner / no-role / signed-out states, owner-only `firestore.rules`
  (emulator-tested), push ownership, `docs/SECURITY.md`.
- (2026-10-06) — Day Plan "Save draft"; training form offers Save to plan and Log
  activity from both Plan and Today.
- (2026-10-06) — Day snapshot sharing: image of chosen sections/items, built-in and
  named presets (create, update, rename, delete), Share / Save image; H&F share icon
  and a "Share snapshot" link at the foot of Today.
- (2026-10-05) — Planned meals relabelled Food Plan; Today's Health & fitness lines
  keyed (Training / Nutrition Plan / Food Plan / Food Diary / Steps).
- (2026-10-05) — Food diary line in Health & fitness and a diary link in the meals
  sheet, so the day's diary is one tap away.
- (2026-10-05) — Challenge tasks as optional daily Actions (Today, Flow, Day Plan),
  and scoped add (just today / from today) and edit/remove (just this day / from
  this day on / every day), with one-day exceptions shown and restorable.
- (2026-10-05) — Challenge daily tasks: detail sheet (tasks for today or an earlier
  day, last seven days, days complete), add/edit/remove tasks, count log with
  quick-add, steps linked to the Steps record, Today pills, Progress tile line,
  Health & fitness target, Handoff line.
- (2026-10-05) — "Choose your key tasks" redesign: Selected / Today / Backlog
  sections, whole-row selection with a separate details control, Backlog items
  moved (not copied) to today, separate "+ New action", search only for long
  lists, quiet three-limit note, refined footer, selection-mode full Backlog.
- (2026-10-04) — Progress/Health expansion: Last 7 days T/W/N matrix, Weight detail
  (actual + 7-day average, periods, summary strip, weekly check-in, compact list),
  manual daily Steps (Quick Log, Today, Calendar, Progress, detail, Focus, Handoff),
  Challenge Zone (Progress, Today, Plan, Handoff).
- (2026-10-04) — Training days vs modality frequency: per-activity weekly/monthly
  session targets, Calendar summary by filter, Progress Training frequency with a
  Week/Month/Quarter/Year selector, Settings By activity.
- (2026-10-04) — Week starts setting (Monday/Sunday) with shared week helpers;
  Rolling 7 days for recent Progress views; Plan week switcher, swipe and This
  week return; Calendar training target (types + days/week) replacing
  Consistency; single Show picker for the Calendar filter on phones.
- (2026-10-04) — Key tasks up to three with an explicit review (`keysReviewedAt`,
  "None today"); per-day Morning Prime skip with undo; inline rapid Action entry on
  Today replacing Quick add / Detailed add; light theme contrast/hierarchy pass.
- (2026-10-04) — Health & fitness refinement: Resistance training displays as
  Strength, all five training cards on one mobile row, Diet + Fasting replaced by
  one Nutrition Plan picker (fasting/carbLevel kept), Enter-to-add meals.
- (2026-10-04) — Day Plan sheet refinement: stable mobile geometry with internal
  scrolling, animated sections with reduced-motion support, Save changes
  replacing Update plan, Clear health & fitness contextual and conditional.
- (2026-10-03) — Today section consistency: shared headers and icon language, no
  filler empty states, diet summary fixed, Wind-down below Recorded activity as
  Morning Prime's quieter sibling.
- (2026-10-03) — Today hierarchy pass: type roles, headings without rules,
  quiet empty states, summary-only Communications and Health & fitness; Backlog
  renamed back from Inbox, moved above Actions, collapsed by default.
- (2026-10-03) — Visual simplification phase across Today, Flow, Plan, Calendar,
  Progress, Focus, Communications and the action editor (see Decisions Log).
- (2026-10-02) — Structured-inspired pass: optional action times and durations,
  Flow as a time-aware capsule timeline (now marker, free gaps, hold-to-drag),
  capsule rows across Today and Plan, Backlog presented as Inbox, Handoff times.
- (2026-09-30) — Native dropdowns replaced by the reusable Ledger picker across
  actions, Plan (Diet), training forms, Communications, symptoms, priorities
  and Focus.
- (2026-09-30) — Communications Centre Phase 1: Matters and Conversations with
  attention states, linked Actions, the "What happens next?" step on completion,
  Today summary, Centre (phone sheet / desktop split), Handoff attention section.
- (2026-09-30) — Plan readiness (Unplanned / Draft / Planned ✓) across the week,
  Day Plan and desktop pane; Today gains Overview / Flow with `plan.dayFlow`; the
  Handoff exports the flow.
- (2026-09-30) — Plan became the whole-life Day Plan (Direction, Actions, Health &
  fitness, Constraints, Day Notes) over shared records; whole-day week rows;
  Morning Prime step renamed "Review today's plan".
- (2026-09-30) — Responsive desktop/laptop/ultrawide layout on the same URL:
  sidebar, shallow header, Today workspace with inline Day Notes, right-hand
  inspector, Plan and Calendar split panes, Progress grid, two-column Focus.
- (2026-09-29) — Planned training details (HIIT and every other type) no longer
  vanish on Save to plan under Firestore. Focus, Progress and Calendar joined:
  priority evidence links, Towards your focus, cross-navigation, Calendar
  activity filter, Planned / Recorded / Outcome day detail.
- (2026-09-29) — Review Day advances on one tap (and no longer saves a second
  tap against the first action under Firestore). Focus shows the deployed build,
  and Ledger reports whether Pages and this device are current.
- (2026-09-29) — Day Notes added to Today (per-date freeform context, autosaved,
  carried into the Handoff); HIIT added as a fifth training type across planning,
  logging, stats, Quick Log, calendar and export.
- (2026-09-23) — Daily Handoff gains a Previous Day Cleanup section and a
  reconciliation-first instruction footer, so external tools can be cleaned up
  before today's work is created.
- (2026-09-22) — The daily lifecycle: Morning Prime split into Plan and Move,
  editable routines with a Settings sheet, Evening Wind-down, and Catch-up
  rebuilt as the recovery layer behind it.
- (2026-09-22) — Add action moved into the Actions header as a `+`; the Today
  plan grid renamed **Health & fitness** across Today, Morning Prime and the
  Daily Handoff export.
- (2026-09-22) — Today density pass: hero compacted to a shallow band, Backlog
  preview rebuilt as a compact shelf, empty Actions state tightened. Today's
  Plan now lands in the first viewport.
- (2026-09-22) — Product-development infrastructure: Issue labels (two axes),
  Issue templates, five `docs/` files, GitHub workflow rules and the
  `Ledger Capture` protocol in `CLAUDE.md`, and 15 seeded Issues (#5–#19)
  from a repository audit. No product code changed.
- (2026-09-21) — Theme system: Dark / Light / System, semantic token layer,
  no-flash bootstrap, Appearance control in Focus, theme-aware hero and
  `theme-color`. Dark unchanged.
- `1f6cd15` (2026-09-18) — Actions gains two independent orderings (Order /
  Groups), collapsible sections, collapsible Actions header, pointer-based drag.
- `d622326` (2026-09-18) — Key tasks made visible in the Today list (gold star,
  edge, `Key` pill); key-task flag no longer survives a date change.
- `a15bcae` (2026-09-15) — Daily Handoff export; Morning Prime gains the
  "Finish Today's Plan" step; plan sheet no longer wipes `morningPrime`.
- `1d1c874` (2026-09-15) — Catch-up rebuilt against real day records; gluten
  exposure and symptom episodes separated into distinct dated records;
  Nutrition scroll-trap fixed with a sticky action bar.
- `459be3e` (2026-09-14) — Today density pass; Today's Plan brought above the fold.
- `b646870` (2026-09-14) — New gold mountain app icon across all sizes.
- `696823d` (2026-09-13) — Backlog system added.

---

## Next

1. **Shaun: deploy Home and set it up.**
   0. **Since 2026-10-26, also from the phone:** once
      `docs/DEPLOY_FROM_GITHUB.md` is set up, Actions → Deploy Firebase → Run workflow
      does the deploy below. Indexes that aren't in the file are never deleted.
   1. From `~/Ledger` after `git pull`:
      `npx firebase-tools deploy --only firestore:rules,firestore:indexes,functions --project ledger-6aec3`
      If it asks to delete indexes that aren't in the file, answer **No**. (Since
      2026-10-22 this also deploys:
      - `ledger_home_batches` and `onHomeBatchCreated`, the one notification for a list;
      - checklist items;
      - recurring responsibilities: `ledger_home_recurring`, `onRecurringWritten`, and
        the hourly `onRecurringTick`. The first deploy of a scheduled function enables
        Cloud Scheduler; if asked, answer yes.)

      **Until it's deployed:**
      - a request with a checklist, or a recurring responsibility, is refused by the
        live rules;
      - since 2026-10-25, so is a request with "Why it matters" filled in (requests
        without one are unaffected);
      - a list's requests save, but each sends its own notification.
   2. **The nanny's account:**
      - She opens `ledger.sgj.luxe` → "New here? Create an account". She sees her
        Account ID.
      - In the Console: `ledger_users/{that id}` → `role: household`,
        `displayName: <her name>`.
      - She taps "try again" → "Almost there".
   3. **Set up Home:** Settings → Home → Set up Home (Abi joins as admin) → People → Add
      someone → her → label "Nanny".
   4. Then **"Bring in requests with Abi"**: your earlier requests move into Home and
      stay private to the two of you.
   5. **Phones:**
      - you ask her something from the **Home** tab → Add → New request → her phone:
        "Shaun sent a request";
      - Abi: Home tab → Add → Add several tasks → paste a list for her → check it →
        Create → her phone shows ONE notification, "Abi sent you N requests";
      - she ticks one done on her Home screen → it shows done at once, with Undo;
      - she adds "Shopping or checklist" for you → you tick items → she sees "2 of 5"
        live; Done with items left asks first;
      - Abi: Add → Recurring responsibility → "School uniform …", Magda, weekly on
        Sunday → on Sunday from 06:00 Magda gets "Today: School uniform …" and it is in
        her Today; an "Anyone at Home" one shows "I'll do it";
      - the Me tab: Calendar / Progress / Focus switch; the Comms tab;
      - switch between all five tabs: the heading and the first content don't move;
        Today on yesterday shows its "Today" pill where the line was;
      - Comms → Quick capture → paste a sweep ("James — reply about accounts", one per
        line) → check the list (an existing James says "Updates James") → Save → all
        under Needs me, and Today says "N need you";
      - **Deploy first:** `npx firebase-tools deploy --only firestore:rules,functions --project ledger-6aec3`;
        then the nanny: Home → Add → Something I'll do → it shows on your phone as
        "<her name>'s task"; again with Asked by → Abi → Abi's phone stays quiet, hers
        says "Abi sent a request";
      - Home → Recent updates: tap the header to hide it (it stays hidden), Clear all →
        Undo brings them back; on the Mac, Home rows are one compact line each;
      - Comms → Business → only Business conversations, with matching counts; open an
        older one ("Category not set") → choose Personal → it moves; the phone and
        the Mac each remember their own switch;
      - she taps Done → your phones: "<her name> completed your request";
      - she asks Abi something → only Abi is told; Abi says Can't do → she sees why →
        Abi passes it to you → your Inbox → Today makes one Action → complete it → she
        sees Done.
   6. **Also check:**
      - a request between you and Abi never shows on her phone;
      - one marked "Everyone at Home can see it" does;
      - Abi: Notifications → "Requests between others" (off by default).
   7. **Completed Actions on the phone:**
      - complete an Action → "Completed · N" under the list → open → tap its tick → it's
        back in its place;
      - Flow → Hide / Show completed.
2. ~~Phase A device checks~~ — done 2026-10-18. For reference, what was checked:
   **Shaun: redeploy the rules for Phase A** — from `~/Ledger` after `git pull`:
   `npx firebase-tools deploy --only firestore:rules,functions --project ledger-6aec3`
   (the rules for adding on Abi's behalf and deleting; the function so a request
   you add for her notifies you as hers would). Until then "Add a request from
   Abi" and Delete request are refused by the live rules. Then:
   - **Calendar** (iPhone): with a Life Context over several days, each date has a
     small ring under its number; tap one → "Life context" section → tap the row →
     change the end date → the rings follow. Resolve an ongoing one → later days
     keep only what it covered.
   - **On behalf**: Settings → Partner sharing → Requests → Add a request from Abi →
     save → your phone (and other devices) show "Abi sent a request" → Today's
     Inbox shows "From Abi · added by you" → Today → one Action. Abi gets no
     notification. Abi's phone: it's in her list, "added by
     Shaun", history "Created by Shaun on your behalf".
   - **Delete**: Abi opens that request → Delete request → the confirmation says
     the Action will remain → Cancel (nothing happens) → Delete request → gone
     from both lists; Shaun's Action is still there ("From Abi · request
     deleted"); completing it notifies nobody. Shaun: record another, open it from
     Requests → Delete request → gone from Abi's list too.
   - Earlier, still to confirm on the iPhone: Plan the day with a long-titled
     Action — no sideways movement (also with the keyboard open). Calendar: tap a
     day with activity — it turns gold with a dark, readable number.
2. **Shaun: Share with Claude on each device** — Settings → Claude conversation →
   paste the link of your ongoing chat (claude.ai/chat/…). Then on iPhone (Safari
   and the Home Screen app), Samsung (Chrome and installed) and the Mac: Share
   with Claude → Copy & Open Claude → paste in Claude. Note whether it opened the
   Claude app or the browser (the OS decides). Also try Copy only and Open Claude.
3. **Shaun: Today on the phone and the MacBook** — on the Mac: Backlog + Actions,
   then Communications + Health & fitness, then the quieter utilities;
   Communications opens in place, "Open Communications" goes to the Centre. On
   the phone: Actions, Communications and Health & fitness
   read as the main sections; Backlog, Day notes, Quick log and Recorded activity
   read as quieter utilities but still look tappable. Health & fitness starts collapsed with a
   summary that matches the day; its chevron and the share icon both work and the
   open state sticks for the day. Actions says "N outstanding" and nothing about
   training. With yesterday unclosed: the row says "Yesterday needs finishing" →
   open an Action from it → cancel → back in the review, still open → complete it →
   back, resolved → Close this day → "Yesterday is closed", back on Today.
4. **Shaun: the remaining devices** (on `https://ledger.sgj.luxe`). Done: rules
   and functions deployed; the Samsung enabled; Mac → Samsung focus push works.
   - **iPhone and iPad**: Safari → Share → Add to Home Screen → open Ledger *from
     the icon* → sign in (the installed app has its own sign-in) → Settings →
     Notifications → Enable → allow. In Safari itself it says "Install Ledger to
     your Home Screen…" — expected.
   - **MacBook** (optional, to receive as well as send): Settings →
     Notifications → Enable.
   - Change focus on the iPhone → the Mac and Samsung follow; tap the
     notification → that Action opens. Start a Reset Sprint, tick the first item on
     another device → the focus moves on everywhere.
5. **Abi**: installs and signs in → footer → Notifications → Enable. She sends a
   request → Shaun's devices: "Abi sent a request"; she adds an update → Shaun;
   Shaun adds one → Abi. Tapping opens the request. Nothing private shows.
6. If not done yet: the domain checks from 2026-10-07 (build stamp "Up to date",
   password + email-link sign-in return to ledger.sgj.luxe, `?view=week` refresh)
   and the challenge line / Morning Prime check on the phone.
7. Shaun: create the GitHub Project (Open Q7); triage #6–#19.

Everything else is on the board. Do not duplicate it here.
