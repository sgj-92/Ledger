# aCcountable sync (Ledger's side)

*2026-11-23.* Ledger and aCcountable, Shaun's calorie and training app, keep these in step:

- planned training and its times;
- weight;
- the day's nutrition;
- meal times.

aCcountable's `docs/ledger-sync.md` is the contract. This page covers Ledger's half:
`functions/accountable.js`, wired in `functions/index.js`.

## Who owns what

| Data | Direction | In Ledger |
| --- | --- | --- |
| Planned training (type, start, length) | both ways; the last change wins | `ledger_plans/<date>`: `trainingTypes`, `trainingDetails[type]` (`activityTime`, `durationMin`, `syncSessions`) |
| Meals (name, time, foods, kcal, done) | aCcountable → Ledger | `ledger_plans/<date>.meals`, each with `ref`, `source: 'accountable'`, `time`, `tag`, `kcal`, `foods` |
| A meal ticked in Ledger | Ledger → aCcountable | sent as `mealsDone`; aCcountable logs its foods |
| The day's food (eaten, macros, targets, diary, day type) | aCcountable → Ledger | the day's `ledger_sessions` nutrition record: `accountable`, `foodDiary`, `foodDiarySource: 'accountable'` |
| The day's Nutrition Plan (carbs) | aCcountable → Ledger, on days marked "TBD by aCcountable" or left unset | `ledger_plans/<date>`: `carbLevel` / `fasting`, with `carbSource: 'accountable'` |
| Weight | both ways; the last change wins | a `ledger_sessions` weight record (`acc-weight-<date>` when aCcountable made it) |
| Steps (2026-12-28) | aCcountable → Ledger (from Apple Health) | the day's latest `ledger_sessions` Steps record takes aCcountable's count, or `acc-steps-<date>` is made; challenges' Steps tasks and weekly targets read it. Never sent back; a day without steps never deletes Ledger's |

### Shaun's choices (2026-11-23)

- **Two sessions of one type** (a run and a walk are both cardio) are each kept.
  - Ledger stores them in `trainingDetails[type].syncSessions`.
  - Today shows "Cardio · Run 07:00, Walk 18:00".
  - Each goes back to aCcountable with its own ref.
  - The first session is the one Ledger edits (its time and length).
- **aCcountable fills the food.** In the Nutrition sheet, its numbers and diary show
  read-only. The day rating and daily checks stay Ledger's and are never overwritten.
  - A diary typed in Ledger before the first sync is kept in `foodDiaryLedger`.
- **aCcountable's meals lead.** On a day aCcountable plans, its meals are the day's
  meals, in time order.
  - Ledger's own meals that were already ticked stay; the rest give way. *(Superseded
    2026-12-21: Ledger's own Food Plan lines are always kept. See "The Food Plan" below.)*
  - Ticking an aCcountable meal sends it to aCcountable. Ledger doesn't also write it
    into its own diary, so nothing is counted twice.
  - The meal opens read-only, with its foods.

### The day's carbs (Shaun, 2026-11-23)

aCcountable decides the day's Nutrition Plan. It sends it as a top-level field in its day,
`"carbLevel"`, set to one of `"fasting"`, `"low"`, `"normal"` or `"high"`; `null` means no
opinion. Ledger also accepts it as `nutrition.carbLevel`.

- Ledger sets the day's plan from it (Fasting, No / Low Carb, Normal or High Carb), but
  only on a day Shaun marked **"TBD by aCcountable"** in the Plan sheet's Nutrition
  Plan, or left Not set. A level he chose himself stands (Shaun, 2026-11-23).
- Once aCcountable has answered, the option reads "aCcountable: High Carb".
- Picking a level himself takes the day back; picking TBD again gives it to aCcountable.
- On the plan, this is `carbByAccountable`, and `carbSource: 'accountable'` once the answer
  has come.
- When aCcountable sends nothing, or `null`, the day stays as it is.
- This is an addition to aCcountable's contract (still `v: 1`). Ledger ignores an unknown
  value.

### Food added in Ledger (Shaun, 2026-11-25)

Food Shaun adds in Ledger goes to aCcountable as an entry.

- **On a day aCcountable fills,** the Nutrition sheet has an **Add food** line under its
  diary. Each entry is saved on the day's record (`accAdd`) and shows as "sending to
  aCcountable" until aCcountable's next day for that date arrives.
- **On a day Ledger keeps its own diary,** each new line is sent. Once the sync has run,
  the diary's label says "new lines go to aCcountable".
