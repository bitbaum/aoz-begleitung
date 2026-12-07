# Product strategy — people, journeys, value, and an architecture that travels

created_date: 2026-12-07
last_modified_date: 2026-12-07
last_modified_summary: First version. Measured state of production, user journeys for every person around a client, the value chain from client to taxpayer, a rebrand/repurpose audit with counts, the shared-package position, and a phased plan.

Related: [Roadmap](ROADMAP.md) · [Pitch](AOZ-PITCH.md) · [Offerte](AOZ-OFFERTE.md) · [Integration research framework](INTEGRATION-RESEARCH-FRAMEWORK.md) · [Workflow readiness matrix](WORKFLOW-READINESS-MATRIX.md)

## Why this document exists

Three kinds of reader need the same argument and must never get three different
versions of it:

1. **Us, building.** What to build next and why, so the train of thought survives
   between sessions.
2. **An operator deciding.** AOZ first; then other operators in the same market
   (in the Canton of Zurich: Caritas and ORS), then operators of other kinds of
   shared living.
3. **Someone funding it.** The same value chain, told from the payer's side.

This file is the source. A pitch, an offer or a deck is a *view* of it: it takes
sections from here and does not invent claims that are not here. Where this
document says "hypothesis", a slide must say it too.

Real people are not named in this file (the repository is public). Roles are.

---

## 1. Where we stand — measured, not remembered

Measured on the production database on 2026-12-07.

**What is built** is broad and deliberate: a person-centred staff side (Eingang,
Klient\*innen, Einsatzplätze & Angebote, Wohnen, Zusammenleben), a resident portal
in six languages, explainable compatibility matching, a conflict ladder,
versioned house rules, chores with a fairness balance, anonymous surveys,
client-kept facts (insurance, health contacts, permit dates) and disclosed AI.
It uses 14 of the fleet's 18 shared packages (section 7).

**What is used** is almost nothing:

| | Production |
|---|---|
| Listings (jobs, internships, volunteering, activities) | 3 — all jobs, 2 of them still drafts; **0 volunteering** |
| Applications / interest | 1 |
| Messages in the last 30 days | 0 |
| Audit-log entries since 2026-10-28 | 0 |
| Claimed accounts (new account system) | 1 |
| Client-kept facts (insurance / permit / health contact) | 0 / 0 / 0 |
| Staff last sign-in | between 2026-10-02 and 2026-10-28; nobody since |

**The reading.** A client opening "Angebote" today finds one job and no
volunteering. That is not a missing feature: one board for jobs and volunteering
already exists (`/portal/opportunities`, kinds as a filter), and the staff side
already splits it into the job coach's and the volunteering coordinator's queues.
The board is empty because **every listing has to be typed in by a staff member**,
and staff have not opened the tool since October.

Two facts make that structural rather than accidental:

- **Supply has one door, and it is the busiest people's.** Only staff can create
  a listing. Nobody else who knows about a job or a volunteering place — the
  client, the employer, the volunteering organisation — can put it in.
- **The product waits to be visited.** The only email it sends is for sign-in and
  invitations (`src/lib/email`). A client who taps "Ich habe Interesse" lands in
  the staff Eingang, and nobody is told. A tool that never reaches out is a tool
  that is forgotten, and that is what the sign-in dates show.

This is the third time the same shape has appeared (see the adoption note of
2026-08-27: 2 real expenses in 14 days, 0 activities). By our own Never-Twice
rule it is the class, not the instance: **the next work is pull, not
capability.** Every journey below is written to answer "why would this person
open it this week?"

---

## 2. The people

