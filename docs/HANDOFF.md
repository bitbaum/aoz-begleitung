# Handoff — AOZ Begleitung, state of work

created_date: 2026-12-08
last_modified_date: 2026-12-08
last_modified_summary: First handoff, written so any coding agent (Codex, Claude, another) can continue without the previous session's context.

This repository is **public**. This file names roles, never real people, and
holds no secrets. Operational secrets live only on the server
(`/opt/aoz-wohnen/shared/.env`) and are never printed.

Read first, in this order: `AGENTS.md` → this file → `docs/PRODUCT-STRATEGY.md`
(the why, the backlog B1–B35+, open decisions in §9) → `README.md` →
`docs/INFRASTRUCTURE.md` (deploy and server).

---

## 1. Where things stand (2026-12-08)

**Live** at https://aoz.orangecat.ch — release `5145dac2` (PR #431, merged
2026-12-08). It contains:
- the permit-aware job and volunteering board,
- career profiles and CVs,
- housing operations with inspections,
- community features (directory, Freizeit, tandem),
- the `/demo` personas over a flagged simulated world,
- the marketplace.

**Simulated world on production.** It is flagged `isSimulated` and kept out
of every KPI and every real view.
- Seeded with `pnpm db:seed:simulation --yes`: 30 flats, 120 residents and
  data for every module.
- `--reset --yes` deletes simulated rows only.

**Not live yet — branch `feat/aoz-polish`** (pushed; no PR open yet). Three
merged streams plus fixes, migrations `0016_f1_flows.sql` and
`0017_f3_chores.sql` (both additive, proven to apply in one transaction).

- **F1 flows**
  - Simulated rows no longer leak into the 08:00 staff e-mail.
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
  - One shared `FilterBar` (`src/components/lists/FilterBar.tsx`) on all 16
    filtered lists, with a guard test (`one-filter-bar.test.ts`).
  - Login markup and hydration fixed; `favicon.ico` added.
  - German sign-in e-mails (accountkit's bodies were English).
  - The CV PDF renders every script (Noto fonts).
  - Board cards say one thing.
  - The portal home reads by what needs the reader now.
  - Form errors appear in the reader's language.
  - The claim page fills in the invited address.
- **F3 household tasks**
  - Standing tasks have a structured rhythm.
  - Fair automatic turns with a stated reason.
  - Absences («abwesend bis») and swaps.
  - Reminders in the person's language.
  - Editing with a change history.
  - Names link to profiles.
  - The engine is pure (`src/lib/chores/engine/`), ready to become a shared
    package.
- **Integrator fixes**
  - Preferences no longer store invented "neutral" answers.
  - A linked person who has left is no longer offered as a co-mover.
  - `/transfer-requests` uses `FilterBar`.
  - Tasks without a rhythm plan nothing and say «Rhythmus festlegen».

**In progress — branch `feat/aoz-f4-portal`** (worktree
`.claude/worktrees/f4-portal`, branched from `feat/aoz-polish` @ `1eb1477a`).
If it is unfinished when you arrive, read its `git log` and diff and continue
it. Scope:
1. **Portal navigation by life area**, each area showing «Wer hilft» (who
   helps) from `CareAssignment`, mapped in one config:

   | Area | What it holds |
   |---|---|
   | Zuhause | flat, housemates, household tasks, costs, rules, moving |
   | Gesundheit & Recht (new) | insurance, health contacts, legal/case contacts, permit dates, important addresses |
   | Arbeit & Lernen | jobs, internships, volunteering, courses, career |
   | Freizeit & Leute | one Agenda, marketplace, tandem |
   | Anliegen | report something, my reports, complaint to AOZ (renamed so the difference from «Melden» is obvious) |
   | Mein Team | assigned staff, messages |

   - The Agenda is house events and Zurich activities in one list, with an
     «Im Haus / In Zürich» filter; it replaces separate Events and Activities.
   - Tab bar on phones: at most 5 items.
2. **Profiles**, each shown only as far as its owner's visibility setting
   allows:
   - the apartment;
   - housemates;
   - staff (one-tap message).
3. **Freizeit from real sources.** The curated sources from the AOZ Freizeit
   page, with a KulturLegi card. Import runs only from official feeds, from
   the existing daily cron, with deterministic parsing and NO background AI.
   Sources without a feed: paste a link and the AI fills the draft when a
   person clicks. Staff can recommend an activity to a resident.
4. **Activity matching.** A pure, reusable engine (`src/lib/match/`) with
   explainable reasons and no AI, plus a weekly «Diese Woche für Sie» e-mail
   with opt-out.
5. **«AI where it pays»** section in the strategy doc.

---

## 2. What to do next, in order

1. **Finish F4** (above).
   - Commit in its worktree.
   - Merge `feat/aoz-f4-portal` into `feat/aoz-polish`.
   - Generate ONE migration for any F4 schema change:
     `DATABASE_URL=postgres://x:y@localhost:5432/none npx drizzle-kit generate --name f4_portal`.
     - It must be additive.
     - It must not use a newly added enum value in the same migration: the
       server applies all pending migrations in ONE transaction, so use
       `::text` in CHECKs.
2. **F5 — one matching engine for everything.** Apply `src/lib/match/` to:
   - jobs and volunteering (the permit eligibility from
     `src/lib/config/work-permits.ts` is a hard filter; then career goals,
     skills, languages, German level, hours, area);
   - tandem pairing;
   - housemate compatibility, moved onto the same contract while keeping
     `src/lib/compatibility` weights and every existing test;
   - a profile-completeness nudge that says what each answer unlocks;
   - «Für Sie passend» with reasons on the board and portal home.

   Rules, not AI: free to run and explainable. Do it on the same branch.
3. **Verify the merged branch** (from the worktree root):
   - `pnpm run verify` (format, lint, typecheck, ALL tests) must be green.
     Fix timing-sensitive tests with real budgets, never skips.
   - `pnpm run build` once (it catches route conflicts, server/client
     boundaries and font file tracing that verify cannot).
   - Commit, make sure `git status` is clean, then `record-verify <worktree>`.
     It leaves a receipt so the forge accepts the same tree in seconds. It
     detects the `master` default branch since forge-ops #43.
4. **Ship**:
   - Open ONE PR from `feat/aoz-polish` to `master` on GitHub
     (`bitbaum/aoz-begleitung`). The forge merge bridge (Gitea) verifies via
     the receipt and merges.
   - Deploy is automatic. Confirm the server serves the merge commit (the
     release directory name ends with its short sha) and that
     `https://aoz.orangecat.ch/api/health` returns `ok`.
   - The migrations apply during deploy.
5. **After deploy, on the server:**
   - Re-run `pnpm db:seed:simulation --yes`. It is idempotent and adds chores
     rhythms and the new data to the simulated world.
   - Do NOT call the cron route to test it: it sends real e-mails.
6. **Walk it through in a real browser at 390px and 1280px**, as staff and as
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
  `aoz-complete`, `product-strategy`) can be removed once `feat/aoz-polish`
  ships. Their branches are fully contained in it.
