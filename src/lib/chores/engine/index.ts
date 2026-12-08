/**
 * Standing tasks with fair automatic turns — the engine.
 *
 * PURE AND PORTABLE ON PURPOSE. Nothing in this folder imports the database,
 * Next.js, AOZ config, i18n or the clock: every function takes plain data and
 * "today" as a `YYYY-MM-DD` string and returns plain data. Its one dependency
 * is `@bitbaum/whenkit`'s framework-free calendar core (string day arithmetic),
 * so a DST change or a server in another zone can never move a due date.
 *
 * HOW THIS BECOMES A SHARED PACKAGE (`@bitbaum/taskkit`, say) when a second
 * product needs it — OrangeCat or the Evig admin panels both have "a group
 * shares recurring work":
 *
 *   1. Move this folder as is; `@bitbaum/whenkit` becomes its only dependency.
 *      The tests in `__tests__/` move with it unchanged.
 *   2. The API is five things:
 *        Frequency + parseFrequency      what an app stores (JSON) per task
 *        windowContaining / nextWindow   which days a round covers
 *        proratedBalances                minutes done vs. share, by presence
 *        pickNext                        the fair next person, with a reason
 *        planFlat                        one idempotent pass: cancel, miss,
 *                                        reassign, create — as actions
 *   3. What an app ADAPTS (and AOZ does in `lib/chores/standing.ts`):
 *        - its group → `Stay[]` (AOZ: active placements in a HousingUnit);
 *        - its absences → `Pause[]` (AOZ: ChorePause rows);
 *        - its done work → `Contribution[]` (AOZ: TaskCompletion minutes);
 *        - its rounds → `OpenRound` / `lastDue` (AOZ: ChoreOccurrence);
 *        - "today" in the group's zone (AOZ: Europe/Zurich via whenkit);
 *        - applying the returned actions in one transaction;
 *        - words: a `TurnReason` is data; each app renders it in its own
 *          language and tone (AOZ: `lib/i18n/chore-labels.ts`).
 *   4. Nothing here knows about people's names, roles, mail or worlds; those
 *      stay in the app, so the package cannot leak one product's rules into
 *      another.
 */
export * from './schedule'
export * from './fairness'
export * from './plan'
