# Product strategy — people, journeys, value, and an architecture that travels

created_date: 2026-12-07
last_modified_date: 2026-12-08
last_modified_summary: 2026-12-08 (second) — B16 travel distance decided against (the town filter is enough); B23 treats every machine-assisted language the same; dogfooding findings of 2026-12-08 recorded as fixed (B29–B35). Earlier 2026-12-08 — backlog marked with what shipped (B4–B15, B24–B27), deferrals with reasons (B16–B20, B23), and the owner's decisions (markets, found jobs, task mix, codes retired, demo, simulated world). Earlier: Added five client journeys (honest listings with task mix and trial check-ins, chosen support level, learning the portal, free things to do, a shared directory of organisations and professionals), the market decision (every institution of shared living after AOZ), and the plan phases for them. First version: Measured state of production, user journeys for every person around a client, the value chain from client to taxpayer, a rebrand/repurpose audit with counts, the shared-package position, and a phased plan.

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
in seven languages (Turkish added 2026-12-07), explainable compatibility matching, a conflict ladder,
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
| Distance / travel time from the person's unit | **Decided against** 2026-12-08 — the town filter is enough |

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
approval leading to a matching hand-off. A new maintenance report and a transfer
request already send an email to the shared staff address. *Missing:* the answer
reaching the client the same way — today they see it only when they open the
portal.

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

*Built:* units, rooms, placements, maintenance; new maintenance reports are
emailed to the shared staff address. *Missing:* the move-in checklist of 3.5,
started from their placement.

### 3.11 Leitung and the Auftraggeber

*Built:* the pilot measurement block (incidents per 100 resident-months, time to
first answer, documented steps) against a manual baseline. *Missing:* the
aggregate-only export for the city or canton, aligned with the Integrationsagenda
indicators — already on the roadmap for 2027.

**3.12–3.17 widen the client's side.** They come from a real placement and from
asking what would make everyday life easier for clients and staff at the same
time.

### 3.12 Klient\*in — "The placement was not what I was told"

*What happened (anonymised).* A client was sent to a trial in an elder-care home
as *Begleitung*: company for residents — talking, reading, walks — and was told
explicitly that there would be no food service, no bed-making and no personal
care. The name badge on the first day said *Begleitung und Pflege*, and the
colleagues on site put food service at about 70% of the shift. After the second
day the client and the site manager ended the trial together and on good terms:
more training would have cost the home time for someone who was going to leave.
The coach read it as giving up too early; the client read it as having been sent
somewhere that was described wrongly. **There was no record to settle it**,
because the description of the job had only ever been a sentence in a
conversation.

*First principle:* a listing is a contract of expectations. If what the work
consists of is not data, nobody can check it before the trial, correct it after
the trial, or learn from it for the next person.

*Should:*

1. **Task mix as data.** Every work and volunteering listing states what a
   typical shift consists of: named tasks with rough shares (for example food
   service, personal care, cleaning, company and activities, office work). The
   task list comes from the domain's configuration, so a student-job board and a
   prison workshop use their own. The employer or the coach fills it in; AI may
   draft it from the advert but marks it as a draft. **"Not known" is allowed and
   is shown as not known**, never as a reassuring default, by the same rule that
   already applies to the work-authorisation route.
2. **The client sees the task mix before saying yes**, in their own language.
3. **A trial check-in after the first one or two days** goes to the client and
   to the host, with three questions: did the work match the description, task
   by task? Do you want to continue? Is anything in the listing wrong? It is
   about the **listing**, never a rating of the person.
