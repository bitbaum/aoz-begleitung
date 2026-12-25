# Handoff — AOZ Begleitung, state of work

created_date: 2026-12-08
last_modified_date: 2026-12-11
last_modified_summary: Everything is on feat/aoz-f4-portal with master #432 merged; migrations 0017-0019.

This repository is **public**. This file names roles, never real people, and
holds no secrets. Operational secrets live only on the server
(`/opt/aoz-wohnen/shared/.env`) and are never printed.

Read first, in this order: `AGENTS.md` → this file → `docs/PRODUCT-STRATEGY.md`
(the why, the backlog B1–B35+, open decisions in §9) → `README.md` →
`docs/INFRASTRUCTURE.md` (deploy and server).

---

## 1. Where things stand (2026-12-11)

**Live** at https://aoz.orangecat.ch — release `1d9dc699` (PR #432, merged
2026-12-08). It contains the permit-aware job and volunteering board, career
profiles and CVs, housing operations with inspections, community features
(directory, Freizeit, tandem), the marketplace, and the `/demo` personas over a
flagged simulated world. Migrations on the box: `0000`–`0016`.

**Simulated world on production.** It is flagged `isSimulated` and kept out
of every KPI and every real view.
- Seeded with `pnpm db:seed:simulation --yes`: 30 flats, 120 residents and
  data for every module.
- `--reset --yes` deletes simulated rows only.
- Since PR #432 offers carry the flag too: `Opportunity.isSimulated`
  (migration `0016_simulated_opportunities`). The board simulation writes
  explicit simulated offers and two client/coach response scenarios, and the
  world predicates `opportunityWorldFilter` / `opportunityIdInWorld` /
  `opportunityInWorld` (`src/lib/simulation/world.ts`) scope every board query,
  stat, proposal, edit, publication, application and found-listing draft. A
  /demo client's find becomes a simulated draft, never a real one, and nobody
  is mailed. The demo sign-in maps AccountKit's rate limit (429) to its own
  message. Details: `docs/handoffs/2026-12-08-demo-readiness.md`.

**Not live yet — branch `feat/aoz-f4-portal`** (pushed; no PR open yet). It
holds EVERYTHING that is not on `master`, with `origin/master` (`1d9dc699`)
merged in: F1 flows, F2 UI, F3 household tasks, F4 portal, the view switcher
and the integrator fixes. `feat/aoz-polish` is an ancestor of it; ship this
branch, not that one.

**Migrations.** `0015_aoz_complete` and `0016_simulated_opportunities` are on
master and applied on the box; do not edit them. This branch adds, in order
(each additive; applied together in ONE transaction, proven with PGlite on top
of `0000`–`0016`):
- `0017_f1_flows` (`ResidentLink`, `TandemMessage`, nullable intake facts),
- `0018_f3_chores` (`ChoreOccurrence`, `ChorePause`, `ChoreChange`, standing-task
  columns),
- `0019_f4_portal` (`ClientLegalContact`, `ActivityInterest`,
  `ActivityRecommendation`, staff profile fields, interests).
They were renumbered from `0016`–`0018` when master took `0016`; the snapshot
chain is `0016` → `0017` → `0018` → `0019` and each snapshot carries
`Opportunity.isSimulated`. `drizzle-kit generate` reports nothing pending.

- **F1 flows**
  - Simulated rows no longer leak into the 08:00 staff e-mail (the new
    opportunity desks in the digest are scoped to the real world too).
  - Every intake fact may be «Noch nicht bekannt», and the matcher treats
    unknown as unknown («x von y Faktoren bekannt»).
  - Unfinished moves are surfaced and can be completed
    (`/transfer-requests/complete?resident=`).
  - Couples and family links (`ResidentLink`); the matcher ranks the
    partner's flat first.
  - Tandem pair message thread.
  - Inspection notice e-mails to residents, in their language.
  - The booked inspector stays selected when rescheduling.
  - Staff see «Vorgeschlagen» until the client answers a proposal.
  - Spots are validated against their unit.
