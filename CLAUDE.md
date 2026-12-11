# Ledger shared coordination

Before doing any meaningful work, read `PROJECT_LEDGER.md`.

`PROJECT_LEDGER.md` is the shared coordination file between:
- Shaun
- ChatGPT
- Claude Chat
- Claude Code

Rules:

1. Read these sections before coding:
   - Current State
   - Product Vision
   - Product Principles
   - Agreed Architecture
   - Decisions Log
   - Current Task
   - Handoffs

2. `PROJECT_LEDGER.md` is the coordination source of truth, but the repository code is the implementation source of truth.

3. Do not contradict an agreed decision without surfacing the conflict first.

4. Execute only the active Claude Code handoff unless Shaun explicitly expands scope.

5. Do not start unrelated work because it appears in Next or Open Questions.

6. After meaningful implementation work:
   - update Current State if necessary
   - add meaningful product/technical decisions to Decisions Log
   - add completed work to Recently Completed
   - update Current Task
   - write a concise next handoff for ChatGPT or Claude Chat if review is needed
   - clear the Claude Code handoff when your assigned work is complete

7. Keep updates concise, factual and useful.
   Do not turn PROJECT_LEDGER.md into a full technical changelog.

8. Do not erase another agent's unresolved handoff unless the work is complete or Shaun explicitly changes direction.

9. If repository reality and PROJECT_LEDGER.md disagree:
   - inspect the code
   - document the mismatch
   - do not silently assume the ledger is correct

10. Main branch may be used unless Shaun explicitly asks for a separate branch.

11. Do not make product decisions that materially change UX/data behaviour unless:
    - they are already agreed in PROJECT_LEDGER.md, or
    - Shaun explicitly approves them.

---

# UX standard

`docs/UX_PLAYBOOK.md` is the authoritative UX standard for Ledger. Read it before
UI work; it is not repeated here.

- Check every new UI, UX, navigation, interaction and visual change against it.
- Functionally complete is not product-complete. Use the playbook's Definition of
  Done, not "it works".
- Ledger should feel like a polished, modern 2026 consumer app — never a
  prototype or an admin dashboard.
- If an implementation choice conflicts with the playbook, flag the conflict in
  the report; never silently ignore the playbook.
- For substantial UI work, run a separate UX/polish review (playbook §35) after
  the functional work passes.
- Reuse established components and interaction patterns (sheets, drag handles,
  completion controls, section headers, empty states) rather than creating
  one-off behaviours.

---

# GitHub is the backlog

Issues are the canonical backlog for discrete work. `PROJECT_LEDGER.md` is
coordination state, not a task list — do not maintain a duplicate issue list
in it. Reference Issue numbers instead.

| Where | Holds |
| --- | --- |
| GitHub Issues | Discrete backlog items |
| GitHub Project ("Ledger — Road to Shippable") | Workflow status and Priority |
| `PROJECT_LEDGER.md` | Current state, durable decisions, current task, handoffs |
| `docs/PRODUCT.md` | Durable product definition |
| `docs/UX_PLAYBOOK.md` | Authoritative UX standard and Definition of Done |
| `docs/UX_PRINCIPLES.md` | Interaction philosophy |
| `docs/DESIGN_SYSTEM.md` | Visual/component system (an audit of what exists) |
| `docs/ROAD_TO_SHIPPABLE.md` | Quality framework — what to examine, not what to do |
| `docs/RELEASE_CHECKLIST.md` | Release gate |

## Labels

One **Type** label per Issue: `type: friction`, `type: bug`, `type: feature`,
`type: polish`, `type: technical-debt`.

One or more **Area** labels: `area: ui`, `area: ux`, `area: performance`,
`area: accessibility`, `area: mobile-pwa`, `area: data`, `area: architecture`,
`area: security`, `area: testing`.

Labels never represent workflow status, and never represent priority. Status
and Priority live on the Project.

## Critical rule

**An Issue existing in GitHub does not authorise implementation.**

Claude Code may implement an Issue only when:

1. Shaun explicitly asks for it; or
2. it is part of the currently active Claude Code handoff in
   `PROJECT_LEDGER.md`.

Capturing something and building it are separate acts. A backlog full of
unbuilt Issues is the system working correctly.

## When implementing tracked work

- Reference the Issue number.
- Understand the acceptance criteria *before* writing code. If they are
  missing or ambiguous, resolve that first.
