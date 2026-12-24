# AOZ Begleitung

created_date: 2025-06-01
last_modified_date: 2026-12-24
last_modified_summary: The redesign: back office, presentations by link, a presenter switch in the demo, renaming for another organisation. Before that: Team access by claim links only, /demo behind an access code with a flagged simulated world, the board/career/housing/community features of 2026-12-08, and their env vars.

A platform for **accompanying people** in refugee accommodation and
integration work. It is organised around the two questions staff arrive with —
*who is waiting for me?* and *how is this person doing?* — and the things staff
maintain for people: places to go (work, internships, volunteering,
activities), a roof (housing and placement), and living together (conflicts,
rules, chores, events).

It is meant to sit **beside** an organisation's case-management system
(Tutoris, KLIBnet/KiSS, Citysoftnet), not replace it: the accommodation and
integration layer those systems do not cover, plus a portal residents use in
their own language.

**Team access:** nobody signs in with a code any more (codes are internal
record numbers). Each colleague claims their own account through a personal,
single-use link (valid 14 days) that an administrator issues under
Verwaltung → Team → «Übernahme-Link»; a client claims their profile the same
way, with a link staff issue from the client's page (needs `residents:write`).
After that: Google (shared sign-in), email + password, a sign-in link or a
passkey. There is no public one-click login. **Demo:** `/demo`, opened
by «Demo öffnen» in the Verwaltung or by one access code (`DEMO_ACCESS_CODE` on
the box), signs you in as a simulated person
in each role — Admin, Betreuung, Jobcoach, Freiwilligenarbeit, Liegenschaften,
Sozialarbeit, Inspektion, Tandem, Klient\*in — to see exactly what that role
sees. A strip at the top switches between team and client in one tap and lands
on the matching page. Everything there is invented (`isSimulated`), kept out of every KPI and
never shown to real staff.
**Where AI is used and what it sends:** <https://aoz.orangecat.ch/ki-datenschutz>.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## What it does

**For staff**
- **Eingang** — one inbox of people waiting for an answer: Einsatzplatz
  requests, Freigaben, messages, transfer requests. The nav badge counts the
  same set.
- **Klient\*innen** — the person as the hub: dossier, care team, learning and
  work record, self-entered facts to review.
- **Einsatzplätze & Angebote** — one catalogue of jobs, internships,
  volunteering and activities. An AI assistant fills a listing from a pasted
  advert; the permit route and publishing stay human decisions.
- **Wohnen** — units, explainable compatibility matching, placements,
  transfers, maintenance.
- **Zusammenleben** — incidents on a conflict ladder with concrete agreements,
  house rules with versions and acknowledgement, chores with a fairness
  balance, events, a no-money marketplace.
- **Wohnungsbetrieb** — transfers carried out to the end, inspections with
  external inspectors (who see only their own visits), automatic move-out
  inspections, a move-in checklist.
- **Netzwerk** — a shared address directory and tandems with vetted volunteers.
- **Weekly digest** to each person's own address: counts and links, never a
  name.

**For whoever runs it** — `/manage`, the back office: what is waiting, questions
that came in, the team and its rights, usage, the pilot's effect against the
values before the start, four presentations (for management, for the team, for
privacy and IT, for other organisations) sent as a personal link that says when
it was opened and can be closed, the audit log with export, and the state of the
technology.

**For residents** — a portal in seven languages (German, English and French
reviewed by speakers; Ukrainian, Russian, Arabic and Turkish complete and marked
as machine-assisted; more in progress): search places and see what the work
actually involves, ask about one in one tap,
report a problem and see the answer, read the house rules, keep one's own
insurance and permit dates, report a place they found, choose how much help
they want with applying, keep a career profile and CV, find addresses and free
things to do, and ask for a tandem.

## Principles, enforced in code

- **Minimum data.** No diagnoses, no asylum-procedure details, no religion,
  politics or origin. Food is a kitchen note, never a match factor;
  `no-religion-or-origin-in-matching.test.ts` holds that.
