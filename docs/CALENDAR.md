# The two-way calendar

*2026-12-11.* Shaun: "Ledger is becoming like a mission control which connects all aspects,
so a 2-way calendar would be beneficial".

His answers:
- both ways, with a calendar called "Ledger";
- Google (personal), Microsoft 365 (work) and a shared family calendar, read only.

This supersedes the 2026-09-23 line "Ledger does not integrate with … Google Calendar".

Built in `functions/calendar.js` (the server) and the "two-way calendar" block of
`index.html` (the app).

## 1. What it does

**In: your calendars, in Ledger.**
- The events of the calendars you show appear in Ledger:
  - in **Today's Flow**, in their places on the timeline, with all-day ones as chips above
    it;
  - on **Plan**'s day rows ("08:00 Dentist · +2 more"), and as a list in the day pane on
    wider screens.
- Tapping an event opens it, read only: when, which calendar, where, and **Open in Google
  Calendar** or **Open in Outlook**.
- Events you declined are left out.
- **What's covered:** from a week ago to 60 days ahead, in your time zone (the one
  Reminders use, else London). An event over midnight shows on both days.
- **Settings → Calendars:** switch a calendar off and its events leave Ledger. The shared
  family calendar arrives this way, as one of your Google calendars, and is marked read
  only.

**Out: Ledger's timed things, in your calendars.**
- What goes out:
  - **Actions with a time.** Done ones show "✓", and roadblocks are left out;
  - **the day's focus block**: "Focus block · Write the proposal";
  - **planned training with a time**: "Strength", or "Class · Body Pump".
- Where it goes: a calendar called **"Ledger"** in each account. It's made the first time
  and found again by its name.
- What each event holds: the time and length, and a link back to Ledger.
- What's covered: from yesterday to 60 days ahead.

**Back: what you change in a Ledger calendar comes back.**
- **An Action:**
  - moved there, it moves in Ledger. The day, time and length change, and a new day
    counts as a move for Following through;
  - renamed there, it's renamed in Ledger;
  - deleted there, the Action keeps going without a time. It's never deleted.
- **The focus block** moves with its event, to another day too. Deleted there, the block is
  cleared.
- **Training** takes the new time and length, but keeps its day in Ledger: a session
  dragged to another day goes back to its own.
- Your **other calendars are only read**. Ledger never changes them.

