# Ledger Native: the Expo prototype

`app/` in this repository. Started 2026-12-10.

## 1. What it is, and why it sits beside Ledger

Shaun wanted to see what Ledger feels like as a true native app.

- **Ledger Native is a second app on the iPhone,** next to Ledger. It has its own bundle ID,
  `luxe.sgj.ledger.native`, so neither one replaces the other.
- **It uses the same account and the same data,** read and written under the same Firestore
  rules. A tick in one shows in the other at once.
- **Ledger itself is untouched:** the web app, and the Capacitor apps in `native/` with their
  widgets.
- **This adds to the 2026-10-23 decision; it does not reverse it.**
  - That decision was "Capacitor, not React Native", and "the web app remains the product".
  - That is still true. Ledger Native is a prototype for one slice: a way to feel the
    difference before deciding anything bigger.

## 2. The slice: every tab (Plan, Today, Me, Comms, S&J, Home)

| Here, natively | What it does |
| --- | --- |
| **Today's Actions** | In the day's order: roadblocks first, then open, then done. Each shows its "why it matters" line, key task, time and kind. |
| **Tick off** | The 44pt circle. A haptic, then a toast with Undo. |
| **The Action sheet** (in full, 2026-12-14) | As Ledger's, in Ledger's order: the Action and why it matters (with "Suggested by Claude"); Status (not started, in progress, waiting or blocked with a few words, done; for a past day, disrupted with a reason, or not done); Scheduled for (quick days, or any day from iOS's calendar) and key task; Time, Duration and Remind me (at its time, 10 minutes before, or any time); where it came from; its own checklist (ticks, edits and additions save as you make them; paste several lines for several items); Category; Smith & Johnson with client and who it's with; Moves; Goal, Part of (matter), Conversation and Minimum version; the private updates, with a note box; then focus with a timer, Pin now and Delete (with Undo on Today). Save at the foot; Cancel asks before throwing changes away. |
| **Add to today** | A title and its kind. Claude's why line follows from the server, as for any new Action. |
| **Morning Prime** | Plan and Move, with today's intention. Ticks, skips, Later, choosing key tasks, the focus block, the sweep, meals, the plan review, the weigh-in and the body photo happen here. Save completes it only when every step is resolved. Plan and Move each fold once every step in it is resolved, and open or fold with a tap on the header. **The daily reminder** (Settings): on, the time and the days; a notification on the phone at that time (a tap opens Prime), and Prime opens by itself when the app is opened after it, once a day, until it's done. It's Ledger's own Morning Prime reminder (`ledger_meta/reminders`), so Ledger's server also pushes it to his other devices, and both go quiet once Prime is done. |
| **The focus block** | When, how long, on what. Start runs the timer for the time the block has left. |
| **The focus timer** | The same timer as Ledger's, on `ledger_meta/currentFocus`. It counts down full screen, with +5 and +15. A notification on the phone rings when it ends, even with the app closed. |
| **Flow** (2026-12-14) | Today's Overview / Flow switch. The day on a line, as in Ledger: Actions and training in the day's order, timed ones by time; the calendar's events in their places (read only; tap one for its details and a link to it in Google Calendar or Outlook); all-day events as chips above the line; the focus block's band; free time; and where now is. Tick an Action there, or tap it for the Action sheet. Training opens its form to log it. |
| **The Backlog** (2026-12-14) | A row on Today when anything from earlier days is unfinished, opening the Backlog: oldest first, each with its kind, its state (waiting, disrupted, not done) and how old it is. **Today** moves the one record to today (something not done is planned again); the circle ticks it off; tapping it opens the Action sheet. What you tick or move stays in place until the sheet closes. |
| **Finishing a conversation's or a matter's Action** (2026-12-14) | Done on an Action in a conversation logs it there, then asks what happens next, as Ledger does: waiting on them, waiting on someone else (who?), no action, or the matter complete, with an optional follow-up day; "Leave as it is" changes nothing more. Done on one in a matter logs the movement on the matter. |
| **The Comms sweep and Replies** (2026-12-14) | Morning Prime's sweep step, and "Sweep your channels" on the Replies Action, open the sweep as Ledger has it: his channels (choosing one counts it as gone through), a name and return (or "Name — channel", or a pasted list), the list by channel with what's carried from earlier days, and Done sweeping. A name tapped offers Star, Make an Action, Move to Comms, Keep in touch and Remove. "Edit channels" changes his list. The Replies Action follows the list as in Ledger, and ticking it off marks everyone on it replied. |
| **Morning Prime's own steps** (2026-12-14) | Plan main meals (the day's food plan: add one or several, tap one to change it, tick one eaten, which writes it into the day's food diary as Ledger does, or "No meals to plan today"); Toilet & weigh-in (kg, the time and a note). A Prime Action on Today ("Prime · …", from "Later") opens its step. "Later or skip a step" puts a step on Today as an Action, or skips it; "Finish the rest later" does that for every step left; "Skip Morning Prime today" skips the day, with Undo. A Later step's Action ticks itself off when the step is done. |
| **The Day Plan and training** (2026-12-14) | Morning Prime's "Review today's plan", and "Edit plan" under Today's new **Health & fitness** section, open the Day Plan as Ledger has it: Direction (the intention), the day's Actions, Health & fitness (rest day, the training planned with its details, the Nutrition Plan including "TBD by aCcountable", the Food Plan), Constraints and Day notes, each folding with what it holds in its header; Save draft, or Finish planning to declare the day planned. Planned training opens Ledger's activity form here, in both modes: log what happened (padel's result, sets and players; exercises and sets, or a class; cardio's type and distance; mobility's focus; HIIT's outline; time, duration, place and notes), or save and finish later; or plan its details, log from there, or remove it from the plan. Flow's training rows open the same form. |
| **Plan** (2026-12-14, a tab) | iOS's own tab bar, Plan then Today, as in Ledger. The week, one row a day: a switcher (step a week, choose one from four back to eight ahead, "Back to this week"), the week's **Outcomes** by area (each with its goal and its Actions; add one, or open one to change it, set how the week went, add an Action to it or remove it), the seven days (Planned, Draft or Unplanned; what's planned; the calendar's first event; a constraint mark; today's row with its strip of actions, training, nutrition, meals and the roadblock), and **Meal ideas** (add, change, delete). A day opens its Day Plan, which works for any day: its Actions (add one to that day), training, Food Plan and the rest. The week's Friday and Sunday reviews are still Ledger's. |
| **Photos and PDFs** (2026-12-14, a native build) | Morning Prime's **Body photo** step: take one or choose one, see it, the time, and Log photo (Save, or Delete, once there is one). On the **Action sheet**, Photos (up to four: Add photo takes one or chooses several; a photo opens full screen, with Delete) and Files (up to five PDFs of 5 MB: Add a PDF from Files; a PDF opens in iOS's own viewer; touch and hold, or ···, for Delete). The same ones Ledger shows. |
| **Comms** (2026-12-15, a tab) | Plan, Today, then Comms in the tab bar. **Replies** at the top (who still needs a reply today, folding with its count; + opens the sweep; add a name with its channel). Then the Communications Centre: search, All / Personal / Business, and Needs me, Waiting, Follow-up, People and All, each with its count. All shows each open matter with its conversations, then the ones in no matter, then Closed behind a toggle. A **conversation** opens its sheet: its name, Personal or Business, who has the ball (one tap, logged), who it's waiting on, a follow-up day, the matter it's part of (or a new one), S&J for business, the current position, its Actions (+ Add action: any day, Communicate, linked to it, its matter and its S&J client or team), its movement (log Received, Sent, Call or a Note), then people, channel, notes and who it keeps in touch with; Mark closed or Reopen. A **matter**: its name, status, position, its conversations (+ Conversation), Actions, one timeline, area and the goal it supports. **People**: who's due a check-in, Spoke today, and a person's sheet (how often, Personal or Business, a note, the conversations that count, Pause, Stop keeping in touch). **+ Conversation** and **+ Matter** ask for a name first. **Quick capture**: one person per line ("James — reply about accounts"), where from and the category; each line shows whether it's someone new or goes into a conversation already here (the same name only; tap a line to change it); every line becomes Needs me, and it never makes an Action. |
| **Home** (2026-12-15, a tab) | Plan, Today, Comms, then Home in the tab bar, once Home's membership is confirmed from the server (not at Home: "Set up Home", which opens Ledger). The pinned tiles (the week's meals, pinned lists, each person's daily tasks), then For me, Others and Overdue (each a filter) and + Add, then **Today** (with an admin's "Chase …" rows), **Upcoming**, **Ongoing** (Finished behind a toggle), **Recurring**, **Lists**, **Recent updates** (All activity) and People. A row's circle marks it done at once, written after Undo has passed (one on his day is ticked through his Action). A **request** opens its sheet: from and for, why, where it stands, then what can happen next as Ledger has it (I'll do it, Today or Choose day onto his day as one private Action, Done, Can't do with a reason, Pass on, Reopen, an admin's Mark done), his Action, Edit, Withdraw, its checklist (tick, star, rename, paste a list), Everyone at Home can see it, Delete, and its updates with Add an update. **+ Add**: a new request, something I'll do, or one with a checklist. A **list** (tick, add, clear ticked, an admin's pin), someone's **daily tasks** (by day; the day's list is made with the first task), the week's **meals** (this week or next; a meal for each of them with "Same for", a note, who's cooking) and an **ongoing** task (its steps, They replied, Mark finished or Reopen, its updates). His requests follow his Actions here too (Ledger's reconcileHome). |
| **Me** (2026-12-15, a tab) | Plan, Today, Me, Comms, S&J, Home: Ledger's order, with Comms, S&J and Home behind iOS's More (Shaun's choice). A switch for **Calendar**, **Progress** and **Goals**, kept on this phone. **Calendar**: the month (‹ ›) with each day tinted by what was recorded, up to four dots, a gold mark for Actions, the day's outcome as a ring and a ring for life context; Show (All activity, Training, each kind, Weight, Nutrition, Steps); the summary for the filter (training days against the weekly target, a kind's sessions against its targets, weigh-ins, nutrition days, steps), with Set a weekly target. A day: View day (the Day Plan), its Actions and Roadblocks (tick with Undo), Planned, Recorded (each opens its own form: weigh-in, steps or training for that day), Life context (an editor: the kind, the days, still going or resolved, the areas, a note), its outcome, and Log a session for this day. **Progress**: Your goals with a mini chart; Following through (eight weeks: planned, done on the day, done later, moved, still open; tap a week; Actions moved three times or more); Last 7 days (training, weight, nutrition, context); Training frequency (week, month, quarter or year against the targets); the challenge tile; Steps; the nine Health & training cards, each opening its detail (eight weeks of bars, the goals it supports, View in Calendar, every entry), with Weight (trend, chart, current, average, weekly check-in, recent weigh-ins) and Steps (bars, average, total, days logged) their own. **Goals**: This week (does the week's work move a goal, outcomes done, the Friday, Sunday and Quarter reviews done or due); Business and Personal, each year goal with its 90-day goals, its signals, View progress and + 90-day goal; Achieved and dropped. A goal's page: why it matters, its 90-day goals or the year goal above, the measure (a chart and Add value; or the weight; or the records it counts), effort by week, and its history in the weeks' outcomes, reviews and quarter results. New and edit goal (everything, with Mark achieved, Drop, Make active again and a two-tap Delete). Active focus and Completed, the target weight, Settings and the version. The rules (`core/me.ts`, `core/goals.ts`, `core/progress.ts`, `core/calendar.ts`) port index.html's. |
| **S&J** (2026-12-15, a tab) | Plan, Today, Comms, S&J, then Home in the tab bar (with six tabs, iOS puts the fifth and sixth behind its own More). Kicker Smith & Johnson, title The business. Three counts (today, overdue in red when any, waiting), then **Today** (+ adds an Action already marked S&J), **Overdue**, **Waiting on others** and **Coming up**, each with Show all past 12, 5, 6 and 5. Rows are Today's, with the state first, the time, "Client · with Name" and the age, and the day when it isn't today. **Comms**: active business or linked conversations, needs-me first, + for a new business conversation, and Business in Comms. **Clients** and **Team**, each with what's open, + to add one, and the archived ones on request. A client or team member's page: the open Actions (+ Action for or with them), the conversations linked to them (Link a conversation, or a new one), Notes, and Edit details (name and main contact or role; Archive or Restore). The Action sheet's Client and With pickers end with New client… and Someone new…; Today's rows show "Client · with Name" too. The rules (`core/sj.ts`) port index.html's Smith & Johnson block. |
| **Reviews, Catch-up, logs, challenges and Ask Claude** (2026-12-16) | Nothing on Me hands off to Ledger now. Goals' chips open the **Friday and Sunday reviews** (the week's outcomes with Done / Partly / Not this week, the week in numbers, the measures to update, the review's questions; Save and finish later, or Approve; Draft with Claude) and the **quarter review** (the quarter in numbers, each goal's Achieved / Carry over / Drop, the next quarter's goals, notes; Close the quarter). The Calendar's Review day opens **Catch-up** for that day (or the oldest day still waiting): the day's Actions (Done, Move to the next day, Keep waiting, Another day, Move all), training (Done as planned, Edit first, Add the session), nutrition, the possible-gluten questions, life context, the overall day and the journal; Skip all with Undo; Close moves on to the next waiting day. **Nutrition** (the day's rating, food diary, daily checks, exposure, calories, Close nutrition, Reopen), **Symptoms** (and old gluten records), and a **body photo** for any day open here. Progress's challenge tile opens the **challenge**: its daily tasks and weekly targets, logging against them, adding and changing them, Edit challenge. **Ask Claude** (✦ in Today's header, and "Ask Claude instead" when adding an Action): Ledger's own assistant on Ledger's server, signed in as Shaun; its changes are made at once with Undo, and removals wait for an OK. A few Home changes it can propose still say "made in Ledger for now". |
| **All of Home** (2026-12-16) | Nothing at Home hands off to Ledger now. **Set up Home** (with Abi as an admin when Partner Sharing is on). **People** (add someone with a household or partner account, a role at home, Remove from Home and Add back) and **Notifications** (Current focus, Requests & updates, and an admin's Requests between others, as Ledger saves them for its own notifications). **+ Add** has every option Ledger's has: a new request, something I'll do, today's plan or a checklist, a **recurring responsibility** (the list, one's view with Pause, Resume and End, and its form), **several tasks at once** (who and when for all or each, a preview, Try again for any that failed), a **list for everyone** (the list can be renamed or removed), **daily tasks** (start them for someone, the morning message, repeating tasks, Stop) and an admin's **ongoing task**. An ongoing task's **steps**, **Waiting on**, Change, Chase today and Edit, and **Move to Ongoing** from a request. Checklists: Move to tomorrow, Another day, Move what's left, and a bell to be told when an item is ticked; Tell me when it's done; photos on a request. Ask Claude now makes every Home change it can propose. Still in Ledger: dragging checklist items or steps into a new order. |
| **Comms, Prime and Settings** (2026-12-16) | Nothing in the app needs Ledger now (a quiet "Open Ledger" link stays at the foot of Settings). **Comms:** Check Outlook & Teams in the sweep (Ledger's `connections` server, adding names only), the sweep's channels with Outlook & Teams' Connect (Microsoft's sign-in opens in Safari and returns to the Ledger website, so come back to the app yourself) and Disconnect and where mail and chats go; **Focus on replies**; Quick capture as Ledger's (preview, then each line's where-it-goes, source, category, follow-up and matter). **Morning Prime:** its other steps were always plain ticks; the **routine editor** for Plan, Move and Wind-down (on and off, rename, add, reorder with Reorder, delete your own). **Settings** in Ledger's groups: account, Notifications, aCcountable, People at Home, **Appearance** (Dark or Light, and Ledger, Ocean or Plum, Ledger's own colours; a new look restarts the app; System waits for a native build), the week's first day, training targets and the activities that count, the routines and Prime's reminder. Plan opens on a given week ("Plan next week" from a review). |
| **Day notes, Quick log, sharing, focus, sprints, Wind-down, reminders, calendars** (2026-12-16) | Today gains **Day notes** (saved as you type), **Quick log** (Ledger's tiles, each opening the app's own form for the day), **Evening Wind-down** (a card that leans forward from its hour; Review today opens Catch-up, Plan tomorrow the Day Plan, then the routine's own ticks), ◷ the **focus timer** (10–90 min on something new or one of today's; the Lock Screen's countdown follows), **↻ Reset sprint** (one thing per line, Next, Make it my focus, Wrap up with Keep / Make Action / Drop) and **Share snapshot** (publish today or this week to Abi with Ledger's presets and sections, Update, Stop sharing; or the daily handoff text for Claude through iOS's share sheet). Settings gains **Reminders** (the coach's nudges, the built-in reminders and your own; the server sends them to the devices with Ledger's notifications on), **Calendars** (Google and Outlook accounts, which calendars show, Sync now, Disconnect) and the Wind-down hour. Signing in to Microsoft or Google opens inside the app and closes by itself once connected; Appearance's System follows the phone (both from the 2026-12-16 build). Not here: a snapshot image, making or renaming share presets, and live republishing of a share (it follows later changes while Ledger web is open). |
| **Minimum day** (2026-12-16, with Ledger) | As Ledger's (docs/PRODUCT.md): Prime's "How's today?", Today's switch, the "What will you commit to today?" step (`/minimum`), the Minimum section and Everything else, Prime and Wind-down shrunk, Catch-up's Minimum day, the Showed up line and Progress card. The rules are `core/minimum.ts`, named as index.html's. |
| **Moving things in Flow, and hidden events** (2026-12-16) | Flow's untimed rows move as on Ledger: hold one (its time and capsule) to lift and drag it, ⋯ for Move up / Move down / Open (a timed row: Move what's left after this), and **Select** (choose rows, After this on a timed item, Move after…, Tomorrow); VoiceOver has Move up and Move down (`core/flowMove.ts`, saving the plan's `dayFlow` and `actionOrder` as the web does). An event's detail has **Hide from Flow** (this day); hidden events leave the timeline and its free time and wait in **Hidden events · N** at the foot of Flow, where Show in Flow brings one back (`core/hiddenEvents.ts`; the plan's `hiddenEvents`). |
| **Hide done and past** (2026-12-16) | A quiet word at the foot of Flow, "Hide done and past" / "Show done and past in the timeline" (prefs `flowHideDone`, as the web's `ledger_flow_hide_done`). When on, done Actions and training, ended events and past free time leave the timeline for a collapsed **Done and past · N** section above Hidden events; Move up/down step only through what is shown (`core/flowDone.ts`, mirroring the web's `flowDoneSplit`). |
| **Tick off events; move timed things** (2026-12-16) | A timed event row has a completion circle, and the event sheet has Mark done / Mark not done: `ledger_plans/<date>.doneEvents`, Ledger only (`core/doneEvents.ts`, as the web's `calDoneIds` / `setCalEventDone`). A ticked event is struck through and goes to Done and past when that's on; the count and free time are unchanged. A timed Action or training that isn't done can be dragged or moved with ⋯ Move up / Move down, but only past untimed rows, never a timed one (shown or folded), so never past an event (`flowMoveRange` / `flowCanStep` in `core/flowMove.ts`; the web's `flowClampTimed` / `flowCanStep`). |
| **Sign Morning Prime** (2026-12-19, with Ledger) | "Commit to today" above Save: the pledge, the intention, open Actions and training (the minimum on a Minimum day), and a preview of the signature: tapping it opens **Sign** (`/sign`, a full-screen modal that can't be swiped away and has nothing scrolling, 2026-12-21: in the sheet, its drag took the stroke), with the pad at the signature's 320×120 proportions as wide as the screen; Done hands the strokes back to Prime (`ui/Signature.tsx`, react-native-svg and PanResponder). Completing an unsigned Prime needs a signature; "Sign with a tap" for VoiceOver. Saved as `ledger_plans/<date>.primeSignature` in the same write as completion; Today's Prime card shows it small with "Signed HH:MM" (`core/signature.ts`). |
| **Training as the focus** (2026-12-21) | Today's planned training sheet has "Set as current focus" (no timer, its planned length, or the usual lengths), as the web's trainFocusBtn, so the session shows in the Live Activity and the Focus widget; "Current focus ✓ · Clear" when it is. |
| **Add a name from Replies** (2026-12-21) | The Replies Action's sheet has "Add a name": a channel (the last used stays chosen) and a name, onto today's sweep (`AddReplyName` in `ui/SweepList.tsx`), as Ledger's Replies card does. |
| **The Day Plan inside Morning Prime** (2026-12-25) | Prime's Plan half shows the Day Plan's sections in place (`ui/DayPlan.tsx`, shared with `app/plan-day.tsx`; the form in `core/dayPlan.ts`): Actions carry the key tasks step (☆/★ on each row, up to three; "No key tasks today"), Health & fitness the meals step, then Constraints and Day notes, then Finish planning (the plan review), then the other steps. In Prime they save as you go (chips at once, text after a pause and on leaving the field). The Day Plan sheet keeps Save draft / Finish planning and gains the stars. Sheets now scroll a focused field above the keyboard (`automaticallyAdjustKeyboardInsets`; Day notes was hidden). |
| **A slimmer top of Today** (2026-12-21) | Once Morning Prime is done or skipped, its card and the focus block card fold into one slim row: "✓ Prime · 11:46" (the tiny signature when there's room) · "◎ Focus 13:00 Replies", each part a button (Prime; the focus block). Minimum day and Reset sprint moved into Today's ⋯ menu (with Settings); Minimum day shows a ✓ there when on, and a one-line note on Today. Before Prime is done the cards show as before. Preview: `?primedone`. Since the same day, the Prime part sits on the intention line instead ("✓ Signed 11:46" at its end, opening Prime), and the slim row is the focus block alone, shown only when there is one. |
| **Prime asks "Ready?"; the sweep's tick** (2026-12-21) | Prime's reminder asks "Ready to start your Morning Prime?" with two buttons (the notification category `prime-ask`, set at runtime, so no new build): **Yes, start · 20 min** sets Morning Prime as the Current Focus with that timer (so the Live Activity, the Focus widget, the Mac and the timer's end alert follow) and opens Prime; **Not yet…** opens "When can you do it?" (10 min · 15 min · 30 min · 1 hour, or a time today) and the same question comes again then (one snooze at a time, cancelled once Prime is done). The timer is Settings → Prime timer (10–45 min), stored as `timerMin` on the Prime item of `ledger_meta/reminders` (`core/primeAsk.ts`). The server's push to his other devices is unchanged. **Comms sweep:** choosing a channel only selects it; "Done with <channel>" ticks it and Undo unticks, as on the web. |
| **Word kept** (2026-12-19, with Ledger) | Me → Progress, first: what was signed for at Morning Prime against what happened, over 30 days. Signing now keeps the list (`primeSignature.commits`, Actions as `a:<id>` and training as `t:<type>`, not Prime's own step Actions). Each item is kept (that day), late (the next), moved, deleted or broken; today's and yesterday's unsettled items are in grace (`core/wordKept.ts`, as index.html's `wordKeptSummary` / `wordKeptBasis`). The card has the rate, the split and the streak, and Claude's blunt take from `ledger_meta/wordKept`. The server's `wordKept` (`data/wordKept.ts`) is asked when the numbers change, or on Ask again; if it isn't there, the numbers stand alone. Tap for `/word-kept`: repeat offenders, by weekday, and every signed day. |
| **Shops on Home lists** (2026-12-16) | On a standing list, an item's edit has a Shop row (the list's shops, New shop…, Any shop); open items group under each shop, A–Z, with Any shop last and a + to add straight under a shop; the list remembers each item's shop (`ledger_home_requests/<rid>/shops/<key>`) and gives it back when the item is added again (`core/homeShops.ts`, `data/homeShops.ts`, mirroring the web's `shopKey` / `shopsOf` / `groupByShop`). |
| **Recipes and dragging on Home lists** (2026-12-28) | On a standing list an item can be for one or more recipes (`recipes`, up to eight names): a Recipe row under the Shop row while editing (several at once, New recipe…), a quiet "Lasagne · Curry" line under the item, filter chips above the list (All, then each recipe with what's left; still grouped by shop; per list on this phone until the app closes), adding while filtered adds for that recipe, and **+ Add a recipe** (`app/home-recipe.tsx`): a name and a pasted ingredient list, where what's already open on the list is marked for the recipe and the rest are added under their remembered shops. Names come from the list and from Meals this week and next (`core/homeRecipes.ts`). Open rows have a grip: drag within a shop to reorder, or under another shop to move it there (remembered), with a gold line where it lands and the shop lit; VoiceOver gets Move up / Move down (`ui/ListDrag.tsx`, PanResponder and Animated, so over the air). |
| **Let people know** (2026-12-16) | A quiet button at the foot of a standing list opens `/home-list-notify`: a toggle for each other person at Home who can see the list (the last pick remembered in prefs, `ledger_list_notify_pick`; the first time, everyone), the summary of what's left by shop, an optional note, Send. It writes one `list_notify` comment (`data/homeShops.ts` `notifyList`) and the server pushes to those ticked (`functions/push.js`). |
| **The Lock Screen** (2026-12-14, §7) | The **Intention** widget (today's intention from Morning Prime) and the **focus as a Live Activity**: pinned with "On it for" counting up when there's no timer, or the time left when there is. |
| **Home Screen widgets** (2026-12-17, §7) | **Today** (small, medium, large: the day's count and what's still to do, with Morning Prime while it isn't done), **Flow** (medium, large: the day in order with times, events and the now line) and **Focus** (small, medium: the focus with its timer). Circles on Today and Flow tick Actions and events off in the widget; Ledger Native saves them the next time it's open (`core/widgetModel.ts`, `widgets/home.ios.tsx`). |
| **Strength by its type** (2026-12-21) | The Strength form's "What you did": Exercises, A class or **Just the type** (Upper body, Lower body, Full body, Push, Pull, Legs, Core, or "+ Add your own", kept in `presets.strengthTypes`). One chosen is enough to log; saved as `workoutType` on the session and plan entry, and Today, Flow and the session summary read "Strength · Upper body". No Bodyweight field any more; an older value stays on the record. As Ledger. |

**Handed to Ledger** (through `https://ledger.sgj.luxe/?…`, which opens the Ledger app):

- Nothing the app shows hands off now. Still only in Ledger: dragging to reorder (checklists, steps), Settings' exercise rename and merge, the password, Partner Sharing and the Home migration, Partner Sharing's setup, presets and Abi's partner requests, the snapshot image, Today's Recorded activity list and the build info (2026-12-16: Shaun asked for everything, in phases; this is what's left).

## 3. The data contract

Ledger Native writes the same records as Ledger, in the same shapes. The pure logic is ported
from `index.html` into `app/src/core/` and unit-tested.

- **Actions** (`ledger_commitments`):
  - a change writes only the fields that changed (`updateDoc`), so every other field stays;
  - done and reopen set `execState` as Ledger does;
  - a move adds to `moveCount`, and ends the key-task place on the old day;
  - each change records its facts in `ledger_action_updates` (completed, status, moved), in
    the same batch.
- **Completing an Action:**
  - removes its pins;
  - clears the focus if the focus was on that Action.
- **The plan** (`ledger_plans/<date>`):
  - `morningPrime` and `focusBlock` are each written as a whole field, built on the stored
    value;
  - the plan's other fields are never touched;
  - a day with no plan yet starts from Ledger's base record.
- **Saving never waits for the server** (2026-12-14). Firestore shows a write on the phone
  at once and keeps it until the server has it, so a sheet closes as soon as you save, the
  way Ledger's web app does. A write the server refuses shows one "Couldn't save" alert.
- **Not loaded before the role check:** no owner data is read until `ledger_users/<uid>`
  says `owner`. Anyone else sees "Ledger Native is the owner's Today" and can sign out.
- **Morning Prime's reminder** (2026-12-14): Settings writes `ledger_meta/reminders` whole,
  built on the stored record: the `prime` item (`time`, `days`, `on`) and `tz`; his other
  reminders stay as they are. First turned on here, it starts as every day. The phone keeps a
  notification for each reminder day two weeks ahead, none today once Prime has
  `completedAt`; the day Prime last opened itself is a preference on the phone.
- **What it reads:**
  - the day's Actions, plan and sessions (for the weigh-in and the photo);
  - `ledger_meta/presets` (the routines) and `ledger_meta/currentFocus`;
  - `ledger_calendar_days/<today>`, the server's copy of the day's calendar events
    (`docs/CALENDAR.md`), read only;
  - unfinished Actions (`status` planned, partial, not done or disrupted), for the Backlog,
    which keeps those from earlier days (as Ledger's `isBacklogAction`).
- **The Action sheet also writes** (as Ledger's sheet does):
  - a note: a `ledger_action_updates` record of type `comment`, from the owner;
  - the checklist: `checklist` on the Action, at each change;
  - Pin now: a `ledger_pins` record, which Ledger's server sends to his devices;
  - Delete: the Action's record removed (Undo writes it back under the same id), and the
    focus cleared if it was on it;
  - a new category: the Action's id taken out of its old section's `groupOrder` on its day's
    plan;
  - a reminder: `remindAt` on the Action, and `ledger_meta/reminders.tz` set to the phone's
    timezone if it differs.
  - a photo: `ledger_commitments/<id>/photos/<photo>` = `{ data, mediaType, byUid, createdAt }`,
    a JPEG about 1,600px, smaller until it fits one document (as Ledger's `photoFromFile`);
  - a PDF: `ledger_commitments/<id>/files/<file>` = `{ name, size, mediaType, parts, byUid,
    createdAt }`, its base64 in `parts/<0..n-1>` = `{ i, data }` of 700,000 characters, all in
    one batch so it is listed only when whole (Ledger writes the parts first, then the
    listing); Delete removes the listing and its parts.
- **The body photo**: the day's `photo` session in `ledger_sessions`, `photoDataUrl` a JPEG
  data URL at 900px and 0.65, as Ledger's activity form makes it, with `activityTime`. Delete
  removes that session.
- **A conversation's or matter's Action done** (as Ledger's `afterLinkedCompletion`): the
  record's `log` gains the entry (the latest 80 kept), with `lastActivityAt` and `updatedAt`;
  the next step sets `attentionState`, `waitingOn` and `nextFollowUpAt` and logs the state;
  "Matter complete" closes the conversation and the matter (`status`, `closedAt`). Only those
  fields are written.
- **The Comms sweep** (as Ledger's): each day's names on that day's plan (`sweep`: items,
  checked channels, `sweptAt`), written as the whole field built on what's stored; ticks on
  a carried name write to the day it sits on. The Replies Action (`sweep-<date>`) is kept in
  step with the list as Ledger's `reconcileSweepAction` does, by either app: made when a name
  is waiting, moved on from an earlier day, done (with `sweepDoneAt`) once everyone is
  replied to, reopened by a later name, removed when the list empties. Move to Comms makes a
  `ledger_conversations` record (Needs me); Keep in touch a `ledger_people` one (every two
  weeks); Edit channels sets `ledger_meta/presets.sweepChannels`.
- **Morning Prime's steps** (as Ledger's): meals are the plan's `meals` (and
  `mealsAcknowledged` for "No meals to plan today"); a meal ticked eaten adds its line to the
  day's `nutrition` session (`foodDiary`, `planMealLines`) and unticking takes it out again.
  The weigh-in is a `weight` session (`weightKg`, `activityTime`, `notes`). Later writes
  `morningPrime.later` and one `prime-<date>-<step>` Action per step; skipping the day writes
  `skipped` (reason `day`), `skippedDay` and `completedAt`, and Undo takes only those out.
- **The Day Plan** (as Ledger's `collectPlanData`): `restDay`, `trainingTypes`,
  `trainingDetails` (only for the types still planned), `carbLevel`, `fasting`,
  `carbByAccountable`, `carbSource`, `roadblocks`, `dayNotes`, and `planReviewedAt` on Finish
  planning, written as those fields; the intention goes to `morningPrime.intention`.
- **Training** (as Ledger's activity form): a log is a `ledger_sessions` record of the type
  (with its fields as Ledger writes them), and the plan entry `trainingDetails[type]` gains
  `completed`, `completedAt`, `sessionId` and `inProgress: false`; editing a recorded one
  changes that session. Save and finish later and Save to plan write the planning fields onto
  the entry (later marks it `inProgress` and keeps a match's result and sets, or the
  bodyweight). A new exercise joins `ledger_meta/presets.exercises`; a new cardio type joins
  `cardioTypes` if he keeps it.
- **Plan** (as Ledger's): the shown week's plans, Actions (by `date`) and calendar days
  (`ledger_calendar_days`, read only), `ledger_weeks`, `ledger_priorities` and `ledger_meals`,
  only while the tab is shown, and the Actions naming an outcome (by `outcomeId`) while its
  sheet is open. An outcome is saved in the week's `outcomes`, the whole list written back
  built on what's stored (`saveOutcome`), with the rest of the week's record kept; removing one
  clears `outcomeId` on the Actions naming it. A meal idea is `{ text, createdAt }`.
- **Also read:** the plans of the last 14 days and today (the sweep's carried names), and
  `ledger_people` while the sweep is open.
- **The Action sheet reads**, only while it is open: `ledger_sj`, `ledger_weeks`,
  `ledger_priorities`, `ledger_matters` and `ledger_conversations` for its choices, and the
  Action's own `ledger_action_updates`.
- **Moving a Backlog Action to today** changes the one record, as Ledger's `movedToDate`:
  the date, `movedFromBacklogAt`, `originalDate` and `moveCount`, the key-task place ended,
  and a not-done or disrupted one planned again.
- **Comms** (as Ledger's): `ledger_conversations`, `ledger_matters`, `ledger_people` and
  `ledger_sj` while the tab or a Comms sheet is shown, and the Actions linked to a record (by
  `conversationId` or `matterId`) while its sheet is open. A new conversation, matter or
  person is the whole record under a new id, in Ledger's shape (`openNewCommsSheet`,
  `savePerson`); a change writes only its fields with `updatedAt`, so the rest stays; a state,
  a category change and a logged line add to `log` (the latest 80), and anything but a state
  sets `lastActivityAt`. A matter's status sets `closedAt`. A person's links are `personId` on
  the conversations; Spoke today adds the day to `spoke` (the latest 60); Stop keeping in touch
  removes the person, and the conversations stay. Quick capture writes each touched
  conversation whole, built on the stored record (`cqSave`), the same records again on a retry.
  An Action added from a record carries `conversationId`, `matterId` and, for an S&J client or
  team, `sj`, `clientId` and `teamId`.
- **Home** (as Ledger's; a shared namespace under `firestore.rules` ledger_home_*). Its own
  member record first, from the server; nothing else at Home is read until it says he's an
  active member. Then, for his home: the members, the requests (an admin reads all of them),
  ongoing tasks, recurring templates, daily-task settings, the two weeks' meals, and the items
  of open checklists, today's daily lists and the standing lists (a request's updates and items
  while its sheet is open). Every write is Ledger's own, key for key (`hrWrite`, `hrAccept`,
  `hrClaim`, `hrPassOn`, `hrDelete`, `hrMarkRead`, `ogPost`, `ogWrite`, `mealsWrite`, a daily
  list made with its first item): a change goes with its history entry in one batch, the entry's
  `createdAt` the server's time; taking one onto his day is one transaction that makes the
  private Action and tells the request only where it went. Server-only fields are never written.
  His requests follow his Actions (`reconcileHome`): only from today's Actions, the unfinished
  ones, or the Action read fresh from the server, never a remembered copy, so it never undoes
  the web's own sync. Everything at Home is shown as text.
- **S&J** (`ledger_sj`, owner-only, as Ledger's). A new client or team member is the whole record under a new id, `{ kind, name, detail, notes: '', status: 'active', createdAt, updatedAt }` (as `saveSJ` and the Action sheet's `sjNew`); an edit, the notes, Archive and Restore write only their fields with `updatedAt`, so the rest stays. Linking a conversation sets its `sjId` (and `category`, business when it has none) with `updatedAt`. A page reads its Actions by `clientId` or `teamId` (one field, no index); the tab reads only what's already live (today's Actions and the open ones). An Action from the tab's + is `sj: true` with neither id.
- **Me** (`ledger_sessions`, `ledger_priorities`, `ledger_focus`, `ledger_life_context`, `ledger_meta/presets`; owner-only, as Ledger's). Me reads only once it (or one of its sheets) is first opened. Sessions are read all-time **without the body photos** (`type in` every other type, one field, no index), since photos carry their image in the record; a month's photos are read by date for the Calendar and Progress, and the all-time photo count is a server count. The Actions from 1 January (or eight weeks back) on; a Calendar month's Actions, plans and day outcomes (`ledger_day_status`, by id) by date; the moves for Following through are one `ledger_action_updates` read (`ownerUid` and `type == 'moved'`, at most 3,000), as the web's. A goal's Add value writes only `values` (today's replaces today's, the last 60 kept); status writes only `status` and `closedAt`; an edit or new goal is the whole record built on the stored one (as `openPrioritySheet`); Delete removes it, its 90-day goals, Actions and outcomes keeping their links. A focus area and a life context record are written whole, built on the stored one (life context with `updatedAt`). The target weight and the weekly training target are one presets field each (`targetWeightKg`; `trainingTarget` built on the stored object). Steps and weigh-ins for any day are that day's session, built on it. A training session logged from the Calendar for a day whose plan didn't have it leaves the plan alone, as the web does.
- **Reviews** (`ledger_weeks/<week start>`, `ledger_quarters/<YYYY-Qn>`). A review saves on top of the week's record: `reviewDrafts[area]` for Save and finish later, `reviews[area]` (with `at`, `editedAt`, `measuresUpdated`) to approve; outcomes' results as the Plan tab writes them. The quarter's record keeps its goals' results, notes and a draft; closing it writes `at`. Measures update their goals' values as Ledger's review does.
- **Catch-up** (`ledger_day_status/<date>`, merged): `draft`, `caughtUpAt`, `closedAt`, `skippedAt`, `symptomsChecked`, `symptomsUnknown`, the status and the journal, as `openCatchUpSheet`. Skip all's Undo puts each day's record back exactly as it was. An Action's Done or move goes through the Action sheet's own writes.
- **Nutrition and symptoms** (`ledger_sessions`): the day's nutrition record is edited on top of itself, so aCcountable's food, a ticked meal's diary line and its notes stay; a symptom record, linked to an exposure by id, as the web writes it.
- **Challenges** (`ledger_challenges`, and on the day's plan `challengeLog`, `challengeTaskEdits`, `challengeActions`): logging and editing as Ledger's; today's challenge Actions are made in one transaction with the plan, so a second phone can't make them twice.
- **Ask Claude** (Ledger's `assistant` function, `https://us-central1-ledger-6aec3.cloudfunctions.net/assistant`): a POST with Shaun's Firebase ID token, `{ threadId, message, today, image }`, the same as the web; no key is in the app. The reply's proposal is applied on the phone with Ledger's own writes, and `ledger_assistant_proposals` is updated as the web does. No Firebase deploy was needed.
- **Home's forms** (as Ledger's, key for key): Set up Home writes `ledger_homes/<uid>` then the member records in one batch (`createHome`); a person is added or removed by writing their whole member record with only the fields the rules allow (never deleted); notification choices are `ledger_notification_prefs/<uid>` with Ledger's defaults. Recurring templates (`ledger_home_recurring`), ongoing tasks and their steps (`ledger_home_ongoing`, a request moved there taking its Action off his day), new lists and checklist moves (`ledger_home_requests` and their `items`), daily settings and repeats (`ledger_home_daily`), watches (`ledger_home_watches`), photos on a request (its `photos`), and several at once (`ledger_home_requests` five at a time with fixed ids, and the `ledger_home_batches` summary) are written as the web writes them, history entries in the same batch with the server's time. This app doesn't register for Ledger's server notifications, so they still go to the devices turned on in Ledger.
- **Comms, Prime and Settings:** Check Outlook & Teams calls Ledger's `connections` function with Shaun's ID token, as the web does, and adds only the names it finds to the day's sweep on its plan, as the web does (connection state is read from `ledger_meta/connections`); the sweep's channels and Microsoft routes are `ledger_meta/presets` `sweepSources` and `sweepChannels`. Focus on replies writes `ledger_focus` as the web's button. The routine editor saves `ledger_meta/presets.routines[section]`, keeping the other sections and `windDownHour`. Settings writes single presets fields (week start, training targets, counted activities). The look is this phone's own pref, never Firestore.
- **Phase 4:** Day notes are the plan's `dayNotes`. Wind-down's ticks merge into `ledger_day_status/<date>.windDown.checks`; its hour is `presets.routines.windDownHour`. The focus timer writes `timerMin`/`endsAt` on `ledger_meta/currentFocus`; a sprint is `ledger_sprints` written with the focus in one batch, and what was kept `ledger_meta/sprintKept`. Reminders are `ledger_meta/reminders`, written whole on top of what's stored, with the phone's timezone; calendar choices `ledger_meta/calendarPrefs` `{hidden}`. **Sharing with Abi** writes exactly Ledger's projection, `ledger_shared_snapshots/{owner}_{partner}_{day|week}_{key}`, then `ledger_meta/sharing`, built by the same rules (presets, sections, categories, rows switched off); Day notes, roadblocks and partner requests never reach it (tested); Stop sharing deletes it.
- **Minimum day:** defaults are `ledger_meta/presets.minimums` (`{ <area>: { text } }`); the day is the plan's `minimumDay` (`{ on, at, by, items }`); its Actions are `minimum-<date>-<area>` (`sourceType: 'minimum'`, `minimumArea`); day status `minimum`. Showed up reads, once and only to count: completed Actions by date for 365 days, training and nutrition sessions by type (never photos), and 35 days of plans' `minimumDay` and sweep time.
- **Rules:** no changes.

## 4. How it's built

- **Expo SDK 58** with React Native 0.88, TypeScript and Expo Router (`app/src/app/`).
- **React Native Firebase 27:** the native Auth and Firestore SDKs, with offline
  persistence. Firebase's Apple SDK comes by Swift Package Manager, so iOS uses dynamic
  frameworks (`expo-build-properties`).
- **Sign-in is email and password,** the same account as Ledger. The password goes to
  Firebase and is never stored by the app.
- **`ios/` is generated** by `expo prebuild` and is not committed (Continuous Native
  Generation). The app's config is `app/app.config.ts`.
- **The design preview** (`npm run preview`) builds the screens for a browser with made-up
  data. For web, Metro swaps in `src/data/firebase.web.ts` and `notify.web.ts`. They never
  reach the iPhone app and never touch Firebase. It exists to review the screens, and its
  screenshots are how this session checked the layout.
- **Tests:** `npm test` runs the core's unit tests; `npm run typecheck` checks the types.
- **Sheets (formSheet) and their ScrollView (2026-12-16).** On iOS, react-native-screens
  finds a ScrollView among a sheet's top-level native views and stretches it to the whole sheet.
  So a sheet is either `KeyboardAvoidingView` with `flex: 1` and nothing else (it flattens away)
  around one ScrollView whose first child is `SheetHead`, or a ScrollView alone. A painted wrapper
  around the ScrollView sent it off the sheet (blank Focus timer and Reset sprint). A sheet with a
  fixed head and compose bar (Ask Claude) wraps everything in a `collapsable={false}` View so its
  thread isn't stretched over the head. The preview can't show this; only the iPhone does.

## 5. Getting it onto the iPhone (Shaun, on the Mac)

The Firebase file is configuration, not a secret. It's kept out of git, like `native/`'s.

1. **Register the new app in Firebase:**
   - Console → Project settings → Your apps → Add app → iOS;
   - bundle ID `luxe.sgj.ledger.native`, nickname "Ledger Native";
   - download `GoogleService-Info.plist` into `app/`;
   - if the project's iOS API key is restricted to bundle IDs (Google Cloud → Credentials),
     add `luxe.sgj.ledger.native` to it.
2. **Install:**
   ```
   cd ~/Ledger && git pull && cd app && npm install
   ```
3. **Either, free: build from Xcode to the phone plugged in**
   - this needs **Xcode 27** (Expo SDK 58's Swift won't compile on 26.x);
   - run `npx expo run:ios --device`;
   - in Xcode's Signing & Capabilities, choose your team the first time;
   - this needs no EAS account and uses no build quota.
4. **Or, TestFlight (how it's built today, 2026-12-10):**
   - sign in and link the project: `npx eas-cli@latest login`, then `npx eas-cli init`;
   - put the project ID `eas init` prints into `app.config.ts` (`extra.eas.projectId`), or
     tell Claude Code and it will;
   - build: `npx eas-cli build --platform ios --profile production --local` builds on the
     Mac and uses no EAS build quota. Leave out `--local` to build in EAS's cloud, which
     uses the quota;
   - once, before the first cloud build, give EAS the plist:
     `npx eas-cli env:create --scope project --environment production --name GOOGLE_SERVICES_PLIST --type file --value ./GoogleService-Info.plist --visibility sensitive`;
   - send it to TestFlight: `npx eas-cli submit --platform ios`. On the first run it
     offers to create the App Store Connect record ("Ledger Native") and the App ID;
   - EAS uploads only what git tracks, so the plist reaches cloud builds as the file
     environment variable `GOOGLE_SERVICES_PLIST` (set once, above; `app.config.ts` reads it).
5. **Open Ledger Native** and sign in with your Ledger email and password. Allow
   notifications when you first set a focus timer.

## 6. Updates without a build (approved 2026-12-11)

Most changes reach the phone without a new build, as aCcountable's do.

- **`expo-updates`** is in the app, with `runtimeVersion: { policy: 'fingerprint' }`.
  - The fingerprint is a hash of the native side: native libraries, native config and
    the Expo SDK.
  - An update reaches only the builds with the same fingerprint, so it can never meet
    native code it doesn't match.
- **`.github/workflows/ledger-native.yml`** runs on a push to `main` that changes `app/`.
  - When a build with this fingerprint exists, it publishes an update to the `production`
    branch. The app downloads it on launch and runs it from the next launch.
  - When the native side changed, it starts a TestFlight build instead
    (`--auto-submit`).
  - It never touches Firebase.
- **The plist on EAS:** the `eas-build-pre-install` script copies the file variable
  `GOOGLE_SERVICES_PLIST` to `./GoogleService-Info.plist`. The config, and so the
  fingerprint, is then the same on the Mac, on EAS and in GitHub.
- **Settings → Check for updates** (2026-12-14, as aCcountable has it): ••• on Today opens
  Settings, which says what's running (the TestFlight build, or an update and its date).
  Check for updates fetches the latest and restarts into it. When one has already downloaded
  in the background, the button is **Restart to update**. Settings also has Open Ledger and
  Sign out.
- **Set up (2026-12-14):** the Ledger repository has the secret `EXPO_TOKEN` (an Expo
  personal access token, `ledger-github`), and `eas.json` has the app's Apple ID as
  `ascAppId`, so TestFlight builds started here submit themselves.

## 7. Widgets and the Lock Screen (2026-12-14; Home Screen 2026-12-17)

Built with `expo-widgets` and Expo UI's SwiftUI components, as aCcountable's widget is
(`app/src/widgets/lockscreen.ios.tsx`; `lockscreen.tsx` does nothing on the web and in tests).

- **Intention:** a Lock Screen widget (rectangular and inline). It shows today's intention
  from Morning Prime and, until there is one, the day's quote (below). Add it: long-press the Lock Screen → Customise → Lock Screen → add widget → Ledger
  Native.
- **The focus, as a Live Activity:** started when a focus is set, updated when it changes,
  ended when it's cleared. With no timer it is pinned and counts up ("On it for"); with one,
  it counts down to the end. In the Dynamic Island it's the time on the right.
- **From another device:** the app follows `ledger_meta/currentFocus` while it's open, so a
  focus set in Ledger on the Mac reaches the Lock Screen the next time Ledger Native is
  opened. Updating it with the app closed needs a push from the server to the Live
  Activity; that is not built.
- **Signed out:** both are cleared.
- **Home Screen widgets (2026-12-17):** in the same extension (`app/src/widgets/home.ios.tsx`;
  `home.tsx` does nothing on the web and in tests). Add them: long-press the Home Screen → Edit →
  Add Widget → Ledger Native → Today, Flow or Focus.
  - **Today** (small, medium, large): the date, "N of M done" with a bar, Morning Prime while it
    isn't done, and what's still to do in Flow order. Small is tap-only; medium shows about 3,
    large about 8, then "+N more".
  - **Flow** (medium, large): Actions, training and timed events (hidden ones left out, ticked
    ones struck through) with their times, and a NOW line, starting just before now.
  - **Focus** (small, medium): the focus with its time left counting down, or "On it for"
    counting up; "No focus set" when there isn't one.
  - Tapping a row opens it (an Action, the event, the training log, Morning Prime); anywhere else
    opens Today (Flow's opens Today on the Flow, Focus's the focus).
  - From midnight until the app writes the new day, Today and Flow show the day's quote, who said
    it, and "Open Ledger Native to start today" (2026-12-25). Signed out, all three say "Open
    Ledger Native".
- **The day's quote (2026-12-25, Shaun):** about 60 short, named quotes built into the app
  (`core/quotes.ts`), one a day (the same all day; picked by date as Ledger's header line is).
  The app writes a week of them with each widget timeline, plus an entry at each of those
  midnights, so a new quote is there every morning even if the app hasn't been opened. The
  Intention widget shows it until there's an intention for the day, with "Open Ledger Native"
  (or "Set today's intention" once the app has opened that day) underneath; inline, only quotes
  of 32 characters or fewer, else the prompt. A week with the app never opened runs out on the
  last day's quote.
- **Ticking in a widget:** the circle on an Action or event flips at once in the widget, but the
  widget can't reach Ledger: Ledger Native saves the tick the next time it's opened or comes to
  the front (or at once, if it's running), through Today's own paths (an Action as its circle
  does, an event in `doneEvents`). Until then the Mac and the web don't see it. A tick from
  before midnight still saves to that day. Training's circle opens its log in the app, as on
  Today. A tick on Today doesn't show on the Flow widget (or the other way) until the app opens.
  How: each timeline entry carries the whole day and differs only in its date; a circle's press
  adds its key to `toggled` in the props. expo-widgets merges a press into the entry pressed
  only, so `app/patches/expo-widgets+58.0.33.patch` (patch-package, run by `postinstall`)
  carries it to the later entries too. `expo-widgets` is pinned to 58.0.33 to match the patch.
- **Their data** is written whenever the day, the focus or the plan changes and when the app
  comes to the front, and only when it changed (each write counts against the widgets' daily
  budget). With the app closed they redraw on their own only at each thing's start and end and
  at midnight.
- **One build first:** the widget is an app extension with its own signing and an App Group
  (`group.luxe.sgj.ledger.native`). Both are created once by an interactive EAS build from
  the Mac (§5), answering yes to the new target's credentials. After that, updates work as
  before. The Home Screen widgets live in the same extension, so they need no new
  credentials, only a new build (the push that adds them starts one for TestFlight by itself).

## 8. What next could look like

Nothing beyond this slice is agreed. If the prototype earns it, the obvious next questions are:

- Does it replace the Capacitor app for Today, or stay a second app?
- Do the widgets move to it? They share a Keychain group with `native/` today.
- What else comes across? (Every tab is here since 2026-12-15; since 2026-12-16 nothing in the app hands off to Ledger, and the web-only features (Day notes, the focus timer and sprints, Wind-down, reminders, calendars, sharing) are here too. What's left is Partner Sharing's setup and a few settings.)

Those are Shaun's calls, after using it.