- **No verdicts about people.** Fit notes describe a household and its
  patterns, never rank a person; `no-verdicts-about-people.test.ts`.
- **Explainable, human decisions.** Every compatibility score decomposes into
  named factors; the matcher recommends, staff decide. Every placement is
  audited with the score at decision time.
- **Client facts are never an input to a decision.** Insurance, health
  contacts and permit dates are unreadable from `lib/compatibility`,
  `lib/analytics` and `lib/export` — a test fails if that changes.
- **AI is disclosed where it is used** and listed on `/ki-datenschutz`;
  `ai-disclosure.test.ts` fails if a new AI call site is not.

## Compatibility matching

The factor set, weights and rules live in `src/lib/config/resident-factors.ts`
— the SSOT the algorithm runs on and every public number is derived from
(`SCORED_FACTOR_COUNT`). Four dimensions: **Lebensstil 35 %, Soziales 25 %,
Praktisches 20 %, Anforderungen 20 %** (hard requirements block rather than
average). Cleanliness is directional (whose expectation goes unmet), and a
household scores by its worst pairing, never the average. Details and sources:
`/algorithm` in the product.

## Running it for another organisation

One file and one variable; nothing else is edited.

1. Copy `src/lib/config/operators/muster.ts` (an invented foundation that runs
   student houses) and fill it in: name, tagline, what clients and the team are
   called, code prefixes, contact, colours, which modules and features are on.
2. Add it to `BRANDS` in `src/lib/config/brand.ts` and its colours to the
   *Operators* block in `src/app/globals.css`, light and dark.
3. Build with `NEXT_PUBLIC_BRAND=<id>`, a database and secrets of its own.

`operator-preset.test.ts` fails if any text in `src` names an organisation or
its words outside those files. Two things stay with a person: the legal pages
(`src/lib/config/legal.ts` states facts about one deployment) and the house
rules, which are the organisation's own. See it: `NEXT_PUBLIC_BRAND=muster pnpm dev`.

## Where it runs

One app: **aoz.orangecat.ch** (`aoz-wohnen`, database `aoz_wohnen`). It holds
real data. The **simulated world** behind `/demo` lives in the same database,
flagged `isSimulated` on every invented flat, person, staff persona and
volunteer: real staff never see it in a list, a number or a mail, and a demo
persona sees only it (`src/lib/simulation/world.ts`, enforced for every staff
page and API route by `world-guard.test.ts`). It is created on purpose with
`pnpm db:seed:simulation --yes` (idempotent; `--reset --yes` removes only
flagged rows) — never by a deploy. The old unflagged demo world and its nightly
reset were removed on 2026-10-01.

Self-hosted on Hetzner (box `bitbaum`). Deploy is push to `master` → CI →
`.github/workflows/deploy.yml`. Env SSOT is `/opt/<app>/shared/.env` on the
box. Details: [docs/INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md).

## Development

```bash
pnpm install
cp .env.example .env    # local Postgres; never point it at production
pnpm db:migrate
pnpm dev                # http://localhost:3000
pnpm run verify         # format, lint, typecheck, tests — what CI runs
```

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Postgres connection |
| `SESSION_SECRET` | Session signing key (a production build refuses to start without it) |
| `NEXT_PUBLIC_APP_URL` | Absolute links in emails |
| `NEXT_PUBLIC_BRAND` | Brand preset, inlined at build time (`src/lib/config/brand.ts`) |
| `GROQ_API_KEY`, `OPENROUTER_API_KEY` | AI features (test access; see `/ki-datenschutz`) |
| `DEMO_ACCESS_CODE` | Opens `/demo`; unset = the demo does not exist (404). Never written into the repo |
| `NOTIFICATIONS_UNSUBSCRIBE_SECRET` | Signs the unsubscribe links in personal mails (falls back to `BETTER_AUTH_SECRET`) |

The full list with comments is `.env.example`. Test counts are what CI
reports — they are not typed into this file, because typed numbers drift.

## License

MIT — see [LICENSE](LICENSE).