- **F2 UI**
  - One shared `FilterBar` (`src/components/lists/FilterBar.tsx`) on all
    filtered lists, with a guard test (`one-filter-bar.test.ts`).
  - Login markup and hydration fixed; `favicon.ico` added.
  - German sign-in e-mails (accountkit's bodies were English).
  - The CV PDF renders every script (Noto fonts).
  - Board cards say one thing.
  - The portal home reads by what needs the reader now (quick actions first).
  - Form errors appear in the reader's language.
  - The claim page fills in the invited address.
- **F3 household tasks**
  - Standing tasks have a structured rhythm, fair automatic turns with a stated
    reason, absences («abwesend bis») and swaps, reminders in the person's
    language, editing with a change history, names linking to profiles.
  - The engine is pure (`src/lib/chores/engine/`), ready to become a shared
    package.
- **F4 portal**
  - Navigation by life area (Zuhause, Gesundheit & Recht, Arbeit & Lernen,
    Freizeit & Leute, Anliegen, Mein Team), each with «Wer hilft» from
    `CareAssignment`, mapped in one config; at most 5 tab-bar items.
  - One Agenda (house events and Zurich activities, «Im Haus / In Zürich»).
  - Profiles for apartment, housemates and staff, only as far as the owner's
    visibility allows; client-kept legal contacts.
  - Freizeit from official feeds and a KulturLegi card (daily cron,
    deterministic parsing, no background AI); staff recommend an activity.
  - Rules-based «Für Sie passend» with reasons (`src/lib/match/`), client
    interests, and a weekly «Diese Woche für Sie» e-mail with opt-out.
  - «AI where it pays» in `docs/PRODUCT-STRATEGY.md`, backlog rows B36–B46.
- **View switcher** for staff and portal chrome (`ViewSwitcher`).
- **Integrator fixes**
  - Preferences no longer store invented "neutral" answers.
  - A linked person who has left is no longer offered as a co-mover.
  - `/transfer-requests` uses `FilterBar`.
  - Tasks without a rhythm plan nothing and say «Rhythmus festlegen».

**Merge with master (#432), how it was reconciled.** Conflicts and decisions:
- Migrations renumbered (above); snapshots rebuilt on master's `0016`.
- `submitFoundListing`: master's rule wins (the find inherits the client's
  world), so the earlier «this is the demo» redirect and its message
  `board.foundErrorDemo` are gone.
- `ApplicantPipeline` takes both `staffStage` (this branch) and
  `ClientThreadState` (master).
- `world.ts` keeps `assertSpotsOfUnit` and master's opportunity predicates.
- Portal home: quick actions stay at the top (same on both sides); master's
  messages/opportunities shortcuts are kept.
- Simulation registry: board (master's explicit simulated offers), career,
  housing-ops, community, marketplace and chores all stay registered.
- `ViewSwitcher`'s colleague search is allow-listed in `one-filter-bar.test.ts`
  (it picks whom to view as; it filters no list).

---

## 2. What to do next, in order

1. **F5 — one matching engine for everything.** Apply `src/lib/match/` to:
   - jobs and volunteering (the permit eligibility from
     `src/lib/config/work-permits.ts` is a hard filter; then career goals,
     skills, languages, German level, hours, area);
   - tandem pairing;
   - housemate compatibility, moved onto the same contract while keeping
     `src/lib/compatibility` weights and every existing test;
   - a profile-completeness nudge that says what each answer unlocks;
   - «Für Sie passend» with reasons on the board and portal home.

   Rules, not AI: free to run and explainable. Do it on the same branch.
   Any schema change needs ONE more additive migration (`0020_…`):
   `DATABASE_URL=postgres://x:y@localhost:5432/none npx drizzle-kit generate --name <name>`;
   it must not use a newly added enum value in the same migration (the server
   applies all pending migrations in ONE transaction), so use `::text` in
   CHECKs. Never edit an applied migration.
2. **Verify the merged branch** (from the worktree root):
   - `pnpm run verify` (format, lint, typecheck, ALL tests) must be green.
     Fix timing-sensitive tests with real budgets, never skips.
   - `pnpm run build` once (it catches route conflicts, server/client
     boundaries and font file tracing that verify cannot).
   - Commit, make sure `git status` is clean, then `record-verify <worktree>`.
     It leaves a receipt so the forge accepts the same tree in seconds. It
     detects the `master` default branch since forge-ops #43.
3. **Ship**:
   - Open ONE PR from `feat/aoz-f4-portal` to `master` on GitHub
     (`bitbaum/aoz-begleitung`). The forge merge bridge (Gitea) verifies via
     the receipt and merges.
   - Deploy is automatic. Confirm the server serves the merge commit (the
     release directory name ends with its short sha) and that
     `https://aoz.orangecat.ch/api/health` returns `ok`.
   - The migrations apply during deploy.
4. **After deploy, on the server:**
   - Re-run the demo data: `gh workflow run demo-data.yml` (it is
     `pnpm db:seed:simulation --yes` on the server). It is idempotent and adds chores
     rhythms and the new data to the simulated world.
   - Do NOT call the cron route to test it: it sends real e-mails.
5. **Walk it through in a real browser at 390px and 1280px**, as staff and as
   a resident. Fix what is ugly or confusing in the same branch before
   calling it done. Checklist in §4.

**One PR, one deploy.** The forge is small, and every PR costs a full
verification run plus a build on the server. Keep every follow-up on the same
branch until it ships.

---

## 3. Waiting on the owner (do not invent these)

- **`DEMO_ACCESS_CODE`** in `/opt/aoz-wohnen/shared/.env`. Until it is set,
  `/demo` returns 404 and everything else works. The owner chooses the value,
  then restarts `aoz-wohnen-app`. Never commit or print it.
- **The real address** of unit `AD-2026` (currently «Adresse folgt»). Edit it
  under Wohnen → Unterkünfte.
- **Open decisions** in `docs/PRODUCT-STRATEGY.md` §9, including:
  - whether a full partner flat should still rank first;
  - showing contact details to clients who search on their own;
  - the shared tasks package (needs an explicit yes before a new package is
    created).

---

## 4. Browser walkthrough checklist (real data, done as the owner's admin)

Real records already set up on 2026-12-08:
- A resident whose transfer was stranded since September is now placed in
  new unit `AD-2026`, together with a newly created partner.
- The partner's intake was entered with the AI helper. Four facts were forced
  by the old form (sleep, social style, smoking, mobility): reset them to
  «Noch nicht bekannt» after F1 deploys, and link the two as partners.
- A move-out inspection for the old room in flat `WIT-458` is booked
  (10.12.2026, 10:00–11:00) with a clearly labelled TEST inspector account.
  The flat's residents see the visit card in their portal.
- GEP (AOZ «Gemeinnützige Einsatzplätze») is published on the board from
  aoz.ch. A test listing that was visible to clients is archived.

Check after the next deploy:
- [ ] Intake: a new person with only a name saves; the matcher says how many
      factors are known.
- [ ] The partner link shows on both pages; the matcher says «zieht zusammen mit …».
- [ ] Household tasks in `WIT-458`: set a rhythm on the two existing tasks;
      turns appear with reasons; set an «abwesend bis» for a person who is
      never there; the reminder text is in the reader's language.
- [ ] CV: generate a PDF containing Cyrillic and Arabic text on the live
      server (the font tracing is untested in production).
- [ ] FilterBar on the portal board, marketplace, Freizeit, directory, and on
      staff residents and incidents: phone width, keyboard, clear-all.
- [ ] Sign-in e-mail is fully German. No console errors on `/login`.
- [ ] `/demo` personas, once the code is set: a job coach sees no housing, an
      inspector sees only their inspections, a volunteer sees only their
      tandem, the admin sees everything; real and simulated never mix.
- [ ] After F4: the life-area menu, «Wer hilft», the Gesundheit & Recht page,
      the Agenda, and profile visibility respected.

---

## 5. Rules that matter here (enforced by tests — keep them green)

- **Minimum data, no verdicts about people.** No religion or origin in
  matching; client-kept facts (insurance, health and legal contacts, permits)
  are never an input to a decision and are unreadable by analytics,
  compatibility and export.
- **Real vs simulated never mix.** `src/lib/simulation/world.ts` is applied
  on every surface, guarded by `world-guard.test.ts`. Simulated people never
  get e-mail.
- **Portal text only through i18n**, in all offered languages (de, en, fr,
  uk, ru, ar, tr; uk and ru contain no Latin letters), guarded by
  `portal-german-leak.test.ts`. The staff side is German. Machine-assisted
  languages are marked as such in the picker; none is singled out.
- **AI only when a person clicks**, and it is disclosed
  (`ai-disclosure.test.ts`, `/ki-datenschutz`). No background job spends AI.
  Matching, turns, eligibility labels and imports are rules.
- **The product never makes a legal claim about a person's right to work.**
  Eligibility is a label plus "ask your team first".
- **Shared packages first** (`@bitbaum/*`: listkit, searchkit, whenkit,
  chatkit, mail-kit, ai-kit, accountkit, threadkit). Fix a package gap
  upstream, not here.
- **Design tokens only** in `src/app/globals.css`.
- **Migrations are additive.** A DROP blocks every later deploy.

---

## 6. Useful facts

- Node 24 (`.nvmrc`), pnpm 11.25.0. `pnpm run verify` is exactly what CI runs.
- Accounts: email + password, sign-in link, passkey, Google. Login codes are
  retired. People claim existing profiles through single-use claim links
  (staff page → «Übernahme-Link»).
- The daily cron runs at 08:00 UTC on the server
  (`appcron-aoz-wohnen-notifications.timer`). New reminder steps go inside
  the existing route; there is no new timer.
- Stale local worktrees from merged streams (`s1…s6`, `f1…f3`,
  `aoz-complete`, `product-strategy`) can be removed once `feat/aoz-f4-portal`
  ships. Their branches are fully contained in it.