- **Only additions are sent.** A line changed or deleted in Ledger isn't. Fixing or
  removing an entry is done in aCcountable.
- **In the outbound day** this is `"diaryAdded": [{ "ref": "ledger:diary:<date>:<id>", "text": "2 eggs and toast" }]`.
  - It goes even when nothing else on the day changed.
  - aCcountable logs each ref once; working out the calories from the words is its job.
  - If aCcountable can't take them (unreachable, or out of AI calls: a 502, 429 or 500),
    they wait in `ledger_sync`. They go with the next send, or within half an hour
    (`onAccountableRetryTick`).
  - aCcountable's side went live on 2026-11-25: each ref is logged once, and the day comes
    straight back with the food in its diary, which clears "sending".
  - This is an addition to the contract, still `v: 1`.

### The Food Plan (Shaun, 2026-12-21)

Shaun: "so its easy to go from Plan to logging." He plans meals in Ledger's Food Plan, one line
per meal as before ("08:00 Breakfast: 3 eggs, 2 slices sourdough, coffee"). aCcountable turns
each line into a meal with its foods. **Ledger's plan wins** over aCcountable's day-type meals;
the day type still sets the calorie target. aCcountable sets the day type from the training
Ledger already sends, unless he picked one himself that day.

- **Out: `foodPlan`**, always sent, `[]` included (`[]` means no Ledger food plan that day; a
  missing field means an older Ledger):
  `"foodPlan": [{ "id": "l1", "text": "08:00 Breakfast: 3 eggs, …", "time": "08:00", "done": false }]`
  - Ledger's own lines only: not `source: 'accountable'`, with text. Lines already merged (below)
    are included, so a merge never reads as a deletion.
  - In plan order, at most 20. Text is at most 300 characters.
  - A plain string line has the apps' id, `<date>_m<index>`.
  - `time` is a leading `HH:MM` in the text, else the line's own `time`.
  - Editing, adding or removing a line changes the trigger's view, so the day goes.
  - A day with only a Food Plan is sent. An empty day Ledger never spoke about still isn't.
- **In: `planLineId`.** A meal aCcountable made from a line carries the line's id. Ledger merges it
  **onto that line**:
  - the line's id, its words and its tick stay;
  - `ref`, `kcal`, `foods`, `name`, `time` and `tag` are added, with `accLinked: true`;
  - a later meal with the same ref finds the line by its ref too.
  - A meal whose `planLineId` matches no line (the line was deleted) is dropped, unless food
    was logged from it.
  - Meals without `planLineId` come in as aCcountable's meals, as before.
  - Order: his lines in their order, then aCcountable's meals by time.
