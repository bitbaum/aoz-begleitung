# Roadmap

Related: [Changelog](../CHANGELOG.md) · [Blog](blog/README.md) · [Integration research framework](./INTEGRATION-RESEARCH-FRAMEWORK.md)

created_date: 2026-01-15
last_modified_date: 2026-12-24
last_modified_summary: Redesign, back office, presentations and renaming moved to done. Earlier: Done list: codes retired, board, career, digest, housing operations, community, demo with a simulated world (2026-12-08). Earlier: Done list matches what shipped (no demo instance; surveys shipped with their real minimum). Earlier: Impressum and privacy statement moved from Next to done. Earlier: Rewritten for the person-centred product and the people who fund and run this work. Investor framing removed; pilot targets are stated as hypotheses the pilot tests; language status corrected (6 offered, 3 speaker-reviewed).

## What this is for

People who arrive in Switzerland through the asylum system spend months or
years in accommodation run by an operator on behalf of a city, a canton or the
Confederation. What happens there — whether a house is calm, whether someone
gets an answer, whether they take a first step into language and work — shapes
how the rest of their life here goes, and what it costs everyone.

This product is the everyday layer of that work: who is waiting for an answer,
how each person is doing, where they could go next, who lives with whom, and
how a house settles its conflicts. It sits beside an operator's
case-management system and gives residents a portal in their own language.

**Not the goal:** occupancy, throughput or fewer staff. The goal is that the
time staff have goes to people rather than to searching and firefighting — and
that the difference can be measured.

## How we will know whether it helps

Measured in a pilot, against a baseline, not asserted:

| Question | Measure | What the product can do about it |
|---|---|---|
| Are houses calmer? | Incidents per 100 resident-months; conflict-related moves | Influence (matching, conflict ladder, house rules) |
| Do people get answers? | Median time from request to first staff answer | Influence (Eingang) |
| Do people take steps? | Documented language and work/volunteering steps per quarter | Contribute |
| Are staff relieved? | Minutes spent on documentation and searching, sampled | Influence |
| Do residents feel heard? | Short anonymous survey in their language | Contribute |

The targets written into earlier versions of this page (−30 % incidents,
−50 % relocations, −40 % mediation hours) are **hypotheses**, not results. A
pilot that finds no improvement is a valid result and will be reported as one.

## Now (to end of 2026)

Done:
- Person-centred staff navigation: Eingang, Klient\*innen, Einsatzplätze &
  Angebote, Wohnen, Zusammenleben.
- Eingang: every request a resident raised reaches everyone who may answer it,
  with a one-press "Übernehmen".
- Einsatzplätze: AI-assisted entry from a pasted advert (permit route and
  publishing stay human), one catalogue with activities, one-tap interest in
  the portal.
- Household fit notes instead of per-person problem flags; no religion or
  origin proxies in matching.
- Resident portal offered in 7 languages: German, English and French reviewed
  by speakers; Ukrainian, Russian, Arabic and Turkish complete and marked as
  machine-assisted. Farsi/Dari, Tigrinya, Albanian and Somali are in progress
  and not offered until complete.
- The client's board can be searched, every listing can say what a shift
  actually consists of (with "not known" shown as not known), and a client's
  interest is emailed to the team instead of waiting to be noticed.
- Staff accounts are claimed through personal, single-use links; the old
  invented demo world and the one-click doors were removed (2026-10-01) and
  replaced by the flagged simulated world behind `/demo` (2026-12-08).
- Anonymous surveys for client groups, answered in the portal. Staff see a
  result only once a minimum number of people have answered (5 by default,
  never fewer than 3); free-text answers are shown as written.
- Nobody signs in with a code any more: team members and clients set their
  password through a single-use claim link (2026-12-08).
- Board: clients report places they found, partner organisations post through
  their own link, clients who search alone apply directly, and both sides of a
  trial say how it went. Each listing shows what usually applies with the
  reader's permit — always with "check with your team first".
- Career profile in the portal (goals, languages, experience, CV upload, a
  generated CV), shown to the team only with the client's consent.
- Weekly digest and expiry reminders to each person's own address.
- Housing operations: transfers that finish in one step, inspections with
  external inspectors, a move-in checklist.
- Address directory, Freizeit filters, first-run tour and tandems with vetted
  volunteers.
- Marketplace: sell (own goods only, capped), swap, photos, reach, reports.
- `/demo` with one invented person per role behind an access code; invented
  data is flagged and never shown to real staff or counted.
- AI use disclosed at `/ki-datenschutz` and wherever staff meet it.
- The whole product redesigned for phone and computer, with a back office
  (`/manage`), presentations by personal link, and a one-tap switch between team
  and client in the demo (2026-12-24).
- One preset file renames and recolours the product for another organisation
  (2026-12-24).
- Impressum (`/impressum`) and privacy statement (`/datenschutz`), with the
  list of subprocessors.

Next:
- Pilot measurement tooling: baseline import, staff time sampling and
  aggregate-only reporting for the pilot.
- Human review of the portal languages most asylum seekers read — Tigrinya
  and Dari first.

## Later (2027)

- One installation serving several operators, each with its own data,
  rule book and settings — needed before a second organisation uses it.
- Hosting in Switzerland and an AI model under a data-processing agreement
  (or AI switched off) before real data is processed in regular operation.
- CSV exchange with the case-management systems operators already use.
- Aggregated indicators aligned with the Integrationsagenda Schweiz, for the
  city, canton and integration offices — never personal data.

## Engineering invariants

1. Every score is explainable; the product recommends, a person decides.
2. Functional needs only — never diagnoses, asylum-procedure details,
   religion, politics or origin.
3. No verdicts about individuals from counts; aggregates only for reporting.
4. Money is integers, balances are computed over full history, votes
   snapshot their policy.
5. Safety is never put to a vote, and safety conflicts never start at the
   bottom of the ladder.