- Move the Issue to **In Progress** where Project access permits.
- Make the smallest coherent change that satisfies the criteria.
- Test it.
- Move it to **Test** rather than Done where Shaun or device verification is
  required.
- Link the implementing commit or PR on the Issue.
- Close only once the acceptance criteria are actually satisfied. Close as
  *not planned* rather than inventing a "Won't Do" column.

Do not opportunistically fix unrelated backlog items while working on another
Issue unless they are genuinely inseparable. Note what you noticed instead —
that is a capture, not a fix.

---

# Short command protocol

Shaun may use these shorthand commands:

## Ledger CCode
Read PROJECT_LEDGER.md, inspect current repo state, execute only the active Claude Code handoff, update PROJECT_LEDGER.md, then stop.

## Ledger Capture
Shaun is handing over an observation, irritation or idea to be recorded — not
built.

- Search existing Issues first. If a substantially identical Issue exists,
  update that Issue rather than opening a duplicate.
- Otherwise create an Issue using the matching template (friction / bug /
  feature).
- Apply one Type label and one or more Area labels.
- Place it in **Inbox** where Project access permits.
- Leave acceptance criteria blank if they are not yet known.
- **Do not implement it. Do not change product code.**
- Report the Issue number and title, and stop.

## Ledger Sync
Read PROJECT_LEDGER.md and repo state. Report:
- stale information
- contradictions
- unresolved handoffs
- implementation drift

Do not code unless explicitly asked.

## Ledger Status
Return a concise factual project status only.
Do not code.

## Ledger Update
Update PROJECT_LEDGER.md with the latest explicitly agreed decision/status.
Do not implement product changes unless separately instructed.

If Shaun provides a normal detailed instruction instead of a short command, follow that instruction and use PROJECT_LEDGER.md for context.

---

# File discipline for PROJECT_LEDGER.md

- Do not dump long chat transcripts into PROJECT_LEDGER.md.
- Do not paste every Claude response into it.
- Store durable decisions, current state and handoffs only.
- Keep Current State current.
- Keep Decisions Log durable.
- Keep Current Task singular.
- Keep Next short.
- Keep handoffs actionable.
- Prefer linking to commits/files over copying large code blocks.
- Do not delete historical decisions just because implementation changed; append a superseding decision where needed.

---

# Repository notes

These are observed facts about this repo, useful before making changes.

## Shape
- **Single-file app.** All product code — HTML, CSS and JavaScript — lives in
  `index.html` (~25,400 lines). There is no build step, no bundler, no framework
  and no package manager for the app itself.