- **Ticking a merged line** (it has a `ref`, and isn't `source: 'accountable'`) only sets
  `completed`. Its ref goes in `mealsDone`, and aCcountable logs exactly those planned foods.
  Ledger writes nothing into its own diary for it (`isLinkedMeal` on web, `core/meals.ts` in
  Ledger Native).
- **Already logged:** a line ticked in Ledger before it was merged is in Ledger's diary already
  (through `planMealLines`). The merge marks it `loggedInLedger: true`, and it stays out of
  `mealsDone`, so it isn't logged twice. Unticking it takes it out of the diary and clears the mark.
- Merged lines show his words with "· 520 kcal", and the foods as a quiet line (Ledger Native) or
  in the meal's sheet (web), where his words stay editable. Editing keeps the id and ref, so
  aCcountable reads the line again.
- An addition to the contract, still `v: 1`; aCcountable's side is in its `docs/ledger-sync.md`.

## How it works

- **In:** `accountableSync` (HTTPS POST) checks the signature (below) over the raw body.
  - It cleans the day: only known types, `HH:MM` times, bounded sizes, a sane weight,
    and no `<` or `>` anywhere.
  - It writes only what differs, marked as from aCcountable (`syncedFromAccountableAt`,
    `syncSource`).
  - It never touches the rest of the day: Morning Prime, notes, exercises and so on.
- **Out:** `onPlanForAccountable` (on `ledger_plans/<date>`) and `onWeightForAccountable`
  (on weight sessions) send Ledger's day.
  - The day contains every planned session with its ref (`acc:session:…`, or
    `ledger:<date>:<type>` for Ledger's own), `mealsDone`, `foodPlan` and the day's latest
    weigh-in.
  - A plan write that changes none of that sends nothing.
- **No echo:** `ledger_sync/accountable-<date>` holds a hash of the last day said.
  - After an inbound day, the day it implies is hashed in the same batch, so the triggers
    its own writes fire send nothing.
  - A day Ledger never spoke about, with nothing on it, isn't sent.
- **Removals:** a training type aCcountable stops listing is removed from Ledger, with
  three exceptions:
  - aCcountable never had it (planned in Ledger, not yet sent);
  - Ledger has logged it;
  - it's under way.
- **Status:** `ledger_meta/accountable` holds `lastInAt`, `lastOutAt` and `lastError`.
  Settings → Account → aCcountable shows it.

## Signing

Both directions use the same headers:

- `x-sync-timestamp`: milliseconds, as a string.
- `x-sync-signature`: `sha256=<hex>`, the HMAC-SHA256 of `<timestamp>.<raw body>` with
  the shared secret.

The receiver refuses a request with 401 when the signature doesn't match or the timestamp
is more than five minutes off.

## Setting it up (Shaun, once)

1. **Make one long random secret**, 32 characters or more. Never paste it into a chat.
2. **Save it in Firebase.** This has to be done before the next deploy: a deploy stops if
   a function's secret doesn't exist.
   - On the Mac:
     `npx firebase-tools functions:secrets:set ACCOUNTABLE_SYNC_SECRET --project ledger-6aec3`
   - Then let the functions read it. The GitHub deploy account deliberately can't
     grant this, so without it the deploy fails with "`secretmanager.secrets.setIamPolicy`
     denied". In Cloud Shell, once:
     `gcloud secrets add-iam-policy-binding ACCOUNTABLE_SYNC_SECRET --project ledger-6aec3 --member="serviceAccount:607695857530-compute@developer.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"`
3. **Save the same string in Supabase** as `LEDGER_SYNC_SECRET`, on aCcountable's project.
4. **Deploy:** GitHub → Actions → Deploy Firebase → Everything.
5. **Point aCcountable at Ledger:** in Supabase's Edge Function secrets (where its
   functions read every setting from, even ones that aren't secret), set `LEDGER_SYNC_URL` to
   `https://us-central1-ledger-6aec3.cloudfunctions.net/accountableSync`. Use another
   region in place of `us-central1` if `FUNCTIONS_REGION` is different.

Where Ledger sends its days is the `ACCOUNTABLE_SYNC_URL` param. It defaults to
aCcountable's `ledger-sync` function. To change it, set the `ACCOUNTABLE_SYNC_URL`
variable in the `firebase` GitHub environment.

Deploying from the Mac instead: `functions/.env` needs a line
`ACCOUNTABLE_SYNC_URL=https://lubouzocrluaojfjaqjy.supabase.co/functions/v1/ledger-sync`.
Without it, the deploy stops to ask for the value; pressing Enter takes the default. The
GitHub workflow always writes the line.

Until the secret exists and is 32 characters or more:

- the endpoint answers 503 "not set up";
- the triggers send nothing.

## Tests

- `tests/functions/accountable.test.js` runs on the Firestore emulator, with a stand-in
  aCcountable. It checks:
  - the signature;
  - writing only what differs;
  - two sessions kept;
  - the meals and food rules;
  - the shape of an outbound day;
  - that nothing echoes;
  - removals;
  - bounds;
  - that nothing aCcountable sends is stored as markup.
- `tests/firestore-rules/rules.test.js` checks that no client can reach `ledger_sync`.

### Steps (Shaun, 2026-12-28)

Shaun: challenges' Steps (The Belly Must Go) "should auto-sync from aCcountable so I don't need to
manually update it". aCcountable already reads the last week's steps from Apple Health into its
`daily_steps` table.

- **In aCcountable's day** this is a top-level `"steps": 9412`: a whole number, or `null` / left
  out when Health has none for the day. Ledger takes 0 to 200,000 and ignores anything else.
- **Ledger keeps one Steps record a day.** aCcountable's count replaces the day's latest record
  (a count typed in Ledger included), so the day never has two. A day sent without steps leaves
  Ledger's as it is.
- **One way.** Ledger doesn't send steps back, so a steps change never echoes.
- **aCcountable's half** (live 2026-12-28): `steps` is on every day it sends, and after each
  Health sync it re-sends the days whose steps changed (the full day last sent, with the new
  count). This is an addition to the contract, still `v: 1`.
- **A day sent only for its steps** carries `"stepsOnly": true`. Ledger then reads nothing but
  `steps` from it. Without the flag, empty `training` would mean aCcountable has no training
  that day, and training it had sent before would go.

