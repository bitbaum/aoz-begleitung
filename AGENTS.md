# AOZ Begleitung

<!-- fleet:rules:begin — generated from bitbaum/fleet templates/agent-rules.md; edit it there, not here -->

## Org rules

Read `bitbaum/fleet` `AGENTS.md`, `SHARED.md` and the registers it names before
inventing a host, a name, a page or a shared behaviour. Do not copy their facts
into this file.

- **Packages first.** If a `@bitbaum/*` package (or `bip-kit`, `limitkit`,
  `threadkit`, `ai-forms`) already does it, use it and fix a defect in the
  package, not in this app. Every chat is `@bitbaum/chatkit`, every search box
  `@bitbaum/searchkit`, every chart `@bitbaum/chartkit`, accounts
  `@bitbaum/accountkit`, model calls `@bitbaum/ai-kit`. Review this product's
  `package-plan.json` before building anything. When a second product needs
  what one product built (a map, a globe, a calculator), extract it into a
  package before writing the second copy.
- **The experience belongs to the package.** Anywhere a person types words
  there is a microphone (`@bitbaum/chatkit`: `Composer`, `DictationField`);
  articles are `@bitbaum/writingkit/react`, comments are chatkit's
  `CommentThread`, header, menu, tab bar and footer are `@bitbaum/sitekit`,
  every walkthrough or tour is `@bitbaum/sitekit/guide`.
  Apps own brand, words and backend, not the behaviour or the layout. If a
  component cannot do what the product needs, extend the package in the same
  session (fleet `AGENTS.md`, "The experience belongs to the package").
- **A gap is a task, not an answer.** Never end the work, or a reply, at "not
  supported" or "not available". When a source cannot be read or a case does
  not fit the model, find another way (another format or publisher, the
  official tool measured, the model extended) and do it. What truly cannot be
  done yet is tracked with its plan, never presented as a limit of the product.
- **Work from the plan, and keep it true** (the owner, 2026-12-26). The plan is
  `docs/prd/<name>/PRD.md` where there is one, else `ROADMAP.md`. Read it
  before you start; with Loki's tools connected, `loki_plan_read` shows it with
  the owner's newest changes. In the same pull request, tick what you finished
  and write in what was decided or added. End a commit message with
  `PRD: <item ID>` where the item has one, or `PRD: none, <why>`. Loki lists
  what was built and is in no plan.
