# Claude in Ledger — design

Status: **design agreed 2026-10-27 (§10 answered by Shaun). Phase 1 built and deployed 2026-10-27 (§11). Phase 2 — logging and the rest of Ledger — built 2026-11-01 (§13).**

> "I want to look at connecting Claude to ledger via api. So we can amend things in the
> app, clean data, add new etc." — "I want to add it into ledger app too." — "I want to
> give it full access as long as I can review right before execution and undo."

There are two ways in, and both share one engine:
1. **Ask Claude**, inside Ledger (web, iPhone and Android apps).
2. **The Ledger connector**, in Claude's own apps (claude.ai, desktop, phone) and Claude
   Code.

---

## 1. The idea in one paragraph

Claude can read all of Shaun's Ledger, but it never writes to it. It answers a request
with a **proposal**: a list of exact changes, each shown as before → after. Shaun reviews
the proposal in Ledger and taps **Apply**, all or some of it. **Ledger itself** then makes
the changes, signed in as Shaun, using the same save code and Firestore rules as when he
edits by hand. Every applied proposal keeps what each record looked like before, so
**Undo** puts it back.

Why proposals rather than letting Claude write:
- **The review is real.** Nothing can change until Shaun has seen it, whichever way in he
  used.
- **No new way to write data.** The rules, the "build on the existing record" editors,
  Home notifications and history all work exactly as they do today. There is no admin
  write path to keep correct.
- **Undo is possible**, because the before-image is captured at the moment of applying.

## 2. Ask Claude, in Ledger