**When:**
- Ledger → calendars: at once (Firestore triggers on Actions and on each day's plan).
- Calendars → Ledger: every five minutes, or now with **Sync now** in Settings →
  Calendars.
- Instant updates from Google and Microsoft (their webhooks) are a later step.

## 2. What it keeps, and who sees it

| Where | What | Who |
| --- | --- | --- |
| `ledger_calendar_days/<date>` | the day's events: title, times, calendar, place, link | the owner reads; only the server writes |
| `ledger_meta/calendars` | what's connected, the calendars, when it last synced | the owner reads |
| `ledger_meta/calendarPrefs` | `hidden: { "<provider>:<calendar id>": true }`, and `homeShared` the same way (2026-12-28); each written as its own field | the owner writes; the server reads |
| `ledger_home_events/c…` | a shared calendar's events, copied for Home's calendar: title, day, time, the calendar's name | everyone at Home reads; only the server writes |
| `ledger_sync/cal_<provider>_<key>` | each Ledger thing's event id and what was last written | server only |
| `ledger_connections/google` | Google's refresh token | server only |
| `ledger_connections/microsoft` | Microsoft's (shared with the Comms sweep) | server only |

**What the page does and doesn't do:**
- The page never talks to Google or Microsoft. It reads the days and asks the server to
  sync.
- Event text comes from outside Ledger, so it's written as text, never markup.
- A link is used only when it's `https`.
- A partner (or anyone else at Home) reads none of it (`firestore.rules`).

**Nothing is written twice, and nothing echoes:**
- Each event remembers what was last written. The same again writes nothing.
- A change seen in a calendar is compared with what Ledger last wrote there, not with
  Ledger, so Ledger's own changes never look like his.
- Two triggers at once can't make two events, because each claims its event in a
  transaction first.

## 3. Sign-in

**Google:**
- OAuth 2.0 for a web server, offline access, with the `calendar` scope.
- The client ID is the `GOOGLE_CLIENT_ID` param (the deploy workflow's variable). The
  client secret is the `GOOGLE_CLIENT_SECRET` secret, in Secret Manager only.
- Only the owner can connect. The one-time state lasts ten minutes.
- A sign-in Google has revoked disconnects cleanly and says so in Settings.

**Microsoft:**
- New sign-ins also ask for `Calendars.ReadWrite` (`functions/connect.js`).
- A connection made before 2026-12-11 keeps working for the Comms sweep with the scopes it
  was granted. Settings → Calendars offers **Allow calendar**, which signs in once more.

## 4. Setting it up (Shaun, once)

**1. Before the next Deploy Firebase,** create the secret, or the deploy stops:
- Google Cloud console → project `ledger-6aec3` → Security → **Secret Manager** → Create
  secret.
- Name: `GOOGLE_CLIENT_SECRET`.
- Value: the client secret from step 3. If Google isn't ready yet, put `not-set` and replace
  it later.

**1b. Let the functions read it.** The deploy account deliberately can't grant this, so do it
once, or the deploy stops with "`secretmanager.secrets.setIamPolicy` denied". In Cloud Shell:
`gcloud secrets add-iam-policy-binding GOOGLE_CLIENT_SECRET --project ledger-6aec3 --member="serviceAccount:607695857530-compute@developer.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"`.
Or: Secret Manager → the secret → Permissions → Grant access, with the role Secret Manager
Secret Accessor.

**2. Turn on the API:** APIs & Services → Library → **Google Calendar API** → Enable.

**3. The sign-in client:**
- **OAuth consent screen** (Google Auth Platform):
  - External, app name "Ledger", your email;
  - add the scope `.../auth/calendar`;
  - set **Publishing status: In production**.

  In "Testing", Google ends the sign-in every 7 days. In production but unverified, Google
  shows you a warning when you sign in: choose Advanced → Go to Ledger. That's fine for
  one person.
- **Credentials** → Create credentials → **OAuth client ID** → Web application:
  - Authorized redirect URI: the Microsoft one with its last word changed,
    `https://<region>-ledger-6aec3.cloudfunctions.net/googleCallback`. `<region>` is the
    `FUNCTIONS_REGION` variable;
  - copy the **client ID** to GitHub → Settings → Environments → firebase → Variables, as
    `GOOGLE_CLIENT_ID`;
  - put the **client secret** in the Secret Manager secret from step 1 (a new version).

**4. Deploy:** Actions → Deploy Firebase → Everything.

**5. Connect:** Ledger → Settings → Calendars:
- **Connect Google Calendar**;
- **Allow calendar** for Outlook.

  The first sync runs as you come back. Switch off any calendar you don't want in Ledger.

## 5. Tests

- `tests/functions/calendar.test.js` (39): a stand-in Google and Microsoft that keep
  calendars in memory. It covers:
  - sign-in;
  - events by day in London time, all-day and over midnight, declined ones left out;
  - hidden calendars;
  - out, updated, removed;
  - focus block and training;
  - back (moved, renamed, deleted);
  - no echo, reconcile, a revoked token.
- `tests/e2e/calendar.test.js` (19):
  - the Flow and Plan;
  - the event sheet, which never shows markup and links only to https;
  - Settings → Calendars and Sync now;
  - live updates;
  - a partner refused.
- `tests/firestore-rules/rules.test.js`: the days, the settings, the bookkeeping.

## Shared with Home (Shaun, 2026-12-28)

Home's dashboard has a week calendar that everyone at Home sees. Shaun chooses which of his
calendars go on it (Settings → Calendars → **Shared with Home**, off for every calendar until
he turns it on); the rest stay private.

- **What's copied:** each event's title, day, time and its calendar's name. No place, no
  link, no attendees, no description. All-day events keep their last day; timed ones their
  start and end, in Shaun's time zone.
- **Which Home:** that of whoever connected the calendar account (the connection keeps their uid), if they are the owner.
- **Where:** `ledger_home_events`, ids starting `c`, `source: 'calendar'`. Firestore rules let
  everyone at Home read them and no client write or delete them (`homeEventShape` admits only
  `source: 'home'`, the events people add at Home).
- **When:** with every sync (every five minutes, Sync now, and whenever the setting changes,
  through `onCalendarPrefsWritten`). Only what changed is written.
- **Taken out:** a calendar switched off, an event deleted at the source, or an account
  disconnected (or revoked). An account that's connected but couldn't be reached this time
  keeps Home's copies as they were, so a bad sync never empties the kitchen screen.
- **Hidden but shared:** a calendar hidden from Shaun's own Ledger can still be shared with
  Home.
- Tests: `tests/functions/calendar.test.js` ("Home: …").

