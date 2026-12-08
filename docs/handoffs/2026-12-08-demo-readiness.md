Last verified: 2026-12-08

# AOZ demonstration readiness

AOZ is the active application, after the user's explicit priority change.
Prepare both a presenter walkthrough and independent role access. Public
material uses roles, never actual staff names. No invitations have been sent.

## Design brief

Who: a client on a phone trying to contact the right person or finish one task;
a staff member opening their own day's work; colleagues trying the demo.
Feeling: calm.
Direction: house, preserving AOZ's semantic palette and existing controls.
Hero: the next useful action, reachable without scrolling past a large mood
survey or a housing summary.
Leave out: decorative dashboards, invented savings, duplicated navigation,
real-person impersonation and fabricated real jobs.

## Starting evidence

Fetched master 5145dac2 already includes the gated simulated world and all
requested staff personas. Worktree /home/g/dev/aoz-begleitung-wt/demo-readiness,
branch feat/demo-readiness. The local master checkout was stale; do not base
this work on it. Live /demo returns 200 and all nine existing personas exist.

Read-only browser audits entered Jobcoach, volunteering, social work,
accommodation, admin and client with the existing demo gate. Logs and screenshots
under /tmp/aoz-demo-*. No key/cookie was printed or written to a file.
The client home is excessively long before basic contact/actions. The coordinator
queue is empty because board simulation deliberately wrote no offers.
The admin card promises settings access which the demo correctly withholds.

Repeated role switching hit another boundary: the demo advertises 40 sign-ins
per 15 minutes but AccountKit's shared credential bucket permits 10. The sign-in
adapter maps every non-200 result to a missing-persona error. Fix 429 mapping
here; any configurable shared limiter change belongs in AccountKit upstream.
Do not bypass the limiter, forge client IPs or call a weaker auth path.

## Current changes (unfinished, not deployed)

- Opportunity.isSimulated, default false; generated migration 0016.
- Shared world predicates for offers/application ids; scoped board queries,
  stats, proposals, edits, publication, applications and found-listing drafts.
- Explicit simulated offers and two client/coach response scenarios; verified
  simulated parent records before insertion. No contacts or employer emails.
- Scoped reset, retaining a simulated offer if a real client references it.
- Admin persona description corrected; auth adapter 429 now reports rate.
- Initial affected suite: 97/98 passed; old no-listing-reset assertion updated
  to the new explicitly scoped contract. Database execution plus reset checks:
  31 passed after that update. Latest query/claim edits still need rerun.
- Typecheck passed before the last edits. Full verify/build/browser acceptance
  remain required. No production data or migration has been changed.

## Local acceptance work

Isolated local Postgres database `aoz_demo_codex_20261208_test` was created for
this session, migrated through 0016 and seeded. It is NOT production. Preview
is loopback-only on port 3323, with synthetic credentials and provider/mail keys
removed. Resource ownership: `/tmp/aoz-demo-local-resources.json`. Stop only this
preview and drop only this database before ending the experiment.

Six-role read-only local home audit passed. The 390px client home has no
horizontal overflow; screenshot `/tmp/aoz-local-client-390.png` was inspected.
A client accepted the jobcoach proposal; the coordinator claimed the volunteer
interest and the review queue showed its new owner. The missing client-decision
chip in the review queue is now reused from the listing pipeline. The repair round trip passed: client submission → housing completion → client
reads the resolution. A social appointment request was accepted; the staff
workspace now also displays the reply it sent. The final client read-back is
still being checked. Browser-driver selectors
were corrected where they waited for a hidden input or selected multiple forms;
those harness failures are not product failures.

Focused tests: 50 board/article checks, 42 client/thread checks, then 45 latest
sign-in/board/client guards passed. Full verification and production build are
still pending. The new German adoption article uses the existing bip-kit renderer
and per-post language metadata; English engineering posts retain English.

## Article and presentation

Use PRODUCT-STRATEGY.md as the claims source and update it with actual journey
evidence; potential benefits stay hypotheses until measured in a pilot.
AOZ already renders articles with bip-kit. The current package register is
2026-11-15; attempting its producer returned no repositories from GitHub GraphQL,
so it did not establish a new complete inventory.

fleet/SHARED.md also owns deckkit, an existing OrangeCat workspace package
(packages/deckkit, 0.1.0, source exports). Read its README before authoring.
It provides DeckPresenter, slide links, notes and print-to-text PDF. There is
no need to invent another HTML presentation engine or create a repository.
Evig public/presentations/aoz-wohnen is an older housing-only hand-coded deck.
Heidi has pitch/paper configuration. Article/deck content and an actual supported
package delivery path remain to be completed; do not copy the engine.

## Remaining acceptance

1. Complete read/write world isolation and no-real-mail regression checks;
   review all board entry points (including partner paths and legacy threads).
2. Move persistent client actions into the first screen, scope the empty-household
   claim, improve role walkthroughs and test core client/staff round trips.
3. Resolve the shared demo-rate limit through AccountKit's verified release path.
4. Publish benefits article and presentation based on exercised workflows, with
   a clear next step to try the appropriate role and an honest pilot proposal.
5. Frozen verify receipt, production build, phone/desktop light/dark browser
   evidence, Forge merge, serving SHA, health and changed journeys live.

## Preserved earlier work

Heidi PR #510 merged to 430f2d3 and is live at fragheidi.ch. Exact-tree full gate:
3950 tests passed; serving symlink and health verified; 390px received message →
local clarification → complete German reply exercised with the original project
link and future form action preserved. UI umlauts render correctly; the browser
protocol log encodes some characters oddly. The received-message model still
added “attached” to “form”: a residual faithfulness issue, not a claimed guarantee.

Shared connection groundwork: ai-kit PR #121/tag v1.38.0, ChatKit PR #120/tag
v0.51.0 merged. AccountKit PR #102 merged to ecb8d8d, proposed 0.36.0, full gate
and browser checks passed. npm publication remains held (official dispatch 403;
local npm unauthorized; two normal web-logins did not complete). No central
gateway, new sharing grant, consumer upgrade or pricing change is live.
The wider queue is preserved in Loki feat/connected-ai, with an unfinished
checkpoint patch /tmp/connected-ai-ready/loki-checkpoint-unfinished.patch.

## Final review follow-up

The first full verification candidate 7581ddd3 was stopped during Vitest (exit
143, no receipt) after review found a seed id collision case. It was not a green
full gate. The seed now checks existing listing ownership, inserts transactionally
and rechecks stored worlds before attaching applications. The collision guard
test passes. The complete seed reran successfully on the isolated local database
without resetting it. Infrastructure prose was corrected against the live
symlink, runtime flags, PostgreSQL version and fleet deployment instructions.

Evig content work is isolated on feat/aoz-demonstration under
/home/g/dev/evig-wt/aoz-demonstration. Nine content slides replace unsupported
older claims; no engine was copied. Desktop/390px slides fit without overflow;
release verification and publishing remain pending.