| Person | Who they are | What they come with |
|---|---|---|
| **Klient\*in** | Lives in the accommodation; wants work, a place to contribute, a stable room, and fewer letters to write | Time, motivation, a phone, often a language other than German |
| **Mitbewohner\*innen** | Share the flat or the house | Chores, shared costs (in a WG), friction, sometimes friendship |
| **Jobcoach** | Brings people into paid work and internships | A caseload, employer contacts, questions about work authorisation |
| **Freiwilligenkoordination** | Places people in volunteering and community service | Partner organisations, placements that are open to everyone |
| **Betreuung** (the reference person) | Accompanies the person's whole situation | The most requests: insurance renewals, appointments, letters, worries |
| **Liegenschaften** | Runs the buildings | Maintenance, rooms, moves, house rules on paper |
| **Sozialarbeit / Leitung** | Case decisions, the programme, reporting | Pilot numbers, the contract, the budget |
| **Einsatzorganisation / employer** | Has a place to fill | A role, a schedule, a contact person, no account in our product |
| **Auftraggeber** (city, canton, Confederation) | Pays for accommodation and integration | Targets (Integrationsagenda Schweiz), a tender, a budget |
| **Taxpayer** | Pays for all of it | An interest in people standing on their own feet |

---

## 3. User journeys

Each journey states what happens **today**, what **should** happen, and what is
**built / partial / missing**. Status is from the code as of this date.

### 3.1 Klient\*in — "I want to find a job"

*Today:* opens Angebote, sees one listing or none; searches Job-Room or jobs.ch
alone in a browser; sends the link to the job coach by message or in person;
waits.

*Should:*

1. Opens **one search** — jobs, internships, volunteering, activities together;
   the kind is a chip, not a different page. Types "Küche" and finds kitchen jobs
   even when the listing says "Gastronomie" (searchkit already does German
   spellings and typos).
2. Every listing says, in the person's language, **what it requires** and
   **whether work authorisation is a question** — the permit sentence the coach
   chose (built: `PERMIT_REQUIREMENT_LABELS`).
3. Finds nothing suitable → **"Ich habe etwas gefunden"**: pastes a link, a photo
   of a notice, or a few words. AI extracts title, organisation, place, hours
   (the same extraction staff already use for a pasted advert); it lands in the
   job coach's queue as *client-found*. The coach checks the authorisation route
   and either publishes it for everyone or answers only this person.
4. Taps **Interesse** → the coach gets an **email** that names the person and the
   listing, with one link to answer.
5. Sees what happens next in plain words (built: `residentNextStep`) and, once
   accepted, where and when to go (built).

| Step | Status |
|---|---|
| One board, kinds as filter | **Built** |
| Text search on the portal board | **Missing** (searchkit is installed, used on the staff side only) |
| Permit sentence on each listing | **Built** |
| Client brings a listing ("Ich habe etwas gefunden") | **Missing** |
| Coach is notified of interest | **Missing** (Eingang only, no email) |
| Next step and practical facts | **Built** |
| Distance / travel time from the person's unit | **Missing** (geo-kit, section 7) |

**Should jobs and volunteering share one search?** Yes, for the client: a person
looking for "something to do on Tuesdays" should not have to know in advance
which department owns the answer. No, for staff: the job coach and the
volunteering coordinator keep separate queues, because the line between them is
the authorisation question (`WORK_OPPORTUNITY_KINDS`), and that line is already
derived in one place (`boardOpportunityKinds`). One search for the person, two
desks behind it. That is the current architecture; it only lacks supply and
search.

### 3.2 Klient\*in — "I want to volunteer"

Same journey, with three differences: no authorisation question (volunteering is
open to everyone, which is why it is often the *first* step); the partner is an
organisation, not an employer; and volunteering is where the second supply door
matters most — see 3.8. A volunteering place found by one client and confirmed
by the coordinator becomes a place for the next client. **Today: 0 listings.**

### 3.3 Klient\*in — "I keep writing to my reference person for the same things"

Insurance renewed every six months, a dentist appointment, a permit date.
*Built:* clients can keep their own insurance, health contacts and permit dates,
and those facts can never reach matching, analytics or export (a test holds it).
*Missing:* a **reminder before a date expires**, sent to the client in their
language, with a copy in the reference person's Eingang only if the client has
not confirmed. Every reminder the client acts on is one message the reference
person does not have to write. **Today: 0 facts entered** — the feature exists
and nobody was told.

### 3.4 Klient\*in — "Something is broken" / "I want to move"

*Built:* report a problem and see the answer; request a transfer, with the
approval leading to a matching hand-off. *Missing:* the building team learning
about a new report without opening the tool (the same notification gap).