- `functions/` is the only separate codebase: the push sender and Home's server
  jobs. `push.js` is the one notification engine (`sendPushToUser`); `index.js`
  wires the Firestore triggers (Current Focus, Partner request Updates, Pin now,
  Home request updates and lists, ongoing-task updates, watched checklist ticks, the Home migration) and the hourly
  `onRecurringTick` and `onDailyTick`, and the every-minute `onReminderTick` (`remind.js`:
  Shaun's reminders), plus `connections`/`msCallback` (`connect.js`: Microsoft 365 for the
  Comms sweep, `docs/MICROSOFT_365.md`; and every two minutes `onTeamsCaptureTick`, which turns
  Shaun's "ledger: …" Teams messages into S&J Actions), and `accountableSync` with the plan and weight
  triggers (`accountable.js`: the two-way sync with aCcountable, `docs/ACCOUNTABLE_SYNC.md`), and the coach
  (`coach.js`, `docs/COACH.md`): `onActionCreatedWhy` (Claude's "why it matters" line on a new Action) and
  `onNudgeTick` (up to three nudges a day, only when the day is slipping), and `onMealsCookTick` (`meals.js`: an 8am
  notification to whoever is cooking that day at Home, `docs/HOME_MEALS.md`), and the two-way calendar (`calendar.js`,
  `docs/CALENDAR.md`): `googleCallback`, `onCalendarTick` (every five minutes), `onActionForCalendar`,
  `onPlanForCalendar` and `onCalendarPrefsWritten`; Google and Microsoft events into `ledger_calendar_days`, and
  Ledger's timed things out to a "Ledger" calendar in each account. `recur.js` generates recurring Home responsibilities
  (`docs/HOME_RECURRENCE.md`); `daily.js` runs each person's daily tasks
  (`docs/HOME_DAILY.md`); `migrate.js` moves Partner Sharing into Home.
  `assistant.js` is Ask Claude's server (with `assistant-home.js` for Home admins,
  `assistant-more.js` for logging and the rest of Ledger, and `assistant-records.js` for full
  access to the remaining areas; `docs/CLAUDE_ASSISTANT.md`).
  It has its own `package.json`. Tests are in `tests/functions/` (the engine,
  on the Firestore emulator) and `tests/e2e/execution.run.js`, which starts
  the Auth, Firestore and Functions emulators.
- `native/` (since 2026-10-23; notifications, app links and the iOS Today widget since
  2026-10-26): the iOS and Android apps,
  Capacitor shells that load `https://ledger.sgj.luxe` (`native/README.md`,
  `docs/NATIVE_MIGRATION.md`). The page's native hooks live in `index.html` (the "native
  apps" block), are guarded by `window.Capacitor` and must stay inert on the web —
  `tests/e2e/native-shell.test.js` checks both sides.
- `app/` (since 2026-12-10): **Ledger Native**, an Expo prototype of Today, a second iPhone
  app (`luxe.sgj.ledger.native`) on the same account and data (`docs/NATIVE_EXPO.md`).
  TypeScript, unlike the rest of the repo; its own `package.json`. `src/core/` ports Today's
  rules from `index.html`: a change to those rules in `index.html` should be made there too.
  `npm test` and `npm run typecheck` in `app/`. Excluded from Vercel and Pages. A push that
  changes `app/` ships it by itself (`.github/workflows/ledger-native.yml`: an over-the-air
  update, or a TestFlight build when native code changed). Shaun approved that, 2026-12-11; it
  is the one push-triggered deploy besides Vercel, and it never touches Firebase.
- Other root files: `sw.js` (service worker), `manifest.json`, `fonts/`
  (self-hosted woff2 subsets), `hero-mountain.webp`, app icons, `vendor/pdfjs/` (pdf.js for
  PDFs on Actions, loaded only when one is opened).
- `docs/` holds product documentation, not code: `PRODUCT.md`,
  `UX_PRINCIPLES.md`, `DESIGN_SYSTEM.md`, `ROAD_TO_SHIPPABLE.md`,
  `RELEASE_CHECKLIST.md`. `.github/ISSUE_TEMPLATE/` holds the Issue templates.
- `docs/DESIGN_SYSTEM.md` is an audit of what the UI currently is, including
  its inconsistencies. It is not a spec to conform code to, and the items it
  marks **Needs design decision** must not be resolved unilaterally.

## Conventions
- Match the surrounding style: ES5-era vanilla JS (`var`, function
  expressions), no arrow functions in app code.
- Per-date state belongs on that day's plan record (`ledger_plans/<date>`).
  Per-week state (outcomes, later reviews) belongs on `ledger_weeks/<week start>`.
  Per-device UI preference belongs in `localStorage`.
- **Editors must build on top of the record they edit** (`Object.assign({}, existing, {...})`).
  Rebuilding an object from scratch has silently destroyed sibling fields more
  than once. Treat it as a bug pattern.
- User-supplied text is written with `textContent` or as an input `value`,
  never interpolated into an HTML string.
- **Navigation:** six tabs, Plan · Today · Me · Comms · S&J · Home (S&J since 2026-11-18). `goView(view)` is the
  one way to change view; `currentView` is always the real view (`calendar`,
  `stats` and `focus` sit under the Me tab's switch). Use `goCalendarOn(date)` for a
  dated link. Tabs add no browser history.
- **One responsive app.** Wider screens are CSS over the same DOM (breakpoints
  768 / 1024 / 1200 / 1600px, in the "Wider screens" block at the end of the
  stylesheet). Today's `.today-top/-main/-side/-extra` and Focus's
  `.focus-col-*` wrappers are `display: contents` on phones — keep new Today
  sections in the wrapper that preserves the phone order, and beware
  `:first-child` rules on their children. JS checks `isWide()` only for
  presentation (inline Day Notes, Plan day pane); never fork business logic.

## Persistence
- Firebase Firestore (project `ledger-6aec3`) with a complete localStorage
  fallback — the app must keep working with no network and no Firebase config.
- Live `onSnapshot` listeners drive re-renders; a save generally triggers a
  render rather than the caller updating the DOM directly.
- **Firebase Authentication is the identity boundary.** Firestore rules are in
  `firestore.rules` (owner-only private data; roles in `ledger_users`; a narrow
  shared namespace for Partner Sharing), with emulator tests in
  `tests/firestore-rules/` and an end-to-end suite in `tests/e2e/`.
  Private listeners start only after the owner role is confirmed — never add a
  read of private data before that. A partner reads only published projections;
  never give a partner a view of a private collection, and never put a
  partner-written string (including a document id) into markup. Runbook: `docs/SECURITY.md`. A build with
  `apiKey: "YOUR_API_KEY"` (tests, local dev) stays local and account-free.

## Deploys and the build stamp
- **Production is `https://ledger.sgj.luxe`, on Vercel**, deployed from `main` on
  every push (GitHub deployments by `vercel[bot]`, environment `Production`). It is
  the one canonical origin: browser code works from the page's own origin and names
  production once (`LEDGER_HOME` in `index.html`) for emailed links and the legacy
  note. Cloud Functions take it from the `APP_URL` param, which defaults to it.
  Deep links are query strings on the root (`?openAction=`, `?request=`, `?view=`),
  so there are no routes and nothing to 404.
- **Firebase (rules, indexes, functions) is deployed by hand**, never by a push:
  from Shaun's Mac (`npx firebase-tools deploy …`) or the manual GitHub Actions
  workflow `.github/workflows/deploy-firebase.yml` (keyless, `firebase` environment,
  `main` only; `docs/DEPLOY_FROM_GITHUB.md`). Claude Code sessions have no Firebase
  credentials. Never add a trigger that deploys on push.
- `vercel.json` sets the build command, `node scripts/vercel-build-info.js`, and one
  header: `/.well-known/apple-app-site-association` is served as JSON, for the iOS
  app's Universal Links (approved by Shaun, 2026-10-26; `.well-known/` also holds
  Android's `assetlinks.json`). The script writes `buildInfo.js` from Vercel's build
  metadata (`VERCEL_GIT_COMMIT_SHA`). No framework, rewrites or routes. Keep it that way.
- **Standing practice after pushing:** confirm the Vercel Production deployment
  for the pushed SHA reached `success`
  (`GET /repos/sgj-92/Ledger/deployments?environment=Production`, then its
  statuses). `ledger.sgj.luxe` and `*.vercel.app` are not reachable from Claude
  Code sessions, so live checks are Shaun's.
- **GitHub Pages is legacy/transitional.** It still builds `main` with Jekyll
  (github-pages 232; "pages build and deployment"), shows a "Ledger has moved"
  link, and never redirects. Its stamp is `buildInfo.pages.js`, a Liquid template
  rendered with `site.github.build_revision`. `_config.yml` excludes the
  placeholder `buildInfo.js`, `scripts/` and `vercel.json`.
- The committed `buildInfo.js` is a placeholder (`sha: null` → "local build").
  **Never write a SHA into it by hand.** `index.html` has no front matter; keep it
  that way.
- **Markdown in this repo is rendered through Liquid on Pages.** github-pages
  enables `jekyll-optional-front-matter` by default, so every `.md` file here —
  this one, `PROJECT_LEDGER.md`, `docs/` — is published as HTML via Liquid. A
  double opening brace or a brace-percent pair in any of them is a Liquid tag,
  and an unterminated one fails the Pages build. Write them in words.
- The Focus footer shows the stamp ("Build abc1234 · Live: Up to date"). The stamp
  is loaded with the page and never fetched from GitHub. Only the freshness
  *comparison* reads GitHub, via the public, unauthenticated commits API. **No
  token ever goes in client code** — no GitHub, Vercel or Firebase Admin
  credential.

## Verifying changes
- Automated tests live in `tests/firestore-rules/` (rules, emulator) and
  `tests/e2e/` (Partner Sharing, auth, deep links and PWA basics against the Auth
  and Firestore emulators). Everything else is verified by driving the app in a
  headless browser (Playwright against a local static server) and reading the
  rendered result — not by assuming.
- A JS syntax check over the inline `<script>` block is a cheap first gate
  before any browser run.
- For layout changes, screenshot every tab and the main sheets at 390px before
  and after and diff the images: the phone layout should not move unless the
  change is meant for phones.