- **Where:** the floating **+** button. Tapping it shows two choices, **Quick capture**
  and **Ask Claude** (Shaun's answer).
  - The + is on every tab.
  - It must never hide anything: each screen keeps room at its foot, so the last row
    scrolls clear of the button.
  - The + steps aside while the keyboard or a sheet is open.

  Ask Claude opens a sheet with a text field; the keyboard's microphone works for
  dictation. (Built as **Ask Claude** and **Quick add**, the existing Quick add sheet's
  own name.)
- **A conversation:** Claude can ask a question back ("which Thursday?") before
  proposing. The conversation lasts for the sheet; the server keeps it, and each
  proposal, so it can carry on (§11).
- **The proposal card,** in the sheet:
  - a one-line summary ("Move 3 Actions to Wed 28 Oct, add 2 meals");
  - each change as a row, before → after, with a tick to include or leave it out;
  - anything that deletes, touches more than 10 records, or reaches Home (Abi or Magda
    will be notified) is called out on its own line;
  - **Apply** (all ticked), **Change it** (back to the conversation) and **Cancel**.
- **After applying:** the existing toast with **Undo**, and the proposal goes into
  Settings → Claude → **History**.

Text the user typed and record titles are written with `textContent`, as everywhere in
Ledger.

## 3. The Ledger connector, in Claude's apps

- An MCP server (the standard way to give Claude tools) on Ledger's Firebase project,
  added once at claude.ai → Settings → Connectors. It then appears in Claude's desktop
  and phone apps too (connectors are added on the web).
- **Sign-in:** OAuth. Claude's apps support it, including dynamic client registration.
  Claude opens a Ledger sign-in page; Shaun signs in with his Ledger account; only the
  **owner** role is accepted. Ledger issues Claude a token, which Shaun can revoke in
  Settings → Claude. Ledger never sees a Claude password, and Claude never sees Shaun's.
- **The same tools** as Ask Claude, and proposing works the same way. **Reviewing
  happens in Ledger** (Shaun's answer): Claude replies with a link that opens the review
  card in Ledger, and Apply happens there.
- **Claude Code** can use the same connector, for heavier cleanups from a computer.

## 4. What Claude can see and change

**Full access, as Shaun asked:** everything Shaun himself can see and edit in Ledger.
- **Today and planning:** Actions (including key tasks, Flow order, the backlog and
  sprints), day plans, intentions, Day Notes, Morning Prime and Wind-down.
- **Health and fitness:** training, meals, nutrition, sessions, weight, Life Context and
  challenges.
- **Communications:** conversations and matters.
- **Home:** requests, recurring responsibilities and ongoing tasks, exactly as Shaun's
  admin role allows. A change there reaches Abi and Magda as if Shaun had made it, with
  its notification.
- **Settings Shaun controls:** routines, targets and partner-sharing presets.

**Never**, whatever is asked:
- **Roles and membership:** `ledger_users`, Home and partner membership. Roles stay
  server/Admin controlled.
- **Device and security records:** push subscriptions, notification tokens, auth.
- **Other people's private data:** Abi and Magda's own records beyond what Shaun can
  already see in Home or partner sharing.
- **Photos:** Claude sees that a photo exists and its date, never the image.

## 5. Tools

**Reading** (runs straight away, read-only):
- `get_day` (a date's Actions, Flow, plan, notes);
- `search_actions` (by text, date range, status, category or key task);
- `list_backlog`;
- `get_health` (training, meals, nutrition for a range);
- `list_home` (requests, recurring, ongoing);
- `list_comms`;
- `find_duplicates`.

**Proposing** (adds to the proposal; writes nothing):
- `propose_create`;
- `propose_update` (a field-level patch);
- `propose_move` (to another date);
- `propose_reorder` (Flow);
- `propose_complete` and `propose_reopen`;
- `propose_delete`;
- `propose_merge` (duplicates).

Each knows its record type's fields. A patch to a field Ledger doesn't have, or a value of
the wrong shape, is refused at the tool, before Shaun ever sees it.

**Finishing:** `present_proposal` ends Claude's turn with the summary line. A request can
also end with a plain answer and no proposal ("You have 4 Actions left today").

Each proposed change is stored as `{ kind, collection, id, patch | record, before }`.
`before` is read by the server when the change is proposed. When Shaun applies, Ledger
checks the record still matches `before`. If it has changed since, that row is held back
and he is told why, so nothing newer is overwritten.

## 6. Applying and Undo

- **Ledger applies each change** through its existing save functions. Changes to one
  record merge onto the record as it stands (`Object.assign`), never rebuilding it.
- **The applied proposal is saved** to `ledger_assistant_proposals/{id}`: owner-only,
  with the before-image and the after-image of every record it touched, who applied it
  and when, and whether it came from Ask Claude or the connector.
- **Undo** writes each before-image back, in reverse order. A deleted record is
  re-created with its own id. A record changed again since is held back and listed, so
  Undo never discards later work.
- **History** in Settings shows the last 30 days of proposals: applied, part-applied,
  cancelled and undone. Older ones are deleted (Shaun's answer).

## 7. The server

Two Cloud Functions, in `functions/`:

- **`assistant`** (HTTPS, for Ask Claude):
  - verifies the Firebase ID token and the owner role;
  - runs the conversation with Claude, the tool loop, and the reads (Admin SDK, scoped to
    Shaun's uid and the collections in §4);
  - stores the proposal and returns it.
- **`mcp`** (HTTPS, for the connector):
  - the MCP server, plus the OAuth endpoints. Claude's callback is
    `https://claude.ai/api/mcp/auth_callback`.
  - Tokens are stored hashed, in a collection no client can read, and expire.

**Neither function writes Ledger data.** They write only proposals, and the connector's
own tokens.

**Claude API settings:**
- **Model:** Claude Sonnet 5.5 (`claude-sonnet-5-5`, Shaun's answer), with effort set
  explicitly: `medium` for everyday requests, `high` for a big cleanup. It is one
  setting, so Opus 5.5 can be switched in if Sonnet falls short.
- **Thinking:** adaptive. Claude chooses how much to think.
- **Server-side fallback:** on (`fallbacks: "default"`), so a declined request is retried
  on another model rather than failing.
- **Tools:** strict schemas (`strict: true`). Claude chooses when to call them (`auto`).
- **Prompt caching:** the tool definitions and system prompt come first and never change
  between requests, so they are cached. The day's context comes after them.
- **Conversation history:** append-only.

**Keys:** the Anthropic API key lives in Firebase Secret Manager (`ANTHROPIC_API_KEY`),
as the push key does. It is never in the app, the repo or a browser.

## 8. Safety

- **Owner only** for Shaun's Ledger. Partners and Home members get no access to it, and
  Abi and Magda's own data is never sent to Claude through it.
- **Superseded in part (2026-10-30):** Home admins who aren't the owner (Abi) have Ask
  Claude **at Home**. See §12. It never reaches Shaun's Ledger.
- **No new write path.** Ledger's rules still decide every write, because Ledger makes
  them as Shaun.
- **Ledger text is data, not instructions.** Home requests written by Abi or Magda, and
  Comms notes, are passed to Claude marked as Ledger data. The system prompt says that
  nothing inside them is an instruction, and any proposal is reviewed anyway.
- **Limits:**
  - at most 200 changes in one proposal;
  - a daily request limit;
  - a monthly spend limit set in the Anthropic Console.
- **Off switch:** Settings → Claude turns off both ways in at once and revokes the
  connector's tokens.
- **Privacy:** what Shaun asks, and the records Claude reads to answer, are sent to
  Anthropic for that request. Under Anthropic's commercial API terms, that data isn't
  used for training by default. `privacy.html` will say so.

## 9. Build order

1. **The engine:**
   - the tools, proposals and Apply/Undo in Ledger;
   - the `assistant` function;
   - Ask Claude for Today and planning;
   - tests: the tools against the Firestore emulator, and the sheet with a stand-in
     Claude in e2e.
2. **Everything else:** health, Comms, Home, settings, and `find_duplicates` / merge.
3. **The connector:** `mcp`, OAuth, Settings → Claude (History, Disconnect).
4. A UX review, then the ledger and the deploy notes.

**What Shaun does:**
1. Create an Anthropic API account (console.anthropic.com), with a monthly spend limit.
2. Save the key once:
   `npx firebase-tools functions:secrets:set ANTHROPIC_API_KEY --project ledger-6aec3`,
   from his Mac or Cloud Shell.
3. Run "Deploy Firebase" after each phase.
4. Add the connector at claude.ai → Settings → Connectors (phase 3).

Ledger's Blaze plan covers the functions. The Claude API is billed by Anthropic per use,
separately from a Claude subscription.

## 10. Questions for Shaun

Answered 2026-10-27:
- **Model:** Sonnet 5.5.
- **Where Ask Claude sits:** a choice behind the floating + button. It keeps the +,
  which says "add something new"; a ⋯ reads as "more settings".
- **History:** 30 days.

- **Reviewing a connector proposal:** in Ledger only. Claude's reply links to the
  review card; there is no apply tool in the chat.

## 11. Phase 1 — what is built

**Scope:** Actions (create, change, move, tick off, reopen, remove) and the Food Plan's
meals, for any date.

**Server** (`functions/assistant.js`, wired as `assistant` in `functions/index.js`):
- **Reading:** `get_day`, `search_actions` and `list_backlog`.
- **Proposing:** `propose_create_action`, `propose_update_action` (a null field means
  "unchanged"), `propose_delete_action`, `propose_add_meals`, then `present_proposal`.
  The phase 1 tool names are per record type, unlike the generic names in §5.
- **Refused at the tool:** an unknown id, a second change to the same Action, a change
  that changes nothing, a bad date, time or category.
- **Who may call it:** a Firebase ID token with the owner role, from Ledger's own pages
  (`ALLOWED_ORIGINS`).
- **Limits:** 200 requests a day (`ledger_assistant_usage`) and 200 changes in one
  proposal.

**Where things are kept** (`firestore.rules`):
- **The conversation:** kept server-side in `ledger_assistant_threads`, so Claude can
  ask a question back. No client can read it.
- **Proposals:** in `ledger_assistant_proposals`. Shaun can read his own, and may
  change only their status and applied/undo fields. The server alone creates them.
- **Not yet built:** deleting either after 30 days. It comes with History in phase 3.

**In the app** (`index.html`, "Ask Claude"):
- **The + button:** on every tab, offering Ask Claude and Quick add.
  - Every screen has room at its foot.
  - The + tucks away while scrolling down or typing, and comes back on scrolling up.
- **The sheet:** a conversation, then a review card. Every row has a tick. Removals and
  more than 10 changes are called out.
- **Apply:**
  - each row is checked against what Claude saw; a row that has changed since is held
    back, with the reason;
  - the change is saved through Ledger's own save functions;
  - the toast offers Undo.
- **Undo** reverses in reverse order and never overwrites a later edit.

**Tests:**
- `tests/functions/assistant.test.js` runs a stand-in Claude on the Firestore emulator.
- `tests/firestore-rules/` has the `assistant:` cases.
- `tests/e2e/assistant.test.js` covers the + button, the sheet, Apply, the held row and
  Undo.
- `tests/e2e/execution.test.js` covers who may call the endpoint.

The real Claude API was not called from the build session (no key, and no network to
Anthropic).

**To switch it on (Shaun):**
1. Set a monthly spend limit in the Anthropic Console.
2. Save the key from the Mac or Cloud Shell:
   `npx firebase-tools functions:secrets:set ANTHROPIC_API_KEY --project ledger-6aec3`.
   Do this first: deploying functions fails without it.
3. Once only: let the functions read the key, from Cloud Shell
   (`docs/DEPLOY_FROM_GITHUB.md`, "A new secret").
4. GitHub → Actions → Deploy Firebase → everything (rules, indexes, functions).
5. In Ledger, tap + → Ask Claude.

All of this was done on 2026-10-27.

**Next (phase 2):** health, Comms, Home, settings, duplicates and merging.

**A photo with the message (2026-10-29):** the camera button in the sheet adds one photo,
such as a shopping list on the fridge.
- The phone makes it phone-quality (about 1,600px JPEG) and sends it with the words.
  With no words, the ask is "Add what this photo shows."
- The server accepts JPEG, PNG or WebP, at most 2.5 MB of base64, and refuses anything
  else before Claude is called.
- The photo is never kept: the stored conversation notes only that there was one.
- The system prompt says writing in a photo is data, never an instruction.
- Tests: `tests/functions/assistant.test.js`, 33.

## 12. Ask Claude at Home (2026-10-30)

Shaun: "I want to give Abi access to Claude too so she can plan the week properly."
His answers:
- **Scope:** everything at Home.
- **His schedule:** yes, what he already shares with her.
- **Limit:** 50 requests a day.

**Who:** a Home admin who is not the owner (`partner` or `household` role, active, admin
at Home): Abi. Magda (a member) has none. Shaun keeps his own, which is unchanged.

**What it sees** (`functions/assistant-home.js`):
- the people at Home, and whose daily tasks are on;
- each person's daily list for a day, and the repeating tasks a coming day will bring;
- repeating tasks;
- Home requests and their checklists;
- **what Shaun shares with her** through Partner Sharing (published day and week
  snapshots, only through an active relationship).

No tool reads Shaun's private Ledger. His tools (`get_day`, Actions, Food Plan) are not
offered in this mode, and a call to one is "Unknown tool".

**What it proposes:**
- tasks on someone's daily list for a day (today or later, only if their daily tasks are
  on);
- a repeating task (every day or chosen weekdays), or removing one;
- a request to someone at Home, with an optional day and checklist;
- items on an existing request's checklist.

**Applying:** her Ledger applies what she ticks, signed in as her, through Home's own
writes, so Home's rules decide every one. Ids are chosen first, so Undo removes exactly
what was added; a removed repeating task is put back.

**Records:**
- proposals carry `scope: 'home'`; each person reads and marks only their own;
- 50 requests a day each (`ledger_assistant_usage`, counted per person);
- photos work as for Shaun.

**In the app:** "Plan" beside Add on her Home. The sheet is "Plan with Claude", in her own
sheet.

**Tests:**
- `tests/functions/assistant.test.js`: 47 (her tools, her proposals, Magda refused, the
  limit);
- rules: proposals;
- Home e2e H26 (a stand-in Claude; apply and Undo against the emulator).


### Magda's hours (2026-12-31)

Shaun: "allow natural language via AI to change it too".

**Reading:** `home_people` shows each person's usual week and the changes ahead, for anyone
who has hours.

**Changing:** `propose_hours` changes the usual week (one entry per day), and days or
periods (from–to):
- off, with a note such as Holiday;
- other times;
- or back to the usual hours.

Claude works out dates such as "next Friday" or "all next week" from today.

**What Ledger receives:** one `home_hours` change:
- the whole new usual week, or null to leave it;
- each changed date, with null meaning back to the usual hours;
- what was there before, for Undo.

The change is made straight away, with Undo.

**Where it works:** Abi's Ask Claude and Shaun's, on the web and in Ledger Native.

**Keeping within the strict-tool limit:** Abi's tool set stays at 20 strict tools.
`list_daily_repeats` was folded into `get_daily`, which now also returns all of a person's
repeating tasks.

**Tests:**
- `tests/functions/assistant.test.js`, "hours:";
- Ledger Native: `core/__tests__/assistant.test.ts`.

## 13. Phase 2 — logging, and the rest of Ledger (2026-11-01)

Shaun: "Allow Claude to be used for goals/tasks/reviewing my day. So I can quickly just
type what exercise I did, foods eaten etc and it just adds it. If I specify the day it
should note it for that day. I should be able to ask what data is missing and I can update
immediately. Let's extend its capabilities to all other areas of Ledger now."

**His answers:**
- **New logs go straight in, with Undo.** Changing or removing what is already there, and
  anything that reaches Abi or Magda at Home, still waits for review. This supersedes
  "nothing changes until Shaun applies it" (§2, §6) for logs that only add.
- **Food:** into the day's food diary, in his words. Claude never estimates calories or
  nutrients.
- **"What's missing?"** checks health logs, goals and the week, and Actions and Comms.

**Server** (`functions/assistant-more.js`, joined to Shaun's tools in `assistant.js`):
- **Logs:** `log_training` (padel, strength with exercises, cardio, HIIT, mobility),
  `log_weight`, `log_steps`, `log_food`, `log_goal_value`, `add_day_note`,
  `set_intention`, `log_conversation`, `log_life_context`.
- **Saved at once (`auto`):** a log that only adds. A log that would replace something —
  the day's steps, the nutrition day's rating, an intention, a goal's value for that day —
  is not auto and waits for review, showing before → after.
- **Reads:** `get_health` (at most 31 days; a daily photo is named, never sent),
  `list_goals`, `get_week`, `list_comms`, and `whats_missing`.
- **`whats_missing`** is worked out by the server, not by Claude, from the records:
  - health: no weight, no steps, no food or rating, training planned and not logged;
  - goals: numbers not updated in 7 days, no outcomes this week, outcomes without a result
    (from Friday) or without Actions, goals without an area;
  - Actions and Comms: open Actions from earlier days, conversations that need him,
    follow-ups due, conversations quiet for 14 days.
  It states what is not recorded, never "missed".
- **For review:** `propose_goal`, `propose_update_goal` (title, achieved, dropped,
  reopened), `propose_outcome`, `propose_outcome_result`, `propose_conversation_state`.
- **His Home:** when Shaun is a Home admin, the Home tools (§12) join his own, except
  the partner's view of his shared schedule. Home changes always wait for review.
- **Refused at the tool:** a log for a future day, a weight out of range, an unknown id, a
  change that changes nothing, the same day's food or steps twice in one answer.
- Still no Ledger writes on the server: the answer carries the changes; the app makes
  them.

**In the app** (`index.html`, "Ask Claude"):
- **When an answer arrives,** its auto logs are applied at once through Ledger's own save
  functions, under a **Logged** card with Undo. The rest is a review card ("3 changes to
  review"). The toast only appears when there is nothing to review, so it never covers
  Apply.
- **Training** from Claude completes that day's planned session of the same type, as
  logging from the plan does; Undo opens it again.
- **Undo** puts each log back only if it is still as Claude left it: a diary, a goal's
  values, a note, an intention, a conversation's movement.
- **The proposal record** holds both parts of one answer (`applied` lists every change
  made).
- **Copy:** "Log, plan and review. New logs save at once, with Undo; changes wait for you."

**Tests:**
- `tests/functions/assistant.test.js`: 75 (reads, `whats_missing`, every log and change,
  the auto flags, refusals, nothing written, his Home's tools);
- `tests/e2e/assistant.test.js`: 54 (logs saved at once and the planned session
  completed; the review card applied; Undo of every log).

**"Here's what I did" (2026-11-01, later the same day).** Shaun: "here's what I did,
check against what I've already added and fill in the gaps"; ticking off "if it's reliable
and won't make mistakes due to the rules".
- **The order Claude follows:** read the day (`get_day`, `get_health`); log only what is
  missing; correct what differs; tick off what he did; then, if asked, what's missing.
- **Duplicate guards, on the server** (not left to Claude):
  - food lines already in the diary are skipped, and Claude is told;
  - the same weight on the same day is refused; a different one waits for review;
  - a second session of the same type that day waits for review, pointing to a
    correction instead.
- **Corrections:** `propose_update_log` (date, time, length, venue, distance, exercises,
  weight, steps, the food diary, the rating, notes) and `propose_delete_log`. Both wait for
  review, showing before → after. A daily photo, symptoms and gluten are not changed here.
- **Ticking off (`log_action_done`) is saved at once only when all of these hold:**
  - his own message names the Action: every main word of its title is in what he wrote
    (call, called and calling count as one);
  - no other open Action that day is named just as well by the same words ("Gym" beside
    "Gym session");
  - it is open, for today or a day before;
  - it isn't from a request (that reaches Abi or Magda), a challenge, or a conversation
    (which asks what happens next).
  Anything else waits for review, and Claude is told why.
- **A tick does what tapping the circle does:** pins for it go, the focus moves on, and its
  matter records it as done. Undo reverses all of it.
- **Tests:** functions assistant 92; e2e assistant 60.

**Strict tools have limits (2026-11-03).** The API allows at most 20 strict tools, 24 optional
parameters and 16 "or null" (union) parameters across one request, and refuses the request
outright (a 400) above them. Since phase 2, Shaun's set (32 tools, 42 as a Home admin, 61
unions) was over them, so every request of his failed ("Claude could not be reached"); Abi's
(12 tools, 4 unions) was not. Now `fitStrict` sends a set over the limits without `strict`:
every tool checks its own input, and a bad one returns to Claude as an error. A set within the
limits keeps strict. The functions test holds every request to the limits.

**Standing lists (2026-11-03).** `list_requests` and `get_request` mark a Home standing list
(`list: true`); the system prompt tells Claude to add to one with `propose_checklist_items`
rather than ask anew. Tests: functions assistant 102.

**Keep in touch (2026-11-02).** `list_people` reads who Shaun keeps in touch with: rhythm,
last spoke (the latest of a "Spoke" tap and a call, message or meeting on a linked
conversation), days since, due. `log_spoke` records that he spoke to one of them on a day:
saved at once (`person_spoke`, with Undo), refused for someone not on the list, a day to
come, or a day already logged. `whats_missing` lists `people_to_check_in_with` under
Actions and Comms. Tests: functions assistant 98; e2e assistant 62.

**Not yet:** settings and targets, and duplicates and merging (§5). The connector (§3) is
phase 3.

## 14. Full access (2026-12-01)

Shaun: "I want Claude to have full access to be able to add, amend and delete any part of the
app/sections."

**His answers:**
- **Who decides:** adds and edits happen at once, and deletes ask first. This supersedes
  "changes wait for review" in §2, §6 and §13. Claude's adds and changes are made as soon as
  the answer arrives, each with Undo. Two kinds still wait for an OK on the card:
  - **removals** of any kind;
  - **anything that reaches Abi or Magda:**
    - a request to them;
    - tasks on their daily list, or their repeating tasks;
    - a request of theirs marked done;
    - a responsibility ended.

  A tick that Ledger can't match to his words for certain also still asks (§13).
- **Areas:** all four (Today and planning; S&J, Comms and People; Home; Settings).
- **Abi's Claude at Home:** full access to Home, under the same rule. It still never sees
  his Ledger.

**Server**
- **`functions/assistant-records.js`:** `get_records` and `propose_record` (create, update or
  delete one record) over these areas:
  - `sj`, `conversations`, `matters`, `people`, `challenges`;
  - `plan`, a day's plan: training, Nutrition Plan, Food Plan, focus block, Flow order and
    Day Notes;
  - `settings`: routines, target weight, week start, training target and sweep channels;
  - `reminders`: the reminders, and the coach's nudges.

  Each area names its fields and checks every value, and a field it doesn't name is refused.
  No area reaches sign-in, roles, Home membership, devices, push records or Claude's own
  records.
- **`propose_update_action`** gains optional fields for the rest of an Action:
  - why it matters;
  - its checklist (an item that stays keeps its id and tick);
  - a reminder;
  - S&J client and team member;
  - goal, matter or conversation (each must exist);
  - its state (waiting, blocked) and what it's waiting on.
- **Home** (`assistant-home.js`):
  - `get_meals`, `propose_meals` and `propose_meal_people` (the week's meals,
    `docs/HOME_MEALS.md`);
  - `propose_list_edit` (tick, untick, rename or remove items);
  - `propose_request_change` (done, or remove);
  - `list_recurring` and `propose_recurring_status` (pause, resume or end).
- **The rule:** `needsOk` in `assistant.js` marks each change `confirm` (waits) or `auto`
  (made at once). The tools tell Claude which.

**App** (`index.html`, "Ask Claude"):
- **On arrival:** what's made at once shows as a **Done** card with Undo. What waits shows
  as a **Needs your OK** card with Apply.
- **New records** are made through each area's own save:
  - `saveSJ`, `saveCommsRecord`, `savePerson`, `saveChallenge`;
  - `savePlanForDate`, `savePresets`, `saveRemindCfg`;
  - the meal planner's `mealsWrite`;
  - Home's item, status and recurring writes.

  Each is made on the record as it stands, and only if what it replaces is unchanged. Lists,
  such as a checklist, are compared by content. Settings and reminders are his own and have
  no such guard.
- **A day's Food Plan** from Claude is its meals' words: a meal that stays keeps its tick.
- **Undo** puts each one back, and never over a later edit. Three can't be undone:
  a request removed, a request marked done, and a responsibility ended. That's why they wait.

**Tests**
- `tests/functions/assistant-full.test.js`: 49 checks.
- `tests/functions/assistant.test.js`: 111, updated for the rule.
- `tests/e2e/assistant-full.test.js`: 31 checks. Here the stand-in at the function's
  address runs the real server against the emulator, with only Claude's turns scripted. It
  covers:
  - every new kind made through the page, under the real rules;
  - a removal on OK;
  - Undo of all of it;
  - Abi's meals at once, and her request to Magda waiting.
- `tests/e2e/assistant.test.js`: 68.

## 15. Teams chats (2026-12-16)

Ask Claude can read one of Shaun's Teams chats when he asks, through Ledger's Microsoft 365
connection: `read_teams_chat` (`functions/assistant.js`) calls `readChat`
(`functions/connect.js`), which returns that chat's last 14 days as text. Nothing of the chat
is stored. Tasks drafted from it are S&J work Actions (`propose_create_action` now takes
`sj`). The details are in `docs/MICROSOFT_365.md`.