- **We improve as we work.** Every session leaves the system better at the
  next one. When something fails, fix the cause where it lives (package,
  template, check, prompt, these rules) and add the check that would have
  caught it. Before building what a lab already ships (Claude, ChatGPT, Grok,
  Gemini, Cursor), study how theirs works and take the good parts. Write what
  the next agent needs where it will read it, dated (fleet `AGENTS.md`, "We
  improve as we work").
- **We only pay when somebody pays us** (the owner, 2026-12-23). A person's own
  AI key pays for itself: we are the plumbing. A subscriber's models are paid
  out of what they paid, never more. Everybody else gets free models and a
  clear offer to subscribe or bring a key. No spending on free users, tools or
  ads until the owner sets a loss budget in the back office
  (`@bitbaum/adminkit/spend`, `AiMoney`); do not propose any. Never write a
  second set of these limits in an app (fleet `AGENTS.md`, "Money").
- **Every page leads to an action.** What a reader learns, they can act on
  from the same screen: file, pay, apply, compare, ask, contact.
- **One shape per kind.** Things of the same kind look the same and sit in the
  same place (fleet `AGENTS.md`, "One shape per kind").
- **Designed, not generated.** Before building or restyling a screen, follow
  the `bitbaum-design` skill in `@bitbaum/design-tokens` (from 1.8.0:
  `.claude/skills/bitbaum-design` after `pnpm exec design-tokens-skill`, or
  `node_modules/@bitbaum/design-tokens/skills/bitbaum-design/SKILL.md`): one
  art direction, built on the tokens, then screenshotted with its `look.mjs`
  and fixed until it holds up. A visual pull request carries its screenshots.
- **GitHub Actions is CI and deploy** (decided 2026-12-23). Checks and deploys
  run on GitHub Actions. Gitea is an optional mirror.
- **One big PR per deployable unit.** Batch related work. Merge only when
  checks are green and the PR has no hold label. No duplicate CI runs. Open a
  non-draft pull request and leave it. Never merge by hand, through the merge
  API, with `--auto` or with an admin bypass. Never force-push a shared
  branch. Never use `--no-verify`.
- **Open source by default.** Existing public repos stay public. Private data
  (legal case, finances, other people's details, secrets) never goes in a repo.
- **Nothing made up.** A fact on a page or in a doc needs a source that was
  opened; where there is none, the line is removed or softened. A gap is
  filled with sourced data, never with a guess.
- **Bitcoin orange is for Bitcoin and top-of-funnel actions only.**
- **No model identifier** in anything pushed to a repository.
- Before you finish, run `node <fleet>/scripts/ci/docs-truth-audit.mjs --dir .`:
  the same check the sweep runs on every pull request.

<!-- fleet:rules:end -->

Written new on 2026-12-26: what is true now, not how it came to be. History is
in `CHANGELOG.md` and git. Keep it that way: correct a line, do not append a
"this used to say".

## Where this runs (read before touching the database)

The live product is **https://aoz.orangecat.ch** on the Hetzner box
**bitbaum**: app `/opt/aoz-wohnen/`, unit `aoz-wohnen-app.service`, PostgreSQL
on the same box, database **`aoz_wohnen`**. Credentials live only in
`/opt/aoz-wohnen/shared/.env` there. A laptop database is never `aoz_wohnen`,
and local work never points at production. Details: `docs/INFRASTRUCTURE.md`.

A push to `master` deploys (`.github/workflows/deploy.yml`): pending
`drizzle/*.sql` are applied, then build, swap, health check. Live means
`/.well-known/fleet-release.json` names your commit and `/api/health` is 200.

**The database holds real people beside an invented world.** Never print a
name, code, address or link from it; workflow logs are public, so scripts in
`scripts/ops/` print counts only. This repository is public too: no real
address, unit code, person or price in code, docs, tests or comments. Business
papers are in the owner's private repository.

## What it is for

It accompanies people: who is waiting for an answer, how each person is doing,
where they could go next (work, volunteering, learning), who lives with whom,
and how a house settles its conflicts. Not occupancy, cost or throughput.

1. **Dignity.** People are not data points. Track only what the work needs.
2. **Explainable.** No black boxes, no verdicts about a person. The product
   proposes and gives its reasons; a human decides.
3. **Least data.** Never diagnoses, religion, politics, or the asylum case
   (procedure, stage, decision, grounds).
4. **Nothing claimed that was not measured.** No savings, results or customers
   in copy, docs or a presentation. What a pilot would measure: `docs/ROADMAP.md`.

Every role should get its next step within seconds of opening the app: the
start page shows what waits on this person first, then the rest folded.

## The code

Next.js (App Router), TypeScript strict, Tailwind 4, Drizzle on PostgreSQL,
Zod, Vitest, Playwright. Read `node_modules/next/dist/docs/` before relying on
what you remember of Next.

| Where | What |
|---|---|
| `src/app/(admin)` | the team's side, one language per installation |
| `src/app/portal` | the clients' side, every offered language |
| `src/app/(volunteer)`, `(partner)` | tandem partners; organisations that offer places |
| `src/app/(auth)` | sign-in, registration, the demo door |
| `src/app/(public)`, `(mitmachen)`, `(presentation)` | what anybody may read; presentations opened by link |
| `src/components/office` | the back office at `/manage`, on `@bitbaum/adminkit` |
| `src/lib/config` | every decision that is configuration; start here |
| `src/lib/actions` | server actions, each behind a guard |
| `src/lib/db/schema*.ts` | the schema; ids are cuid2 |
| `scripts/db/simulation` | the demo's invented organisation |

```bash
pnpm dev                       # port 3000
pnpm db:generate               # a migration from a schema change
pnpm db:migrate                # apply migrations
pnpm db:seed:simulation --yes  # fill or refresh the invented world
pnpm db:seed:admin             # first administrator of a new installation
pnpm run verify                # format, lint, types, unit tests: what CI runs
pnpm run test:e2e              # browser tests
pnpm run test:launch           # a new installation from an empty database
```

`verify` does not build. A production build needs
`BETTER_AUTH_SECRET`; when it fails, read down to `[cause]`.

- **Migrations only add.** A `DROP` blocks every later deploy, an applied
  migration is never edited, and a new enum value is not used in the migration
  that adds it (all pending ones run in one transaction).
- **Ids: `idSchema`**, never a check on their shape.
- **A rule the user must act on is returned, not thrown.** A thrown message
  reaches the error page and the form is lost. Return `{ error, fieldErrors }`;
  keep `redirect()` out of the `try`, because it works by throwing.
- **An answer that is stored is shown** to the person who waits for it.
- **What a person may not see is not in the payload**, not merely hidden.
- Wording lives in `src/lib/constants/labels/`, client wording in
  `src/lib/i18n/dictionaries/`, never in a component.
- A new page has a title and a way back, and every component is reachable from
  a page. Tests in `src/lib/__tests__` hold these rules; read the failing one.

## Words

- The team's side is written in German, in place; code and docs are English. An
  organisation working in French or English sets `staffLanguage` in its preset and
  its build swaps the texts (`scripts/staff-language`). A new or changed staff text
  gets its entry in `src/lib/i18n/staff/fr.json` and `en.json` in the same change;
  `staff-language.test.ts` lists what is missing. Never match on a text's wording.
- Swiss spelling: real umlauts, `ss` instead of `ß`.
- Clients are addressed formally in every language (Sie, vous, Вы).
- A new client text goes into every offered language in the same change. Russian
  and Ukrainian contain no Latin letters; an unoffered language may lag.
- The permit sentence on a listing is translated by hand, never by a model.
- Few words. A page says what it is and what to do next.

## Another organisation, another name

The name, the words for client and team, the colours, the modules, who does
which work (`desks`) and the region are one
preset per organisation: `src/lib/config/operators/`, chosen by
`NEXT_PUBLIC_BRAND` at build time (steps in `README.md`). Outside that folder no
code names an organisation; it reads `BRAND`. A job is named with `titleOf`,
its work with `workOf`, and «does this role do that work?» is `worksAs`
(`src/lib/config/desks.ts`), never a role compared by name. What is true of a
place belongs to `src/lib/config/regions/` (police and ambulance too); who runs
the installation, to `src/lib/config/vendor.ts`. A staff API route starts with
`staffGate('<permission>')` (`src/lib/auth/api-gate.ts`), never with "is
somebody signed in". An action behind a form somebody typed into answers with
`readForm` and `refusal` (`src/lib/validation`) and is shown by `AnswerForm`:
a thrown error takes the text with it. `orgName` issues the house rules
and may differ from the product's name. `NEXT_PUBLIC_BRAND=muster` shows the
renaming. Record codes keep the prefix they were issued with
(`ALL_CODE_PREFIXES`, `ALL_RESIDENT_CODE_PREFIXES`), and addresses (domain,
database, unit, theme key) are not branding.

## Design

`src/app/globals.css` owns every colour, size, radius and shadow.
`tailwind.config.ts` only maps utilities onto those variables. Components use
semantic classes: no hex, no raw palette colour, no `dark:`. E-mail is the one
exception (`src/lib/email/tokens.ts`). `design-system.test.ts` enforces it.

- Paper and sheets, hairlines instead of shadows, one colour for the action
  that matters on a screen.
- The phone version is an app: one column, a tab bar, targets of 44px, no
  sideways scrolling at 390px.
- Use `Page.tsx` (`PageShell`, `PageHeader`, `SectionHeader`, `EmptyState`,
  `ListShell`) and the classes in `globals.css` before writing a new one.
- An empty page says what will be here and offers the step that fills it.
- Look at a change at 390px and 1440px, light and dark, before it ships.

## Accounts

One person, one account, on `@bitbaum/accountkit`. It may carry a place in the
team, a client file, or both; the menu switches between them.

- **Ways in:** Google, e-mail and password, a sign-in link, passkeys. Record
  codes (`KL-…`, `AOZ-…`) identify a file and never open anything.
- **Anybody registers at `/register`**; `/start` opens a NEW client file. An
  existing file or a team place is taken over only with a personal link: single
  use, 14 days, stored as a hash (`src/lib/auth/claim-invites.ts`).
- **A new installation:** migrate, then `db:seed:admin` with `ADMIN_NAME` and
  `ADMIN_EMAIL` prints the first administrator's link. Everybody else is invited
  in Verwaltung → Team, clients from their own page.
- Set `OWNER_EMAILS` before the organisation gets its first administrator: it
  keeps what concerns selling the product to the owner.

**A team member is three separate facts**, read from the row on every request:

| Field | Question |
|---|---|
| `role` | Which work am I here for? |
| `scope` | My own field, or everybody's files? |
| `isSystemAdmin` | May I do and configure everything? |

`ADMIN` as a role is retired and only read, never given. A team lead is a role
with `ALL_DOMAINS`, not a new role. `siteAccess` says which flats somebody
covers. Permissions: `src/lib/auth/role-policy.ts`, always asked with
`hasPermission(person, …)`. What a role's day looks like: its desk in
`src/lib/config/roles.ts`; nowhere else does code ask `role === '…'`. What
waits on whom: `src/lib/config/team-tasks.ts`; the start page and the badge read
the same list, so they cannot disagree.

**Looking through somebody's eyes.** An administrator may view the product as a
colleague or client, read-only. A view, like a demo role, always ends in the
person's own account (`src/lib/auth/shared/borrowed.ts`).

## The invented world

`isSimulated` on people, flats, team and offers marks an invented organisation
that shows the product. `/demo` opens it with one password
(`DEMO_ACCESS_CODE`, never written in this repository) and signs the visitor in
as one role.

- Real and invented never meet: every query goes through
  `src/lib/simulation/world.ts`, and no figure counts an invented person
  (`src/lib/analytics/real-data.ts`). `scripts/ops/world-check.ts` proves it on
  the live database.
- The workflow `demo-data.yml` refreshes it. Run it after changing
  `scripts/db/simulation`; ids there are stable, so rows are updated, not added.
- It should look like a well-run team on a normal day, not like a backlog.
- Invented people are never mailed. Directory entries and activities are real.

## Rules of the subject

**Living together** (`src/lib/compatibility`, `src/lib/config/resident-factors.ts`).
A match is a reasoned suggestion. Order and cleanliness have a direction: what
one expects against what the other does, never a difference; a household counts
by its hardest pair, not its average. A new factor is one entry in the config
and one column.

**House rules** (`src/lib/governance`). Every house rule hangs on a rule of the
organisation, which says whether a house may decide, may only be stricter, or
neither. Safety and non-discrimination are never voted on. A changed rule is
read again by everybody it binds.

**Conflicts** climb a ladder: reported, among themselves, with a mediator, with
the team, formal measure, closed. Safety starts with the team. Each step ends in
an agreement with a date to check whether it held. A broken tap is a repair, not
a conflict (`src/lib/reports/routing.ts`).

**Work and volunteering** (`src/lib/opportunities`). A job is not published
until its permit route is stated; the product never claims that somebody may
work. An employer's contact is shown once the person is accepted. A click on
«Ich habe Interesse» is a request that waits for an answer, not a contact.
Never enter an invented employer as a real offer.

**Marketplace** (`src/lib/config/marketplace.ts`). Things and help between
neighbours, without prices, ever: a paid favour could be work somebody's permit
does not allow.

**Shared expenses** (`src/lib/expenses`). Whole Rappen, never fractions; shares
add up to the total; balances read the whole history.

**What clients keep for themselves** (insurance, health contacts, permit type
and expiry) is read by a person looking at that one client and by nothing that
ranks, filters, counts or exports. `never-an-input-to-a-decision.test.ts` holds
it. «Geprüft» means seen, never correct.

**Surveys** are anonymous by construction: an answer points at nobody, and
results appear only after closing and from five answers up.

**Names.** Show people with `residentName()` and flats with `unitName()`; load
their columns with the matching `…_NAME_SELECT`. A code on screen is a mistake
unless it is the point.

**Figures** are shares of a caseload, not counts, and an empty caseload is
`null`, not `0`.

**Client lists** filter through `src/lib/config/client-filters.ts`; a saved
group is a filter, never a list of people.

**AI** runs only when a person clicks, says so, and is off where people write
about clients unless the operator switches it on. No microphone and no upload
where client data is typed.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