### 3.5 Mitbewohner\*innen — living together

*Built:* versioned house rules with acknowledgement, chores with a fairness
balance, events, a no-money marketplace, conflicts on a ladder that ends in an
agreement with a review date, and (in the WG register) shared expenses and
votes. Safety never goes to a vote and never starts at the bottom of the ladder.

*The journey that matters:* a new person moves in. The others see who is coming
(name and the household facts the newcomer chose to share — never a verdict),
the newcomer reads the house rules in their language and acknowledges them, the
chore rota includes them from the first week, and a welcome event exists. Every
part is built except the trigger: **nothing starts this sequence when a
placement is made**. A placement should open a "move-in" checklist for the
household and the reference person.

### 3.6 Jobcoach

*Built:* a queue derived from evidence — interest unanswered, no labour-market
contact, a course without work, a stalled record (`lib/jobcoach/queue.ts`), each
tied to a cited principle. AI fills a listing from a pasted advert.

*Why open it this week (missing):* an email digest of *new interest and
client-found listings*, and a client-found listing that takes one decision to
publish. The coach's benefit is concrete: listings arrive from the people who
want them, already structured, instead of being searched for and typed in.

### 3.7 Freiwilligenkoordination

The same pull as the job coach, plus the partner door (3.8). The coordinator's
benefit: partner organisations maintain their own listings, so the coordinator's
work moves from typing to matching and follow-up.

### 3.8 Einsatzorganisation / employer — the second supply door (missing)

