# The week's meals (Home)

*2026-12-01, Abi (through Shaun).* A planner pinned at the top of Home, where Abi plans the
week's food for herself and the two boys. The youngest eats his own meals.

## What it is

- **A pin at the top of Home: "Meals this week".**
  - It shows the next meal today, for example "Dinner today · Abi: Salmon · Sam: Fish
    fingers", or "Plan the week" when nothing is planned yet.
  - Shaun and Abi always see it.
  - Anyone else at Home sees it once something is planned.
- **This week and next, side by side.** Next week can be planned while this one is still
  going. A week that has ended drops off by itself, so nothing needs clearing.
- **Breakfast, lunch and dinner** for each person, each day, plus a note a day ("Swimming
  after school", "eating out").
- **Who the meals are for** are names, not accounts.
  - It starts as Abi, "Older son" and "Younger son".
  - Change renames them, adds someone (up to 8) or removes someone.
  - Next week starts with the same people.
- **Same for…:** when Abi writes a meal, she can tick the others it's also for. One tap
  writes it for them too, so a shared dinner isn't typed twice. The youngest's stays his
  own.
- **Clear** empties one meal.

## Who's cooking (2026-12-01, Shaun)

Each meal of the day has a cook. The cook is someone at Home (Shaun, Abi, Magda), or
**Eating out**, or **Takeaway**. It's one cook per meal, whoever the meal is for: the youngest's
separate dinner is made by that day's dinner cook.

- **In the planner,** the cook shows under the meal's name (Breakfast, Lunch, Dinner), for
  example "Dinner · Magda". Shaun and Abi tap it to choose, from everyone at Home (themselves
  first, as "Me"), Eating out and Takeaway; "Nobody" clears it. On wider screens, a
  **Cooking** band sits above the people.
- **The cook sees it:**
  - Their Home pin reads "You're cooking dinner today".
  - In the planner, the cook is shown as "You".
  - At **8 in the morning**, in their own timezone, a notification: "You're cooking dinner
    today", with what it is and who it's for ("Dinner: Salmon (Abi, Leo) · Fish fingers
    (Sam)"). It opens the planner.
  - The notification comes from `onMealsCookTick` (`functions/meals.js`), every 15 minutes,
    once a day per person. The timezone is the one set on their daily tasks, else Shaun's
    reminders', else London.
  - Eating out and a takeaway notify nobody.
- **Data:** `days.<day>.cooks.<b|l|d>`, set to a Home member's id, `out`, `takeaway` or `''`.
- **Ask Claude** (Shaun's and Abi's) reads it with `get_meals` and sets it with
  `propose_meal_cooks`. Making someone else the cook tells them, so it waits for an OK.

## Who can change it

**Shaun and Abi plan** (Home admins). **Everyone else at Home sees it** (the nanny, so she
knows what to make) but can't change it. The rules hold this, not just the screen.

## How it looks

**On a phone:** the days run down the page, with the people across each day (breakfast,
lunch and dinner as rows). In this week, the days already gone fold away under "Show
earlier this week". Tapping a meal opens a small editor under its day.

**On wider screens** (iPad, Mac): the week as Monday–Sunday columns, with a band per person
(breakfast, lunch and dinner) and the notes along the bottom. The panel widens for it.

## Data

- **One record a week:** `ledger_home_meals/<homeId>_<Monday>`, with these fields:
  - `homeId`, `weekStart`;
  - `people: [{ id, name }]`;
  - `days.<mon…sun>.meals.<personId>.<b|l|d>`;
  - `days.<day>.note`;
  - `createdAt`, `updatedAt`, `updatedByUid`.
- **Every change is a merge of just that meal or note.** Shaun and Abi editing different
  meals at the same moment never undo each other.
- **The week is always Monday to Sunday,** whatever Shaun's own week-start setting.
- **A week that's over isn't deleted,** just no longer shown.
- **Rules** (`firestore.rules`):
  - Anyone active at Home reads a week by its id. A week not yet planned reads as missing.
  - Only an admin creates, changes or deletes one, always as themselves, never moving it
    to another week or Home.
  - Only the seven days are allowed, with at most 8 people and nothing else on the record.

## Not in it (yet)

(Ask Claude, Shaun's and Abi's, reads and plans the meals and the cooks since 2026-12-01.)


- No link to the Food shopping list.
- No "copy last week".

## Tests

- `tests/firestore-rules/rules.test.js`: 20 checks for "meals: …".
- `tests/functions/meals.test.js`: 10 checks (the cook's morning notification).
- `tests/e2e/meals.test.js`: 43 checks, covering Shaun, Abi and the nanny in three browsers,
  and a Mac.
