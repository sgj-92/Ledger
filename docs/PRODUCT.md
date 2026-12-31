# Ledger — Product Definition

Durable product definition. This is what Ledger *is*, independent of how any
part of it is currently built.

- Coordination state, decisions and handoffs live in `PROJECT_LEDGER.md`.
- Interaction philosophy lives in `docs/UX_PRINCIPLES.md`.
- The backlog lives in GitHub Issues, not here.

---

## What Ledger is

Ledger is a private personal operating system for one person — Shaun.

It is a single-file progressive web app used primarily on a phone. It holds the
plan for the day, the record of what actually happened, and the connection
between the two. It is designed to be opened many times a day, briefly.

It is not a team tool, not a product for sale, and not a general-purpose task
manager. Every decision may be optimised for one user's real life.

## Who it is currently for

One owner. Ledger has one person's private data in it. Since 2026-10-06 it
signs in (Firebase Authentication), and a partner can be given a role. A partner
will only ever see what the owner explicitly shares, through separate shared
collections, never the owner's private Ledger. Since 2026-10-07 that is real:
see [Partner Sharing](#partner-sharing), [Privacy and data](#privacy-and-data)
and `docs/SECURITY.md`.

## Core loop

```
Plan → Do → Track → Review → Adjust
```

- **Plan** — decide what the day contains: direction, actions and key outcomes,
  health & fitness, constraints and notes. Plan is intent; Today executes it.
- **Do** — execute from Today, the day's working surface.
- **Track** — record what actually happened as real evidence, not self-report.
- **Review** — close the day honestly, including the parts that did not happen.
- **Adjust** — carry the reality of one day into the planning of the next.

Every surface in Ledger should be identifiable as one of these five stages. A
feature that does not serve the loop needs a reason to exist.

## Core user journeys

These are the journeys that must always work. They are the basis of the
release checklist and of any future automated smoke suite.

1. **Prime the morning.** Open Today, run Morning Prime: **Plan** (acknowledge
   meals, choose three key tasks, review today's plan, set an intention)
   and **Move** (the physical morning routine). A step he can't do yet goes to
   **Later** (2026-11-12): it becomes an Action today ("Prime · Comms sweep"), and
   **Finish the rest later** does that for every step left and closes Prime.
   Since 2026-12-25 Plan holds the Day Plan's own sections in place (Actions with key tasks
   starred in the list, Health & fitness with the meals, Constraints, Day notes), saved as he
   goes, then **Finish planning** (the plan review), the focus block and the Comms sweep. The
   Day Plan sheet from Plan is the same sections on the same data.
2. **Work the day.** Read Today, work the action list in order, complete
   actions, add new ones as they arrive.
3. **Log evidence.** Record training, nutrition, weight, a photo or symptoms
   as the day goes — from Quick Log or from a planned item.
4. **Plan ahead.** Use Plan to set up a coming day or week, including meals
   and training.
5. **Close the day.** Use Evening Wind-down to close today while it is still
   today — food log, day status, exposure check, accountability, tomorrow.
6. **Recover a day.** Use Catch-up the next morning for whatever the evening
   did not close. A day already closed is reported, not re-asked.
7. **Recover unfinished work.** Review the Backlog and deliberately pull
   selected items onto a chosen day.
8. **Hand the day to Claude.** Export the Daily Handoff as structured text
   and paste it into an external tool.
9. **See progress.** Read Progress and Focus: trends, stats, priorities,
   level and streak.

## Product principles

Carried from `PROJECT_LEDGER.md`. These are the durable ones.

- **Today before history.** The current day is the default answer to "what
  should I be looking at?".
- **Direction before productivity.** Longer-term priorities are the point;
  task throughput is only evidence.
- **Evidence before encouragement.** Ledger reports what actually happened.
  It does not flatter.
- **Missing data is not failure.** A blank field is a blank field. Ledger
  never calls it late, missed, overdue or failed.
- **Minimum viable wins when life is disrupted.** A disrupted day should
  still have a version of success.
- **Whole-life understanding without daily overload.** Ledger can hold
  everything; it must not show everything at once.
- **Ledger recommends; Shaun decides.** No automatic carry-forward, no silent
  rescheduling, no assumed causation.
- **Privacy by design.** This is personal health and life data.
- **Earned and explainable gamification.** Progress signals must be traceable
  to real recorded effort.
- **Editable goals rather than hardcoded assumptions.** Priorities, targets
  and circumstances change.
- **Start small and let the system grow through real use.** Features earn
  their place by being used.

## Current primary surfaces

Six tabs: **Plan · Today · Me · Comms · S&J · Home** (five since 2026-10-22; S&J added 2026-11-18). The order is
itself a product decision and should not be changed casually. **Me** holds Calendar,
Progress and Focus behind one switch (it remembers the last one per device; a link to
a date always opens Calendar on that date).

| Surface | Purpose |
| --- | --- |
| **Plan** | What I intend over the coming days. Whole-day week summaries; each day opens as a Day Plan (Direction, Actions, Health & fitness, Constraints, Day Notes) over the same records as Today. Meal ideas library. |
| **Today** | The execution surface, in two modes: **Overview** (the editable day) and **Flow** (the day's timeline: actions and training in the order they will be worked; untimed items are a sequence, timed items sit at their time; **Select** chooses several untimed items to move together: after an event, to the start, or to tomorrow). Morning Prime (Plan, Move; a step can wait for later, or the whole of it be skipped for the day), Actions, Health & fitness, Day Notes, Quick Log, Evening Wind-down, Recorded Activity, Backlog, Catch-up, Daily Handoff. |
| **"ledger:" in Teams** | Shaun types `ledger: send Acme the pack by Friday` in any Teams chat, or `ledger` as a reply to a message, and within about two minutes it's an S&J Action on its day, and his phone says "Added to Ledger" (2026-11-25; `docs/MICROSOFT_365.md`). Only his own messages are read for it. |
| **aCcountable sync** | Two-way with aCcountable, Shaun's calorie and training app (2026-11-23; `docs/ACCOUNTABLE_SYNC.md`). Planned training and times, and weight, go both ways. aCcountable's meals (with times and kcal) become the day's meals, and ticking one in Ledger logs it there. Its food (calories, macros, targets, diary) shows read-only in the Nutrition sheet, while the day rating and checks stay Ledger's. Signed both ways with a shared secret kept in Firebase Secret Manager. |
| **Reminders** | Notifications at set times on every device with notifications on (2026-11-11). Settings → Reminders: Morning Prime, Evening Wind-down and the Comms sweep, each at a time on chosen days and quiet once done that day; and his own text reminders. An Action can have its own **Remind me** time on its day, quiet once it's done; it moves with the Action. Sent by the server (`functions/remind.js`) in his timezone. In Ledger Native (2026-12-21) Morning Prime's reminder asks "Ready to start your Morning Prime?": Yes starts Prime as the focus with its timer (Settings, 20 min by default); Not yet asks when, and asks again then. |
| **Checklists on Actions** | Any Action can carry its own checklist (2026-11-15): paste a list, tick, rename, reorder; ticked items fold away. Saved on the Action at each change; Today's row shows "2 of 5 items". |
| **Files on Actions** | A saved Action takes up to 4 photos (2026-10-29) and up to 5 PDFs of up to 5 MB each (2026-11-12). They're kept inside the Action's own record (only Shaun can read them) and open in Ledger's own viewer (pdf.js, `vendor/pdfjs`), so a PDF reads the same in the browser and in the apps. Download is offered in the browser. |
| **Offline** | After one visit online, Ledger opens with no connection, in the browser, on the Home Screen and (from the next TestFlight build) in the iPhone app (2026-11-14). It shows the data from the last time it synced. Changes made offline wait on the device, even through closing the app, and are sent when the connection returns. Signing out wipes the device's copy. |
| **Weekly reviews** | Friday (business) and Sunday (personal): the week's evidence, its outcomes marked, the measures updated, and his review in five short parts — his words or Claude's draft, edited — approved onto the week (2026-11-11). Prompted on Today and by a notification. The **goal line** ("8 of 14 Actions this week move a goal · No time yet: …") shows on Plan, in the Wind-down and in each review. |
| **Goals** | Me → Goals opens with **This week** (the goal line, outcomes done, the reviews). Each goal has its own page: why it matters, its 90-day goals, the measure over time against a target line, Actions for it each week, and its history across the weeks' outcomes and reviews. **The quarter review** (2026-11-11), in a quarter's last week: each 90-day goal achieved, carried over or dropped, then the next quarter's set. Each goal row and **Progress → Your goals** (2026-11-13) show where it stands, the time left in its quarter or year and how far it has moved, and this week's outcome or when it last got time. Goals linked to training or weight chart those records. Counts and gaps only, never a score. |
| **Me → Calendar** | What actually happened. Month view with an activity filter, day detail (Planned, Recorded, Outcome), day status. |
| **Me → Progress** | Am I moving there? Towards your focus, weekly chart, health and training stats, stat detail. |
| **Me → Focus** | Where am I going? Player card, priorities (optionally linked to evidence), active focus, target weight, Settings. |
| **Smith & Johnson** | Shaun's business, its own tab (2026-11-18; "S&J" on phones). Not a second task list: an S&J Action is an ordinary Action marked S&J, optionally with a **client** and someone from the **team**, so it is on Today on its day as any other. The tab shows the S&J day at a glance (today, overdue, waiting), then Today, Overdue, Waiting on others, Coming up, the business side of Comms (who needs a reply, who we're waiting on), Clients and Team. A **client's page** gathers its open Actions, linked conversations and notes; a **team member's page** the same, with notes for the next catch-up. The team never sign in. |
| **Comms** | Who has the ball? Matters and the conversations inside them, by attention state. Its own tab (headed Communications); Today keeps its Communications section and links. **Quick capture** records a morning sweep in one go: one person per line ("James — reply about accounts"), each becoming Needs me, matched to an existing conversation only on the same name. Each conversation is **Personal or Business** (older ones stay unset until chosen), with an All · Personal · Business switch remembered per device. Records carry an empty `tags` list for later; there is no tag UI yet. **Comms sweep** (2026-11-04): a Morning Prime step goes through each of Shaun's channels and notes who needs a reply, channel by channel (WhatsApp Personal, WhatsApp Business, Email…: choose one, jot the names; choosing only selects it, and "Done with <channel>" is what ticks it, with Undo, since 2026-12-21); they sit at the top of Comms as Replies, and on Today as one "Replies" Action that fits Overview and Flow (and can be the Focus); each name can be starred, made its own Action, moved into Comms or added to Keep in touch; they carry forward until ticked, and become conversations only when moved. **People** (keep in touch): who he checks in with, how often, when they last spoke and who is due; Today says "N to check in with". |
| **Home** | What needs doing at home, shared with Abi and the people who help: since 2026-12-28 it opens on a **dashboard** of four soft-coloured boxes (the week's calendar with Home's own events and the calendars Shaun shares, each person's today, the pinned lists, the meals; `docs/HOME_DASHBOARD.md`); since 2026-12-31 also **life goals** for each person and child, with steps by week, month, quarter or year, and **Magda's hours**: her usual week, changes for a day or a period, and changes told to Claude. There is also a **kitchen screen**: a wall tablet on its own login that anyone can tick and add on, and that can ask, comment, and change the calendar and meals once someone taps who they are); below it, the standing lists (Food shopping, the week's food plan: never finished, anyone ticks and adds; since 2026-12-16 an item can have **a shop**, typed as you go, and the list groups what's left by shop, with "Any shop" last; the list remembers each item's shop for next time; items can be dragged between shops; since 2026-12-28 an item can be for **one or more recipes**, the list filters by recipe (still grouped by shop), and a recipe's ingredients can be pasted in one go, marking what's already on the list rather than adding it twice; and **Let people know**: whoever has done their checks ticks who to tell, and those people get a notification with what's left to buy, by shop, and an optional note), each person's daily tasks and **the week's meals** (since 2026-12-01: breakfast, lunch and dinner per person, this week and next; Shaun and Abi plan, everyone at Home sees it; `docs/HOME_MEALS.md`); one slim row of counts (for me, others, overdue when there is any); today, upcoming, recent updates, People. Add one request, a whole list at once, a checklist (the shopping), or a recurring responsibility set up once. Never Shaun's private Ledger. |

Today is the centre of the product. Everything else supports it.

## Key product concepts

- **Plan vs evidence.** A planned activity and a recorded activity are
  distinct records that are linked, never merged. Planning something does not
  make it true.
- **The coach (since 2026-11-25; `docs/COACH.md`).** Help to do what he says he'll do,
  without nagging. Every Action carries a short "why it matters" line that Claude suggests
  and Shaun can change or clear. Morning Prime locks one protected focus block a day.
  Progress shows follow-through week by week (planned, done on the day, done later, moved,
  still open), as counts and never a score. Up to three nudges a day come only when the day
  is slipping, written by Claude: kind, specific, never "failed" or "late".
- **Key tasks.** Morning Prime chooses three per day. They are ordinary
  actions carrying a flag, not a separate list. The flag does not survive a
  date change — each day chooses its own three.
- **Two orderings.** Order view holds one global execution sequence for the
  day; Groups view holds an order within each category. They answer different
  questions and must never overwrite each other.
- **Optional times.** An action or planned session may be given a time and a
  duration; most are not. Untimed work is an order, timed work sits at its time,
  and Ledger never sets or moves a time by itself.
- **Backlog.** Actions assigned to an earlier date and not completed surface as a recovery layer derived at
  read time. Nothing ever moves to an active day on its own.
- **Inbox (reserved).** The future home for unprocessed capture — something noted
  but not yet decided (what it is, when, whether it is an action, matter or note).
  Not built; the word is not used for Backlog.
- **Exposure vs symptoms.** A suspected gluten exposure belongs to the date
  the food was eaten. A symptom episode belongs to the date the symptoms were
  noticed. Any link between them is recorded and worded as *possible*, never
  as proven cause.
- **Daily Handoff.** A stable, structured plain-text export of one day, in a
  fixed section order, inventing nothing. It opens with Previous Day Cleanup so
  external tools can be reconciled before today's work is created.
- **Day Notes.** Freeform text for one date. Context and thinking, never parsed
  into Actions — a note becomes work only when it is written as an action.
- **Routines.** Morning Prime and Evening Wind-down are editable ordered lists,
  stored as a preference. Where Ledger holds a record of a step, that record
  decides whether the step is done — a tick is only for steps nothing else
  answers.
- **Matter, Conversation, Action.** A Matter is the wider ongoing piece of life
  or work; a Conversation is the communication thread with its context; an
  Action is the ordinary executable commitment, optionally linked to either.
  Waiting is a state of a conversation, never a task. Completing a
  communication action asks what happens next; it never closes the Matter.
  Communications are whole-life — family and friends as much as clients.
- **One closure.** A day is closed once. Wind-down closes it in the evening,
  Catch-up closes it the next morning; both write the same `closedAt`.
- **Life Context.** Owner-private records of what affected a day or a stretch of
  days (illness, injury, poor sleep, family, unexpected work, travel, other),
  with the areas affected, an optional note and a start and optional end. One
  record per circumstance. It explains performance and never rewrites it: no
  streak, XP, percentage or completion changes. Recorded from Quick log, the
  review step of Wind-down / Review day / Catch-up, and reviewed in Progress and
  on the Calendar (a hollow champagne ring under each covered date — ongoing ones
  only up to today — and a Life context section in the day's detail that opens
  the same editor). Never shared with a partner.
- **Hidden events** (2026-12-16). A calendar event (a shared calendar's, say) can be hidden
  from Flow for its day: it leaves the timeline and its free time and waits in Hidden events at
  the foot of Flow, untouched in the calendar itself. One occurrence at a time (each occurrence
  is its own event in Ledger's calendar data).
- **Hide done and past** (2026-12-16). A quiet switch at the very foot of Flow, kept per device:
  when it's on, done items and events that have ended leave the timeline (with free time that has
  passed) for a collapsed "Done and past" section above Hidden events. The day's order and its
  "N of M done" count are unchanged; all-day events stay.
- **Tick off events** (2026-12-16). A timed calendar event in Flow has the same completion
  circle as a task, and its detail sheet has Mark done. It's Ledger only, one occurrence at a time
  (on that day's plan, `doneEvents`); nothing reaches Google or Outlook. A ticked event is struck
  through, still takes its time, doesn't count towards "N of M done", and goes to "Done and past"
  when that's on.
- **Moving a timed thing** (2026-12-16). A timed Action or training that isn't done can be dragged,
  or moved with Move up / Move down, past the untimed things around it. It keeps its time and
  never passes another timed thing, so it never moves after an event.
- **Strength by its type** (2026-12-21). The Strength form's "What you did" is Exercises, A class
  or **Just the type**: Upper body, Lower body, Full body, Push, Pull, Legs, Core, or his own
  ("Add your own", kept in `presets.strengthTypes`). One chosen is enough to log; it is stored as
  `workoutType` on the session and the plan entry and reads "Strength · Upper body". The form no
  longer asks for bodyweight; an older session's value stays on its record. Web and Ledger Native.
- **Sign Morning Prime** (2026-12-19). Morning Prime ends with "Commit to today": "I commit to
  today's plan." (or "today's minimum"), the intention, the Actions still to do and the training,
  and a hand-drawn signature. Completing Prime needs it ("Finish the rest later" and skipping
  don't), and "Sign with a tap" is there for screen readers. It's kept on the day's plan
  (`primeSignature`: strokes in a 320×120 box, each stored as one string of numbers since Firestore refuses nested arrays, and the time) and shown small on that day's Today with
  "Signed 07:42". Updating a signed Prime keeps it; Primes from before aren't asked again.
- **Word kept** (2026-12-19). Me → Progress's first card: over 30 days, what Shaun signed for in
  Morning Prime (the list is saved with the signature) against what he did. Done on the day is
  kept; done the next day is kept late; still open, moved later or deleted is broken. It shows the
  rate, the counts, a streak of days with nothing broken, and a full history with repeat
  offenders and weekdays. Claude writes a deliberately blunt paragraph (`wordKept` endpoint,
  `docs/COACH.md` §5); without it, the numbers stand alone.
- **Minimum day** (2026-12-16). For days Shaun feels rough: Morning Prime asks "How's
  today?" (Normal / Minimum), or Today's switch. Minimum asks "What will you commit to today?" —
  one line per area (Training, Food, Comms, Work, Home & family), prefilled from Settings'
  defaults and editable for the day, plus Anything else — and makes those Actions. Today shows
  only them and folds the rest under "Everything else", untouched; Prime and Wind-down shrink to
  the intention and Review today; Catch-up offers "Minimum day", never counted as disrupted.
  **Showed up** counts consecutive days with at least one minimum met, from evidence only (a
  logged session, a nutrition log, a done Action, the sweep), never a self-report tick, and
  never says missed or broken.
- **Reset Sprint.** A short session for clearing the small things taking up
  attention (put washing on, shower, tidy desk) before focusing properly.
  - **Not commitments.** Its items are temporary execution aids, never Actions,
    Key Tasks, Backlog, priorities or Progress.
  - **How it runs.** One line per thing, an optional 10/20/30-minute timer, the
    next item named, a tap to clear each. When time is up, it is "20 minutes
    done · 2 things left", never a failure.
  - **Ending it.** Each thing left is kept for another sprint, made an Action
    (one ordinary Action, only on Shaun's say), or dropped. Nothing goes to the
    Backlog.
  - **On Today and in Flow.** In Flow a sprint is one block at the time it
    ran; afterwards, one quiet line on Today.
- **Current Focus.** "The one thing I am doing now". It is different from a Key
  Task (important today), an Action (committed), Flow (the day's sequence) and
  a sprint (a clearing session).
  - **One pointer.** There is at most one. It points at an Action or a sprint
    item and is never a task of its own. The Action or sprint stays the truth.
  - **Every device.** It is synced, so every Owner device shows the same focus
    live, and a push tells the others.
  - **Done.** Done on an Action is the Action's own completion. On a sprint
    item it ticks the item and moves the focus to the next one.
  - **Never stale.** A focus whose Action is completed, deleted or moved is
    cleared.
- **Notifications.** Delivery only: Ledger's records are the truth, and a
  notification is a best-effort nudge with a link back in. Each person turns
  them on per device. Shaun's go to Shaun's devices; Abi's to hers.
  - **What sends one.** A new Current Focus (to his other devices), Partner
  requests and their updates (to the other side), and Pin now.
  - **Choices.** Two only: Current Focus, and Partner requests & updates.
  - **iPhone and iPad.** Notifications need Ledger installed to the Home
    Screen.
  - **What it can't do.** A notification is not pinned and not a Live Activity:
    the device decides how long it stays.

## What Ledger deliberately is not

- Not a multi-user or team product.
- Not a general task manager competing with Todoist.
- Not a calendar replacement. It shows Google and Outlook beside the day and writes its own
  timed things to a "Ledger" calendar in each (2026-12-11, `docs/CALENDAR.md`), but events
  are still made and changed in those calendars.
- Not an email client, a messaging app or a CRM — Communications tracks who
  has the ball, not the messages themselves. S&J's client pages (2026-11-18) gather
  what Ledger already holds about a client; there is no pipeline, billing or contact
  database.
- The S&J team are people Shaun keeps track of; they never sign in (Shaun, 2026-11-18).
- Not a habit-streak app that rewards self-report over evidence. (Minimum day's Showed up count is the one run Ledger keeps, and it counts
  only recorded evidence.)
- Not an automatic scheduler — it does not move work without being told.
- Not a system that carries unfinished work forward silently.
- Not a diagnostic tool — it records possible correlations, never conclusions
  about cause.
- Not a framework application. The zero-build, single-file architecture is a
  current property of the repository, under review (see
  `docs/ROAD_TO_SHIPPABLE.md` §12), not an aspiration to be modernised away.

## Relationship to Claude and external tools

Only one relationship has actually been decided and implemented.

- **Ledger is the source of truth for planning the day.** The plan is made in
  Ledger.
- **Claude is the bridge.** The Daily Handoff exports the day as structured
  text with a fixed section order and an optional instruction footer. It is
  copied or shared manually.
- **Explicitly out of scope, as agreed:** direct API calls from Ledger to
  Claude, Todoist or FlowSavvy, and any automatic external syncing. The
  handoff is a text export that a human moves.

**NotePlan, FlowSavvy and Todoist** have no documented integration decision
beyond the exclusion above. Where they appear, they are destinations a human
pastes into. Do not infer a roadmap from this section — any integration is an
open product decision.

## Partner Sharing

Ledger stays private. A partner (Abi) gets a calm view of what the owner chooses
to share, and a simple way to ask for something. She does not get access to
Ledger.

- **A projection, not access.** Publishing writes share-safe display data (a
  title, a day, a status) into shared collections. The partner never reads a
  private record, and no filtered view of private data exists.
- **Live after publishing, never published automatically.** A day or a week is
  shared only when the owner publishes it. After that, it follows the day:
  completed, moved and newly added Actions in shared categories update without
  republishing. A day or week that has passed stays as it was shared.
- **Presets are allow-lists.** Sections and Action categories are shared only
  when named. The partner's default: key outcomes, Family and Personal Actions,
  training. Never Day Notes or Communications. The owner reviews exactly what
  will be shown, and can leave items out, before publishing.
- **The partner's Ledger** is two views, Today and This week, plus her requests
  ("From you") and the week's checkpoint. Rows and whitespace. No scores, no
  shaming, no admin.
- **Requests are capture, not Actions.** A request lands in the owner's
  **Inbox** (separate from Backlog). Today or Choose day makes one ordinary
  Action, marked as from the partner. Dismiss sets it aside. The request then
  follows its Action: Planned, Done, or back to Requested if the Action
  disappears. Never Done unless it was done.
- **Each request has Updates**: a short shared history, not a chat. It holds what
  either side wrote ("Tried twice, no answer", "They need it tomorrow now") and
  the meaningful things that happened (asked, planned, moved, in progress, done,
  set aside, withdrawn). The current status stays simple; the Updates carry the
  nuance. An update never changes the Action: "Can this be Friday?" is
  information, and the owner decides. Nothing private flows into Updates
  automatically. A new update from the other side shows quietly ("Abi updated ·
  20m"). For the owner, a processed request with news from Abi returns to the
  Inbox as one row (Update from Abi → Review), never as a second task.
- **Requests made in person** (since 2026-10-16): Settings → Partner sharing →
  Requests → *Add a request from Abi*. The form states Requested by: Abi ·
  Assigned to: Me, and asks what she asked for, when and an optional note. It
  lands in Shaun's Inbox like any request (marked "added by you") and in Abi's
  list as hers ("added by Shaun"); its history says "Created by Shaun on Abi's
  behalf", never that she wrote it. Shaun's devices get the same notification as
  if Abi had sent it ("Abi sent a request"), the one he typed it on included; Abi
  gets none, as for a request of her own.
- **Delete request** is for entries that should never have existed (a typo, a
  duplicate, a mistake). Abi can delete any of her requests; Shaun only one he
  recorded for her. A confirmation says it leaves both people's lists, cannot be
  undone, and — when one exists — that the Action already added to Ledger will
  remain. The Action is untouched; its editor then says "From Abi · request
  deleted", and completing it later tells nobody. Withdraw (she no longer needs
  it; the history stays), Hide (out of her list only) and Delete are separate.
- Image sharing is separate and unchanged. Share image is a one-off picture for
  anyone. Publish to Abi is the live view.

Abi is notified (on devices where she turned notifications on) when Shaun
adds an update, plans her request or completes it. Shaun is notified when she
sends a request or adds an update. Only the request's title and a short
preview are shown.

Not yet: more than one partner, general chat or
comments outside requests, attachments, reactions, mentions, the partner editing
Actions, calendar sharing.

## Home (since 2026-10-18)

One shared place for requests between Shaun, Abi and the people who help at home (a
nanny, long-term). Never Shaun's Ledger. Full model: `docs/HOUSEHOLD_DESIGN.md`.

- **Asking:** anyone at Home asks anyone else. Shaun and Abi (admins) may also add a
  request on someone's behalf, shown plainly as "Created by Shaun on <name>'s behalf".
- **Who sees it:** a request is private to the people in it unless it is shared with
  everyone at Home (one current assignee, everyone can see it). Shaun and Abi see
  everything at Home; the nanny sees only what she is in or what is shared.
- **Doing it:**
  - The assignee starts it, finishes it, says **Can't do** (with a reason) or **passes it
    on** to someone else.
  - Requests that are Shaun's arrive in his Today Inbox. Taking one on makes one private
    Action; the request then follows it, without exposing the Action itself.
- **Notifications:** go only to the people a request involves. Shaun and Abi can choose
  to follow requests between others (off by default).
- **People:** only Shaun adds and removes people. Removing someone ends their access at
  once and keeps the history.
- **Where it lives:**
  - Shaun: a quiet Home row on Today and Settings → Home.
  - Abi: a Home section in her portal.
  - The nanny: a small Home app with nothing else in it.

## Privacy and data

- Firebase Firestore (project `ledger-6aec3`) with a complete localStorage
  fallback. The app is required to work with no network and no Firebase config.
- Ten collections, listed in `PROJECT_LEDGER.md` → Current State.
- The data is personal: health, food, symptoms, weight, photographs, plans.
- **Access:** Firebase Authentication (email and password; an emailed link as a
  backup) and owner-only Firestore
  rules (`firestore.rules`, `docs/SECURITY.md`). The client config is public by
  design; the rules, not secrecy, protect the data.
- **Partner data:** a partner reads only the shared collections, only their
  own, and only while sharing is active. This is enforced by the rules, not by
  the app. A partner's device never loads the owner's stored data.

## Product success principles

Ledger is succeeding when:

1. It gets opened without deciding to open it.
2. Priming the morning takes under a minute.
3. Logging something real is faster than not logging it.
4. A disrupted day still closes honestly instead of being abandoned.
5. What it reports back is believed, because it is evidence.
6. Nothing is lost — no action, no record, no day.
7. It stays out of the way for the other twenty-three hours.

Shippable means the eight core journeys above work reliably, on a phone,
in both themes, without data loss. It does not mean feature-complete.