A partner gets **one link, no account**: "Post a place with us". A short form
(chatkit's dictation field, ai-forms to fill it from a pasted text) → the listing
waits for the coordinator or coach to approve → published. The link is per
partner and revocable; the partner sees whether its listing is live and how many
people expressed interest (a count, never names). No public scraping of
Job-Room or benevol-jobs: neither publishes an official read interface (checked
2026-12-07), and a scraper on someone else's terms is not a foundation.

### 3.9 Betreuung (reference person)

*Built:* the person as the hub — dossier, care team, learning and work record,
self-entered facts to review. *Pull (missing):* a weekly digest — "3 of your
clients have a date expiring this month, 2 found a listing, 1 reported a
problem" — so the tool tells the reference person what changed instead of
waiting to be searched.

### 3.10 Liegenschaften

*Built:* units, rooms, placements, maintenance. *Pull (missing):* new
maintenance reports reach the building team by email; the move-in checklist of
3.5 starts from their placement.

### 3.11 Leitung and the Auftraggeber

*Built:* the pilot measurement block (incidents per 100 resident-months, time to
first answer, documented steps) against a manual baseline. *Missing:* the
aggregate-only export for the city or canton, aligned with the Integrationsagenda
indicators — already on the roadmap for 2027.

---

## 4. The value chain — from one person to the taxpayer

Each link is a **mechanism**, and each mechanism has a **measure** the pilot can
take. None of the effects is asserted; the roadmap's earlier targets were
hypotheses and remain so.

| Who | Mechanism | Measure |
|---|---|---|
| **Klient\*in** | Finds places without depending on someone's free hour; reaches a first step (volunteering, internship) sooner; fewer letters for routine admin | Days from arrival in the product to first expressed interest; share of clients with any labour-market or volunteering contact per quarter |
| **Jobcoach / Freiwilligenkoordination** | Listings arrive from clients and partners already structured; interest arrives by email, not by chance | Listings per month by source (staff / client / partner); median hours from interest to first answer |
| **Betreuung** | Routine renewals handled by the client with a reminder; the digest replaces searching | Messages per client per month on routine admin; sampled minutes spent searching |
| **Liegenschaften / households** | Matching and the conflict ladder prevent escalations; move-ins start with rules and chores in place | Incidents per 100 resident-months; conflict-related moves |
| **Operator (tight budget)** | The same staff time covers more people well; the pilot numbers are evidence in the next tender | Staff time per client on documentation; tender-ready indicators |
| **Auftraggeber / taxpayer** | Earlier, more stable entry into work reduces the period of social assistance; calmer houses cost less in moves, security and mediation | Labour-market entry over time against the Integrationsagenda target; moves and security incidents |

**How the money flows (to be verified before it goes on a slide).** The
Integrationsagenda Schweiz sets the goal that half of adult recognised refugees
and provisionally admitted persons are in the primary labour market seven years
after arrival, and the Confederation pays a one-off integration lump sum per
person to the cantons. Social assistance for these groups is carried by the
Confederation for a limited number of years and then by cantons and
municipalities. The arithmetic a deck should show is therefore:

> months of social assistance avoided per person × monthly cost × people reached
> − cost of the product

with every input taken from a cited public source at the time the deck is made
and the result labelled as an estimate. This document does not fill in the
numbers, because a number typed here is a number that drifts.

**Market (cited).** The Canton of Zurich's 2024–2029 framework contracts for
asylum support went to three operators — AOZ, Caritas and ORS — and were raised
in 2026 (RRB 2026/144: AOZ CHF 58.1 m → 117.8 m, Caritas 39.3 m → 56.4 m,
ORS 12.4 m → 36.3 m). Every operator in that market does the same everyday work
this product covers.

---

## 5. Engineering for rebrand and repurpose

### 5.1 The principle

Separate what changes for different reasons:

| Layer | Changes when… | Lives in | One source? |
|---|---|---|---|
| **Brand** — name, palette, logo, assets | a different organisation puts its name on it | `config/brand.ts`, `globals.css` tokens, `public/` | mostly |
| **Register** — the words: who the client is, what staff are called, what a unit is | the domain changes (Klient\*in → Student\*in → Bewohner\*in) | partly `brand.ts`; mostly hardcoded | **no** |
| **Modules** — which capabilities exist (permits, integration, client facts, money, votes, matching) | the domain changes (a student residence has no permits) | 7 feature flags cover a few | **no** |
| **Operator data** — contacts, house-rule catalogue, partners | the operator changes | `config/organization.ts`, seed catalogues | per file |
| **Identity of the deployment** — database, service, JWT issuer | never, for users | infrastructure | yes, deliberately not branded |

The target: **a new operator is one preset file and one environment variable; a
new domain is a register plus a module set.** Nothing else is edited.

### 5.2 Measured gap (audit of 2026-12-07)

- **Brand** is about 70% there. `brand.ts` has 12 fields, 7 feature flags and two
  presets (`aoz`, `wg`) chosen by `NEXT_PUBLIC_BRAND`; 51 non-test files read it;
  no Tailwind arbitrary hex values exist. Remaining: 24 hex literals in email
  tokens, the social card and the manifest; a hardcoded icon; no
  `[data-brand=…]` palette block yet (the attribute is set, nothing reads it).
- **Register** is about 10% there. `clientTerm` exists and **one** file reads
  it; "Klient\*in" is hardcoded on about 160 non-comment lines and "Betreuung" on
  about 76. Most of them sit in `src/lib/constants/labels/` — 34 German-only files
  beside the real i18n layer and bypassing it. No term exists for staff, unit or
  placement.
- **Modules.** Permit types (N/F/B/C/S), client permits, insurance and health
  contacts, interpreter need, and the integration modules are always on. The
  flags only cover household money, votes, primary nav, code login, matching
  mode, self-serve sign-up and pilot measurement. `isAozSurface()` branches on a
  brand *id* in 4 places, which is a module decision dressed as a brand check.
- **Operator data.** Real AOZ phone numbers and an aoz.ch address are in
  `config/organization.ts` (correct for AOZ; must move into the operator preset);
  the staff AI prompt says "Asylsuchende"; one env var is named `AOZ_…`.
- **Roles** are a Postgres enum and a TypeScript union with German names
  (`BETREUUNG`, `JOBCOACH`, `FREIWILLIGENARBEIT`, `LIEGENSCHAFTEN`, …). That is
  fine **as identifiers** — the mistake would be to read them as display names.
- **Tenancy.** No organisation column in any of the 57 tables. One deployment
  serves one operator.

### 5.3 Recommended decisions

Recommendations until confirmed; the first one changes the roadmap and is listed
again under open decisions.

1. **One deployment per operator — not multi-tenant.** For refugee data the
   strongest isolation guarantee is a separate database, and a canton contract
   will ask for exactly that. A shared multi-tenant database adds an
   authorisation dimension to every query for a benefit (fewer servers) that does
   not matter at this scale. Revisit only if the number of operators makes
   per-deployment operations the cost that matters. *This replaces the roadmap
   line "one installation serving several operators"; the roadmap should follow.*
2. **An operator preset is one file:** `src/lib/config/operators/<id>.ts`
   exporting `brand`, `register`, `modules`, `contacts`, and the house-rule
   catalogue reference. `brand.ts` becomes the loader. A test builds the product
   with a fictional preset and fails on any leftover operator string.
3. **The register is data the dictionaries interpolate.** Strings say
   `{client}` and `{clients}`; each locale's dictionary holds the words per
   register (German gender star as today). `constants/labels/` is folded into
   i18n, which also finishes the translation of the staff side.
4. **Roles keep their identifiers; display names come from the register.** No
   enum migration. A domain that needs a role we do not have gets a new
   identifier through a migration — a deliberate, reviewed act.
5. **Modules gate routes, navigation and reads.** `modules.permits = false` hides
   the permit fields, the permit sentence on listings and the permit dates in
   client facts; navigation is derived from modules (it is already one SSOT,
   `MEGAMENU_GROUPS`). Schema stays one schema: an unused table costs nothing.
6. **Ratchets, not promises.** A test counts hardcoded register words outside the
   register and may only go down (the fleet's ratchet pattern); the
   fictional-preset build is part of `verify`.

### 5.4 Where it could travel

| Domain | Fits | Modules off | Careful |
|---|---|---|---|
| **Other asylum operators** (Caritas, ORS, other cantons) | Everything | none | Each its own deployment and data-processing agreement |
| **Student housing** | Matching, rules, chores, conflicts, events, marketplace, money, surveys | permits, integration coaching, client facts | Students sign up themselves (`selfServeHousehold`) |
| **Housing cooperatives / civilian housing** | Rules with votes, chores, events, marketplace, maintenance, conflicts | permits, integration, matching (often) | The WG register is the closest today |
| **Social housing, shelters, assisted living** | Nearly everything | permits | Safeguarding rules carry over |
| **Military quarters** | Rules, chores, maintenance, events, conflicts | votes, marketplace, permits, integration | Command structure ≠ consent; check fit before selling |
| **Prisons** | Maintenance, rules, conflict documentation | votes, marketplace, self-service | **Decide before pursuing.** The product's principles — no verdicts about people, the client's own data under the client's control — are in tension with custody. Do not build surveillance features to make a sale. |

---

## 6. AI — where it earns its place

Built and disclosed (`/ki-datenschutz`): filling a listing from a pasted
advert, translating listings into the reader's language, the staff assistant.

Next, in order of value: **extracting a client-found listing** from a link, a
photo or a few words (3.1, the same extraction); **partner forms filled from a
pasted text** (3.8, ai-forms); **digests written from data, not invented** (the
digest is a template over counts; AI only phrases, never decides).

Limits that hold: no background job spends free-tier AI; AI never decides
eligibility, placement or a permit route; before regular operation with real
data, AI runs under a data-processing agreement or is switched off (roadmap).

---

## 7. Shared packages — position

AOZ installs **14 of 18** fleet packages: design-tokens, chatkit, mail-kit,
accountkit, ai-kit, limitkit, bip-kit, whenkit, chartkit, listkit, searchkit,
ai-forms, sitekit, threadkit. Building in public is live: `/blog`, `/roadmap`
and `/changelog` are rendered by bip-kit from `docs/blog`, `docs/ROADMAP.md` and
`CHANGELOG.md`.

| Package | Decision | Why |
|---|---|---|
| **geo-kit** | **Adopt** | Distance and travel from a person's unit to a listing; municipality boundaries for aggregate reporting to the Auftraggeber |
| writingkit | Later | Useful if partners or staff write longer texts (listings, blog); not a gap today |
| paykit | No | The product never holds money; WG settle-up records debts, it does not move them |
| speechkit | No | It measures how someone speaks; judging a client's speech conflicts with "no verdicts about people" |

Adopted but unfinished: **accountkit** (shared runtime behind a flag; see
`ACCOUNTKIT-MIGRATION.md`), **mail-kit** (installed, used only for sign-in mail —
the notifications of section 3 are its natural use), **searchkit** and
**listkit** (staff side only; the portal board needs them). A gap found in a
package is fixed in the package, not here.

---

## 8. Plan

Ordered by what unblocks use. Each phase is one branch and one pull request,
verified locally first.

### Phase 1 — Pull (the binding constraint)

- Portal board: text search (searchkit) and kind/place facets (listkit).
- "Ich habe etwas gefunden": client-found listings via AI extraction, into the
  right coach's queue, marked by source.
- Notifications through mail-kit: interest → coach; new maintenance report →
  building team; weekly digest for each staff role; expiry reminders to clients.
  Every notification has an unsubscribe and names no sensitive fact in the
  subject line.
- Partner link: per-organisation, no account, revocable, approval before
  publishing.
- **Done when:** listings-by-source and time-to-first-answer show on `/analytics`,
  and one real client-found listing has gone from client to published.

### Phase 2 — Register and operator preset

- `config/operators/<id>.ts`; `brand.ts` as loader; `organization.ts` contacts
  and the AI prompt wording into the preset.
- Register terms through i18n; `constants/labels/` folded into the dictionaries.
- Remaining hex literals onto tokens (email, social card, manifest, icon).
- A fictional preset build and the register ratchet in `verify`.
- **Done when:** a preset for a fictional operator builds and renders with zero
  occurrences of "AOZ" or "Klient" outside its own preset file.

### Phase 3 — Modules

- `modules` in the preset; `isAozSurface()` replaced by module checks; routes,
  navigation and reads gated.
- A student-housing preset as the proof of a second domain.
- **Done when:** the student-housing preset builds, its navigation has no
  permit or integration entry, and its tests pass.

### Phase 4 — Ready for a second operator

Already on the roadmap for 2027: hosting in Switzerland, AI under a
data-processing agreement, CSV exchange with case-management systems, aggregate
indicators for the Auftraggeber. Plus geo-kit for travel and reporting.

### Phase 5 — The presentation kit

Generated from this document, not written beside it: an operator deck (sections
1–4, 5.4), an investor deck (4, 5, 8), and a short client-facing explainer in the
portal languages.

---

## 9. Open decisions

1. **Client-found listings: visible to other clients?** Recommendation: yes,
   once a coach has approved it, and never with the finder's name.
2. **Prisons and military:** in or out of the market list? Recommendation: out
   until there is a concrete operator, and then only if the principles in 5.4
   hold.
3. **When to show the product to a second operator.** It is shown under a
   neutral brand only, and only after AOZ has had the first look.
4. **The roadmap line on multi-operator installations** — replace it with the
   one-deployment-per-operator decision (5.3.1).

## Sources

- Kanton Zürich, Regierungsratsbeschluss 2026/144 (raise of the asylum-support
  framework awards to AOZ, Caritas, ORS):
  <https://www.zh.ch/bin/zhweb/publish/regierungsratsbeschluss-unterlagen./2026/144/RRB-2026-0144.pdf>
- Kanton Zürich, RRB 2023/1223 (original awards):
  <https://www.zh.ch/bin/zhweb/publish/regierungsratsbeschluss-unterlagen./2023/1223/RRB-2023-1223.pdf>
- benevol-jobs.ch, the national volunteering board (no published API):
  <https://benevol-jobs.ch/en>
- Kanton Zürich, volunteering for and with refugees ("qualifiziert engagiert"):
  <https://www.zh.ch/de/migration-integration/integration/integrationsagenda/foerderung-der-freiwilligenarbeit-fuer-und-mit-gefluechteten-qualifiziert-engagiert.html>
- Job-Room (SECO, arbeit.swiss): no official read API was found; the endpoints
  third parties scrape are undocumented and reported to be IP-restricted.