4. **Ending a trial is a valid outcome.** It is recorded with a reason —
   *differed from the description* or *other* — and never as the client's
   failure (the product's "no verdicts about people" rule).
5. **Corrections flow back.** When a check-in says the listing was wrong, the
   coach confirms the correction and the next person reads the true description.

*Benefits:* the client can decide on facts; the coach learns what each workplace
really is, which is professional knowledge nobody has written down today; the
employer spends fewer training hours on trials that were never going to fit.
*Measure:* the share of trials ended because the work differed from the
description, and corrections per organisation.

| Step | Status |
|---|---|
| Free-text description and German level on a listing | **Built** |
| Task mix with shares, "not known" allowed | **Missing** |
| Trial check-in for client and host | **Missing** |
| Reason recorded when a trial ends | **Missing** |

### 3.13 Klient\*in — "Let me choose how much help I need"

The people one programme serves differ enormously: some are learning to read,
some are experienced professionals. A single coaching model for all of them
spends the coach's hours on people who could search on their own, and leaves
fewer hours for the people who cannot. A professional placed in a programme
built for people starting with little schooling is a mismatch the product
should make visible rather than hide.

*Should:* each client chooses a **support level** and can change it at any time:

- **On my own** — sees every published listing, applies directly (a listing that
  has a website or contact shows "apply directly"), and records it in one tap
  ("I applied to …"), including applications made elsewhere (jobs.ch, an
  employer's own site). The coach's record stays complete without the coach
  doing the work.
- **With a check** — searches alone; the coach looks at the application before
  it goes out.
- **With a coach** — the coach proposes places (today's model).

It is not a ranking: the client picks it, and it says what help they want, not
what they are worth. The coach's desk sorts by it, so coaching time goes where
it is asked for. Stated job goals and qualifications (the "documented, cannot
detect yet" principles in `lib/jobcoach/queue.ts`) become fields the client
fills in, so a coach sees "office or IT, has a degree" before proposing a
kitchen.

*Benefit to AOZ's budget:* coaching hours are the most expensive thing in this
journey. Every client who can and wants to search alone frees those hours for
the people who need them. *Measure:* coaching hours per started placement, by
support level.

### 3.14 Klient\*in — "Teach me to use it"

A portal only helps people who can use it.

- A **first-run tour** in the person's language, built from icons and short
  sentences, with text read aloud where reading is hard. (Voice *input* stays
  off wherever the operator has decided that client data must not go through
  speech recognition.)
- **Digital-skills courses** as listings of the learning kind, so taking one
  becomes part of the person's learning record like a language course.
- **Peer helpers:** a client who is confident with the portal helps others
  learn it. That is itself a volunteering place with a record, so the most able
  clients become a resource instead of an exception.

*Measure:* the share of clients who used the portal on their own in a month.

### 3.15 Klient\*in — "What can I do in Zurich for free or cheaply?"

A **Freizeit** catalogue: free and cheap events, museums on free days, sport,
language cafés, places that accept discount cards such as KulturLegi. The
`Activity` table and event replies already exist (no activities have been entered
yet). Supply comes through the same three doors as listings — staff, client-found
and partner — plus curated links to the city's own calendars, never scraping.
Filters: cost (free / under CHF 10 / with a discount card), town, and language
(distance from home was decided against on 2026-12-08: the town filter is
enough). *Why it matters to the operator:* participation and
language practice outside the house, and fewer conflicts from having nothing to
do. *Measure:* replies and attendance per month.

### 3.16 Everyone — "The people and organisations we all deal with"

*Today:* each client's doctor, dentist and insurer are typed in by hand for that
client (`ClientHealthContact`, `ClientInsurance.insurerName`), and each listing
names its organisation as free text. The same dentist is typed forty times and
spelled five ways, and nobody can see that the organisation sends forty people to
that practice.

*Should:* one **directory** per deployment of the organisations and
professionals everyone deals with:

- city and canton offices (social services, migration office, RAV);
- partner organisations and employers;
- doctors, dentists, therapists, pharmacies;
- insurers, interpreters, schools and courses.

Each entry has a kind, contact details, opening hours, the languages spoken and
facts such as "takes new patients". Staff maintain it. A client adding their own
dentist or insurer picks from it, or adds a new entry that staff confirm (the
review flow that client facts already use). A listing points at a directory
organisation, so an employer's history — listings, trials, corrections —
accumulates in one place.

- *Client:* finds a dentist who speaks Tigrinya and takes new patients.
- *Staff:* nobody retypes a phone number, and a wrong number is fixed once for
  everyone.
- *Operator:* knows which providers it relies on and how much, which is the
  basis for **better terms**: group arrangements, one named contact, interpreter
  agreements. Those numbers come from the operator's own records (referrals and
  placements it made). Client-kept facts stay unreadable by analytics, as the
  product already guarantees; see open decision 2.
- *Modular:* the directory's kinds come from the domain configuration. A student
  residence lists the campus health service; a prison lists legal aid.

*Data (directory):* one `DirectoryEntry` table (kind, name, contact, languages, and
attributes validated per kind). The client-fact tables and listings gain an
optional reference to it. The existing free-text columns stay until every row is
linked, then go in a later release: add first, remove later.

### 3.17 Freiwillige\*r — "I want to help someone, one to one" (tandem)

People in the city who want to help — with German practice, a CV, a first
computer course, finding their way around Zurich — today reach a client through a
coordinator's phone and spreadsheet, if at all.

*Should:*

1. **Register** through a public page of the operator's: name, languages, what
   they can offer (conversation, homework, CV and applications, computer skills,
   a trade, sport), when they are available and where.
2. **Get vetted** by the volunteering coordination: an introductory conversation,
   a signed code of conduct, and the background checks the operator requires
   (for example a special criminal-record extract for work with minors). Until
   then the volunteer sees nothing about anyone.
3. **Get paired.** A client who asked for a tandem and a vetted volunteer are
   suggested to the coordinator by the same kind of explainable matching the
   housing side uses: languages in common, what one wants to learn and the other
   can teach, availability, distance. Each suggestion shows why. The coordinator
   decides, and both people say yes before anything is shared.
4. **Meet.** The pair has a thread in the product (threadkit) so nobody has to
   hand out a private number on day one; a start date and a first review date;
   a two-line meeting log ("met, practised German") — never content about the
   client's life.
5. **Review and end freely.** After the first weeks both are asked how it is
   going. Either side can end a tandem at any time without giving a reason.

*Safeguarding is the design, not an add-on:* volunteers are a third kind of
account — neither staff nor client — and can see only their own tandems and only
what the client chose to share. A volunteer never sees the dossier, permit or
housing details.

*Benefits:* the client gains language, a network and skills; the volunteer gets
meaningful, well-organised work; the coordinator manages many tandems instead of
arranging each by phone; the operator multiplies its reach with civil-society
hours; the public gets integration that costs little. *Measure:* active
tandems, tandems still running after three months, and what clients say they
learned. *Modular:* the same module serves a student mentoring programme or a
prison visitor scheme.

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
| **Klient\*in, self-directed** | Chooses the level of help; applies alone where able; decides on a true description of the work | Share of clients on each support level; trials ended because the work differed from the description |
| **Einsatzorganisation / employer** | Fewer trials that were never going to fit; listings kept accurate by the people who did the work | Trial continuation rate per organisation |
| **Operator (tight budget)** | Coaching hours go to the people who ask for them; the same staff time covers more people well; the directory gives a basis for better terms with providers; the pilot numbers are evidence in the next tender | Coaching hours per started placement; staff time per client on documentation; tender-ready indicators |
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
| **Brand** — name, palette, logo, assets | a different organisation puts its name on it | `src/lib/config/brand.ts`, `globals.css` tokens, `public/` | mostly |
| **Register** — the words: who the client is, what staff are called, what a unit is | the domain changes (Klient\*in → Student\*in → Bewohner\*in) | partly `brand.ts`; mostly hardcoded | **no** |
| **Modules** — which capabilities exist (permits, integration, client facts, money, votes, matching) | the domain changes (a student residence has no permits) | 7 feature flags cover a few | **no** |
| **Operator data** — contacts, house-rule catalogue, partners | the operator changes | `src/lib/config/organization.ts`, seed catalogues | per file |
| **Identity of the deployment** — database, service, JWT issuer | never, for users | infrastructure | yes, deliberately not branded |

The target: **a new operator is one preset file and one environment variable; a
new domain is a register plus a module set.** Nothing else is edited.

**Done for the name, the words, the colours and the modules (2026-12-24):** see
README, "Running it for another organisation", and the preset `muster`. Open:
one installation for several operators, and rule books per operator. The audit
below is what it started from.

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
  `src/lib/config/organization.ts` (correct for AOZ; must move into the operator preset);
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

**Decided 2026-12-07:** AOZ comes first. After it, every institution where people
live together and could use what this product does is a target: other asylum
operators, student housing, housing developments and cooperatives, the
military, prisons and others. That is the reason modularity and a single source
of truth are not optional here: each new market must be a configuration, not a
fork. The "careful" column is design guidance for doing it well, not a reason to
stay out.

| Domain | Fits | Modules off | Careful |
|---|---|---|---|
| **Other asylum operators** (Caritas, ORS, other cantons) | Everything | none | Each its own deployment and data-processing agreement |
| **Student housing** | Matching, rules, chores, conflicts, events, marketplace, money, surveys | permits, integration coaching, client facts | Students sign up themselves (`selfServeHousehold`) |
| **Housing cooperatives / civilian housing** | Rules with votes, chores, events, marketplace, maintenance, conflicts | permits, integration, matching (often) | The WG register is the closest today |
| **Social housing, shelters, assisted living** | Nearly everything | permits | Safeguarding rules carry over |
| **Military quarters** | Rules, chores, maintenance, events, conflicts, directory | votes, marketplace, permits, integration | Rules come from command, not from votes; the register and modules express that |
| **Prisons** | Maintenance, rules, conflict documentation, learning and work (task mix, trial check-ins), directory (legal aid, health) | votes, marketplace, self-service sign-up | Build it as preparation for release — work, learning, contacts — not as surveillance. "No verdicts about people" and the person's own data under their control still hold. |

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

### 6.1 AI where it pays — the portal by life area (F4, 2026-12-08)

The F4 portal stream added an agenda, «Wer hilft», legal contacts, profiles and
a weekly Freizeit mail. Each was checked against one question: does AI make
this better for the person, at a cost and a risk worth carrying? The answer is
mostly no, and that is the design.

Where it pays — always user-invoked, always reviewed by a person:

- **An activity from a link.** No Freizeit source publishes a usable feed
  (`docs/HANDOFF-F4.md` → Feed research), so offers arrive as links. Staff, or a
  client via «Aktivität vorschlagen», paste one; the existing AI fill drafts
  title, place, time and cost; a person reads and publishes. One paste saves
  ten fields, and nothing is published unread.
- **An offer in the reader's language.** Activity texts are written in German
  by the source. The listing translation that already exists can serve them
  the same way — on demand, cached, marked as machine translation.

Where it does not, and why:

- **Matching** («Für Sie passend, weil …»). Rules: weighted factors, unknown
  never a minus, a stated reason on every suggestion (`src/lib/match/`). A
  person must be able to read *why*, and a rule can say it; a model cannot be
  held to it.
- **The weekly mail.** A template over the rule results, in the reader's
  language. No background job spends AI (section 6, limits).
- **Feeds and imports.** None built; a scraper against a site that did not
  offer a feed is a cost and a liability, not a feature.
- **Health and legal contacts, permit dates.** Client-kept, never an input to
  a decision, never sent to a model.

---

## 7. Shared packages — position

AOZ installs **14 of 18** fleet packages: design-tokens, chatkit, mail-kit,
accountkit, ai-kit, limitkit, bip-kit, whenkit, chartkit, listkit, searchkit,
ai-forms, sitekit, threadkit. Building in public is live: `/blog`, `/roadmap`
and `/changelog` are rendered by bip-kit from `docs/blog`, `docs/ROADMAP.md` and
`CHANGELOG.md`.

| Package | Decision | Why |
|---|---|---|
| **geo-kit** | **Later** | Municipality boundaries for aggregate reporting to the Auftraggeber. Not for distance or travel to a listing: decided against 2026-12-08 (the town filter is enough, and nothing needs to store where a client lives) |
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
- Support levels (3.13): "apply directly" on listings that have a contact, and
  one-tap "I applied to …" logging, including applications made elsewhere.
  Job goals and qualifications as client-filled fields.
- Honest listings (3.12): task mix with shares and "not known"; trial check-in
  for client and host; a reason recorded when a trial ends; corrections flow
  back into the listing.
- **Done when:** listings-by-source and time-to-first-answer show on `/analytics`,
  one real client-found listing has gone from client to published, and one
  trial check-in has corrected a listing.

### Phase 2 — Directory and everyday life

- The directory (3.16): `DirectoryEntry`, kinds from the domain configuration,
  links from listings and client facts, free text kept until every row is linked.
- Freizeit (3.15) on the existing `Activity` table, with cost, town and
  language filters.
- Learning the portal (3.14): first-run tour, digital-skills listings, peer
  helpers as a volunteering place.
- Tandem (3.17): volunteer registration, vetting by the coordination, explainable
  pairing, a thread per pair, reviews; volunteers as a third kind of account.
- **Done when:** a client can pick their dentist from the directory, a free
  activity found by a client appears for others after approval, and one vetted
  volunteer has been paired through the product.

### Phase 3 — Register and operator preset

- `config/operators/<id>.ts`; `brand.ts` as loader; `organization.ts` contacts
  and the AI prompt wording into the preset.
- Register terms through i18n; `constants/labels/` folded into the dictionaries.
- Remaining hex literals onto tokens (email, social card, manifest, icon).
- A fictional preset build and the register ratchet in `verify`.
- **Done when:** a preset for a fictional operator builds and renders with zero
  occurrences of "AOZ" or "Klient" outside its own preset file.

### Phase 4 — Modules

- `modules` in the preset; `isAozSurface()` replaced by module checks; routes,
  navigation and reads gated.
- A student-housing preset as the proof of a second domain.
- **Done when:** the student-housing preset builds, its navigation has no
  permit or integration entry, and its tests pass.

### Phase 5 — Ready for a second operator

Already on the roadmap for 2027: hosting in Switzerland, AI under a
data-processing agreement, CSV exchange with case-management systems, aggregate
indicators for the Auftraggeber. Plus geo-kit for municipality reporting.

### Phase 6 — The presentation kit

Generated from this document, not written beside it: an operator deck (sections
1–4, 5.4), an investor deck (4, 5, 8), and a short client-facing explainer in the
portal languages.

### For the AOZ meeting on 2026-12-09

What can be shown working on the live site, in order of how directly it answers
"why would a client and a coach open this?":

1. **Search on the client's board** — jobs, volunteering and activities in one
   place, found by typing (3.1).
2. **The task mix** on a listing, with "not known" shown as not known — the
   placement story in 3.12, told as the fix rather than the complaint.
3. **The coach is told** by email when a client taps "Interesse" (3.1, 3.6).
4. **A board that is not empty:** real, current listings entered through the
   existing AI-assisted form (paste an advert, check, publish), each with its
   source. Real listings, not invented ones: the site holds real data only.
5. This document, as the plan behind it: the journeys (3), the value chain (4)
   and where it can travel (5.4).

### Backlog — every idea in one list

The list that keeps ideas from being lost. A new idea gets a row here before it
gets a branch; a row leaves only when it ships (into `CHANGELOG.md`) or is
decided against (with the reason).

| # | Idea | Journey | Phase | Status |
|---|---|---|---|---|
| B1 | Text search on the client's board (facets later) | 3.1 | 1 | built 2026-12-07 (search) |
| B2 | Task mix on listings, "not known" allowed, AI may draft it | 3.12 | 1 | built 2026-12-07 |
| B3 | Email to the shared staff address when a client shows interest | 3.1, 3.6 | 1 | built 2026-12-07 |
| B4 | Client brings a listing ("Ich habe etwas gefunden") | 3.1 | 1 | built 2026-12-08 (link, text or photo → AI-drafted draft a coach reviews; the finder is never shown) |
| B5 | Partner link: organisations post without an account | 3.8 | 1 | built 2026-12-08 (hashed, revocable link; status and interest counts; host check-in) |
| B6 | Support levels; "apply directly"; "I applied to …" | 3.13 | 1 | built 2026-12-08 (the client chooses in the career profile; "on my own" sees contact and applies directly; applications made elsewhere recorded) |
| B7 | Trial check-in for client and host; reason when a trial ends; corrections flow back | 3.12 | 1 | built 2026-12-08 (client and host check-in, end reason, corrections the coach confirms) |
| B8 | Job goals and qualifications as client-filled fields | 3.13 | 1 | built 2026-12-08 (career profile: goals, languages, experience, CV upload, generated CV in PDF and Word; consent decides what staff see) |
| B9 | Weekly digest per staff role; personal (not shared-address) notifications | 3.9, 3.10 | 1 | built 2026-12-08 (weekly digest to the person's own address: counts and links only, incl. client-found listings, partner drafts and open inspections) |
| B10 | Expiry reminders for insurance and permit dates | 3.3 | 1 | built 2026-12-08 (client reminders in their language on milestone days) |
| B11 | Move-in checklist started by a placement | 3.5 | 1 | built 2026-12-08 (started by every new placement; staff tick, the newcomer sees their part) |
| B12 | Directory of organisations and professionals | 3.16 | 2 | built 2026-12-08 (staff and portal; clients pick their doctor or insurer from it; listings may link to an entry) |
| B13 | Freizeit catalogue (free and cheap things to do) | 3.15 | 2 | built 2026-12-08 (town, languages, discount cards, under-10 cost; clients suggest activities) |
| B14 | First-run tour, digital-skills listings, peer helpers | 3.14 | 2 | built 2026-12-08 (first-run tour, DIGITAL activities; peer helpers run as a volunteering listing, no feature) |
| B15 | Tandem: volunteer registration, vetting, pairing | 3.17 | 2 | built 2026-12-08 (public registration, vetting, explainable pairing, both say yes first) |
| B17 | Operator preset file, register via i18n, fictional-preset ratchet | 5.3 | 3 | deferred — no second operator yet; AOZ comes first (see 9.3) |
| B18 | Module switches; `isAozSurface()` replaced | 5.3 | 4 | deferred — follows B17 |
| B19 | Swiss hosting, AI under a data-processing agreement, CSV exchange, aggregate export | 3.11 | 5 | deferred — needs an operator contract and budget; AI stays on free test access until then (privacy statement says so) |
| B20 | Decks generated from this document | — | 6 | deferred — this document changes too often to freeze into decks yet |
| B21 | Turkish in the portal (complete, machine-assisted) | 3.14 | — | built 2026-12-07 |
| B22 | No mixed-language pages: portal text only through i18n, with a guard test | 3.14 | — | built 2026-12-07 |
| B23 | Machine-assisted languages: all treated the same — marked as machine-assisted in the language picker, reviewed opportunistically whenever a speaker is available; finish the incomplete ones | 3.14 | 2 | ongoing — no language waits for a review before it is offered, and none is reviewed first |
| B24 | Login codes retired: team and clients get single-use claim links; a code is an internal record number only | 3.9 | — | built 2026-12-08 |
| B25 | `/demo`: one invented person per role, opened by one access code (`DEMO_ACCESS_CODE`) | 5.4 | — | built 2026-12-08 |
| B26 | Simulated world: invented flats, people and staff flagged `isSimulated`, excluded from every real list, count and mail, and the only world a demo persona sees | 5.4 | — | built 2026-12-08 |
| B27 | Housing operations: transfers that finish, inspections with external inspectors, automatic move-out inspections | 3.5 | — | built 2026-12-08 |
| B28 | Marketplace: sell own goods (max. CHF 500, never services), swap, photos, reach, search, reports, expiry | 3.15 | — | built 2026-12-08 |
| B29 | Dogfooding 2026-12-08: invented (simulated) people and flats leaked into the scheduled email to real staff | 5.4 | — | fixed 2026-12-08 (second) |
| B30 | Dogfooding 2026-12-08: intake forced staff to invent facts they did not have (required fields with no "not known") | 3.9 | — | fixed 2026-12-08 (second) |
| B31 | Dogfooding 2026-12-08: a move that was started but not finished left a person with no flat in any list | 3.4, 3.10 | — | fixed 2026-12-08 (second) |
| B32 | Dogfooding 2026-12-08: the sign-in page threw a hydration error on every load (a paragraph inside a paragraph); no favicon | 3.9 | — | fixed 2026-12-08 (second) |
| B33 | Dogfooding 2026-12-08: the sign-in email mixed German and English | 3.9 | — | fixed 2026-12-08 (second) — every account email is German; the shared package's English-only mail text is noted upstream |
| B34 | One filter bar for every list (search, chips, selects, active filters, clear all, count), working without JavaScript, with a guard test | 3.1, 3.15, 3.16 | — | built 2026-12-08 (second) |
| B35 | CV as PDF in every script the clients write (Arabic right to left, Cyrillic, Ge'ez, Turkish letters) | 3.13 | — | built 2026-12-08 (second) |
| B36 | Portal by life area: Zuhause, Gesundheit & Recht, Arbeit & Lernen, Freizeit & Leute, Anliegen, Mein Team; one tab set | 3.5, 3.15 | — | built 2026-12-08 (F4) |
| B37 | «Wer hilft» per life area, one tap to a message addressed to that person | 3.9 | — | built 2026-12-08 (F4) |
| B38 | Client-kept legal contacts (who, never the case), same path as health contacts | 3.3 | — | built 2026-12-08 (F4) |
| B39 | One agenda: house events and activities in one chronological list; «Ich komme» / «Interesse» on activities | 3.15 | — | built 2026-12-08 (F4) |
| B40 | Profiles: flat, housemates and neighbours («Alle in meiner Unterkunft» = the building), staff («Mein Team») | 3.5 | — | built 2026-12-08 (F4) |
| B41 | «Mehr entdecken» Freizeit sources and a KulturLegi card | 3.15 | — | built 2026-12-08 (F4) |
| B42 | Rules-based «Für Sie passend, weil …», client interests, weekly Freizeit mail | 3.15 | — | built 2026-12-08 (F4) |
| B43 | Staff recommend an activity: «Empfohlen von <Name>» | 3.15 | — | built 2026-12-08 (F4) |
| B44 | Ask GZ for an API key and AOZ for MAPS Agenda access; build an adapter only for a source that agrees | 3.15 | 2 | open — owner to request |
| B45 | Activity texts translated on demand like listings (6.1) | 3.15 | 2 | open |
| B46 | Freizeit sources as DirectoryEntry rows | 3.16 | 2 | open — optional |

**Decisions recorded 2026-12-08 (the owner's):**

- **Markets.** After AOZ, every institution of shared living — including
  prisons and the military (see 5.4). AOZ comes first.
- **Found jobs stay visible until taken.** A listing a client found is shown on
  the open board once a coach has approved it, without the finder's name, and
  leaves the board when it is marked taken or its seats are full.
- **The task mix is a guide, not a rule.** Three words (main, also part of it,
  not part of it), "not known" allowed; it never blocks anyone from a listing.
- **Codes are retired.** Nobody signs in with a code; team members and clients
  set their password through a single-use claim link.
- **Demo with personas behind an access code.** One shared code opens `/demo`;
  without it the page does not exist.
- **No travel distance (B16 dropped).** The town filter on the board and in
  Freizeit is enough; nothing needs to store where a client lives.
- **Machine-assisted languages are all treated alike (B23).** Each is marked as
  machine-assisted in the language picker and reviewed whenever a speaker
  happens to be available; none is singled out or held back.
- **The simulated world is flagged and excluded.** Invented rows never appear to
  real staff, in numbers or in mail, and a persona never sees or changes a real
  row. The address directory, listings and activities stay real and are
  read-only for personas.

---

## 9. Open decisions

1. ~~**Client-found listings: visible to other clients?**~~ Decided 2026-12-08:
   yes, once a coach has approved it, never with the finder's name, and only
   until the place is taken.
2. **Where the directory's "better terms" numbers come from.** Recommendation:
   only from the operator's own records (referrals and placements it made),
   never by counting client-kept facts — the product guarantees those are
   unreadable by analytics, and that guarantee is worth more than a sharper
   number. *(Prisons, military and housing developments are decided: in, after
   AOZ — see 5.4.)*
5. ~~**Contact details on the open board, for clients who search alone.**~~
   Built 2026-12-08 as recommended: only clients who chose "on my own" see
   contact and website and may apply directly. Today a
   listing's contact and website are withheld until a coach accepts the client —
   a deliberate rule, so organisations are not contacted by people nobody has
   prepared. The "on my own" support level (3.13) needs "apply directly".
   Recommendation: show contact and website on the open board only to clients
   who chose "on my own", and keep the rule for everyone else.
6. **Who owns the task list for the task mix.** Recommendation: the domain
   configuration holds the list; coaches can propose additions, and an
   administrator approves them, so the categories stay comparable across
   listings.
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
