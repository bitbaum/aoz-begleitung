# Handoff — F4 portal stream

created_date: 2026-12-08
last_modified_date: 2026-12-08
last_modified_summary: Steps 1–9 done.

Branch `feat/aoz-f4-portal`, based on `feat/aoz-polish` @ `1eb1477a`.
The overall handoff is `docs/HANDOFF.md` on `feat/aoz-polish`; this file
covers only this stream. Public repo: roles, never names.

## Done

### Step 1 — navigation by life area

- `src/lib/config/navigation.ts`: portal nav grouped by life area —
  living (Zuhause), health (Gesundheit & Recht), integration (Arbeit &
  Lernen), community (Freizeit & Leute), concerns (Anliegen), team (Mein
  Team), account. One tab set for every brand: Übersicht, Zuhause (group
  tab, `tabShowsGroup`), Einsatzplätze, Melden, plus Mehr. `hint` lines on
  «Etwas melden» / «Beschwerde an AOZ». `portalGroupOf()` gives a path's
  life area (for «Wer hilft», step 2).
- `src/lib/utils/portal-nav.ts`: `portalTabMessageKey`, `isPortalTabActive`,
  `portalNavHintKey`; `PortalTabBar.tsx` / `PortalSidebar.tsx` render them.
- `/portal/apartment` is a real page (name editor, address, rooms, rules
  summary via `PortalHousingCard`; next announced visit; who lives here →
  profiles; household links). `/portal/roommates` lists housemates → their
  profile (`components/portal/PortalHousemateList.tsx`, shared by both).
- `/portal/team`: care team (`CareTeamCard`), appointments, «Nachricht
  schreiben» → messages.
- `/portal/agenda`: one page, one FilterBar with a `where` facet (Alle / Im
  Haus / In Zürich) plus the activity filters; house events and activities
  are still two sections (`components/portal/agenda/HouseEvents.tsx`,
  `CityActivities.tsx`, moved from the old pages). `/portal/events` and
  `/portal/activities` redirect there via `agendaHref()` in
  `src/lib/config/agenda.ts` (filters kept; `__tests__/agenda.test.ts`).
  Links from learning, opportunities and the overview card point at the
  agenda; actions revalidate `/portal/agenda`.
- Tests updated: portal-nav-reachable (sidebar order), PortalTabBar,
  PortalSidebar.

### Step 2 — «Wer hilft» per life area

- `src/lib/config/who-helps.ts`: `WHO_HELPS` maps each life area to helper
  sources (care seats, plus the flat's LIEGENSCHAFTEN staff via StaffUnit
  for living); `helpersFor()` dedupes a person holding two seats;
  `allHelpers()` = possible addressees. Tests: `__tests__/who-helps.test.ts`.
- `src/lib/portal/who-helps.ts` `loadMyHelpers()`: the reader's own care team
  and own flat only.
- `src/components/portal/PortalWhoHelps.tsx`: the card, each helper with
  «Schreiben» → `/portal/messages?an=<staffId>`. Rendered on apartment
  (living), unterlagen (health), opportunities (integration), agenda
  (community), report (concerns) and team (team; replaces CareTeamCard there).
- `MessageThreadView` has `initialBody`; the messages page prefills
  «An <Name>: » only when `an` is someone on the reader's own team (any other
  id is ignored, so the parameter cannot reveal a staff name).

### Step 3 — Gesundheit & Recht: legal contacts

- New client-kept table `ClientLegalContact` (`src/lib/db/schema.ts`, after
  ClientHealthContact; relations in `src/lib/db/relations.ts`): name,
  organisation, role, phone, email, note, status/reviewedBy/reviewedAt/
  staffNote, directoryEntryId. No field for the case, by design.
- Follows every health-contact path: kind `LEGAL_CONTACT` in
  `client-facts/policy.ts` (readers HOUSING + SOCIAL), `legalContactInputSchema`
  and the review kind enum (`validation/client-facts.ts`), `saveLegalContact`
  + delete + review (`actions/client-facts.ts`, audit entity
  `CLIENT_LEGAL_CONTACT`), the approvals queue (`client-facts/queue.ts`), the
  dossier (`client-facts/dossier.ts`, `components/residents/ClientFactsCard.tsx`),
  the portal board (`LegalContactsSection` in `ClientFactsBoard.tsx`,
  `/portal/unterlagen`), directory pick from LEGAL_AID (`LEGAL_CONTACT_KINDS`,
  `directory/entries.ts`).
- Guards: `clientLegalContact` in FACT_TABLES
  (`never-an-input-to-a-decision.test.ts`), tandem-role forbidden tables,
  renewals never carry it, policy test (Jobcoach cannot read it).

### Step 4 — Agenda as one chronological list

- `src/lib/agenda/timeline.ts` (pure, tested in `__tests__/timeline.test.ts`):
  upcoming house events and activities dated from today on, interleaved by
  time (house first on a tie); undated or already-running activities go to
  «Regelmässig & laufend». `zurichDayKey` puts one heading per Zurich day.
- `/portal/agenda` renders that list (day headings, «Im Haus» / «In Zürich»
  eyebrow per entry), then «Regelmässig», then past house events; the
  FilterBar keeps the `where` facet plus the activity filters.
  `components/portal/agenda/HouseEvents.tsx` now exports `HouseEventCard`
  (RSVP, cancel) and `HouseEventCreate`; `CityActivities.tsx` exports
  `ActivityCard` and `ActivitySuggest`.
- «Ich komme» / «Interesse» on activities: new table `ActivityInterest`
  (`schema-community.ts`, relations at the end of `relations.ts`), action
  `setActivityInterest` (`lib/actions/activity-interest.ts`; pressing your
  own answer again withdraws it; published activities only), read model
  `lib/agenda/interest.ts` (own answers + GOING count within the reader's
  world, never names).

### Step 5 — Profiles

- Apartment profile: `/portal/apartment` from step 1 (name, address, rooms,
  rules summary, residents → profiles, household links, next announced visit).
- Visibility relabelled Niemand / Meine Mitbewohner*innen / Alle in meiner
  Unterkunft (dictionaries + `constants/labels/portal.ts`). `canSeeProfile`
  (`lib/privacy/profile-visibility.ts`) takes `sharesBuilding`; RESIDENTS now
  means same building, not every client (narrower). `lib/privacy/resident-relation.ts`
  `residentRelation()` computes flat/building (same non-empty `buildingCode`,
  never across worlds) for the photo route and the profile page; route tests
  in `api/portal/__tests__/profile.test.ts` mock it.
- Housemate profile `/portal/roommates/[id]`: flatmates always open (name,
  turns), bio + photo follow the setting; neighbours from the same building
  open only if their setting reaches the building; career headline + skills
  only with the new `CareerProfile.shareWithHousemates` (default off; toggle
  in `CareerProfileForm`, saved via `config/career.ts` schema + career API).
  `personHref()` in `PersonLink.tsx` is the one name → profile rule
  (`PortalHousemateList` uses it).
- Staff profile: `User.bio`, `languages text[]`, `reachability`; edited on
  the staff member's own `/konto` (`components/auth/StaffProfileForm.tsx`,
  `lib/actions/staff-profile.ts` — refused in a borrowed view, audited as
  STAFF_USER; German copy in `constants/labels/staff-profile.ts`). Clients see
  it at `/portal/team/[staffId]` — only for someone on their own team (else
  404); helper names in «Wer hilft» link there.

### Step 6 — Freizeit sources and KulturLegi

- `src/lib/config/freizeit-sources.ts`: the sources (MAPS Züri Agenda, Zürich
  unbezahlbar, Localcities, GZ, PBZ, Sportamt, Deutschkurse, OJA, AOZ Tandem)
  with homepage URL, topic and the feed finding; `KULTURLEGI`. Homepages only
  — deep links were not verified; check them before the pilot.
- Portal: `components/portal/agenda/FreizeitDiscover.tsx` on `/portal/agenda`
  (city or all): a prominent KulturLegi card, then «Mehr entdecken» cards with
  one line per source in the reader's language (`freizeit.*` keys, 11 locales).
- Staff: `/activities/sources` (German, `activities:read`), linked from the
  activities page header («Freizeit-Quellen»).
- Not done (optional): sources as DirectoryEntry rows. No per-source
  auto-publish setting: there are no adapters to publish from.

### Step 7 — Matching and weekly Freizeit mail

- Pure engine `src/lib/match/engine.ts`: weighted factors, unknown drops out
  of numerator and denominator (never a minus), a reason key per factor at
  value ≥ 0.7, candidates without a reason are not suggested. No DB/Next
  imports (pinned in `match/__tests__/engine.test.ts`).
- Adapter `src/lib/match/activities.ts`: interest (Resident.interests vs
  category), language (profile languages vs offer languages), cost, soon
  (≤ 7 days), house (house events). `lib/agenda/suggest.ts`
  `suggestForClient()` maps activities + house events and ranks them.
- `Resident.interests text[]` (ticked by the client in «Was machen Sie
  gerne?» on the agenda, `lib/actions/interests.ts`; only to suggest TO them).
- Agenda: «Für Sie passend, weil …» (`components/portal/agenda/ForYou.tsx`),
  top 3, only on the unfiltered agenda.
- Weekly mail `src/lib/notifications/freizeit-digest.ts`: list `freizeit` in
  `NOTIFICATION_LISTS`, `isDigestDay` + `reminderLocale`, isolated block in
  `api/cron/notifications/route.ts`; max 5, never empty, real placed clients
  only (no simulated/placeholder), once per ISO week via `deliverPersonal`.
  Tests: `notifications/__tests__/freizeit-digest.test.ts`.
- Fixtures for `Resident` gained `interests: []` (compatibility tests).

### Step 8 — Staff recommend an activity

- New table `ActivityRecommendation` (`schema-community.ts`; relations at the
  end of `relations.ts`): residentId, activityId (unique pair),
  recommendedById (User, set null on delete).
- Staff: «Aktivität empfehlen» card on the dossier's Integration tab
  (`components/residents/RecommendActivityCard.tsx`, gated by
  `activities:read`); actions `recommendActivity` / `withdrawRecommendation`
  in `lib/actions/activity-recommendations.ts` (resident in viewer's world,
  published activities only, audited as ACTIVITY_RECOMMENDATION).
- Client: «Empfohlen von <Name>» chip on the agenda's `ActivityCard`
  (`myRecommendations()` in `lib/agenda/interest.ts`); a recommendation is
  the strongest match factor (`match.reason.recommended`), so it leads
  «Für Sie passend» and the weekly Freizeit mail.

### Step 9 — «AI where it pays»

- `docs/PRODUCT-STRATEGY.md` §6.1: where AI pays in the F4 portal (activity
  from a pasted link, offers in the reader's language — both user-invoked and
  reviewed) and where it does not (matching, the weekly mail, feeds,
  client-kept facts). Backlog rows B36–B46 (built F4 features; open: ask GZ /
  AOZ for feed access, on-demand activity translation, sources as directory
  rows).

### Done: view switcher

One `ViewSwitcher` (`src/components/layout/ViewSwitcher.tsx`) in the staff user
menu, the mobile drawer (`MobileNav`) and the portal account menu
(`PortalNav`). It replaces the old single «Zum Portal» item and
`nav.switchToAdmin`. What shows is one pure server-side answer,
`viewSwitcherAccess` (`src/lib/auth/view-switcher.ts`), passed down as `viewAccess`.

- **Meine Ansichten** (Verwaltung / Mein Bereich, current marked
  `aria-current`): only for an account holding BOTH a staff and a client
  session. Plain links, no re-login. Portal strings: `nav.views`,
  `nav.viewStaff`, `nav.viewCurrent` in all 11 dictionaries (the portal name
  reuses `portal.title`).
- **Ansicht als Kollege**: gated by the same rule as POST
  `/api/auth/impersonate` (`users:manage`), so Jobcoach and other care roles
  never see it and a /demo persona (denied that permission) never lists real
  people. Loaded lazily from the new `GET /api/auth/impersonate`
  (`selectViewableColleagues`: active, same world as the caller, not the
  caller, no volunteers), grouped by role, empty roles disabled «niemand
  erfasst», search from 9 people. Start/stop calls live in
  `src/lib/auth/impersonation-client.ts`, shared with the banner and the
  team-roster `ViewAsButton` (kept).
- **Zurück zu meiner Ansicht**: in the switcher and the banner. The banner is
  now a fixed bottom bar on phones (the fixed top bar used to cover it; the
  admin layout adds a spacer) and the usual strip from `md` up, 44px button.
- **Demo-Personen** → `/demo` for system admins when `demoEnabled()`; the code
  is never sent to the client.
- Tests: `src/lib/auth/__tests__/view-switcher.test.ts`,
  `src/components/layout/__tests__/ViewSwitcher.test.tsx`,
  `MobileNavAndUserMenu.test.tsx`.

Gaps (deliberately not invented):
- **«Als Klient*in ansehen» is not built.** Impersonation only borrows STAFF
  sessions (`user` rows, read-only at the proxy). A resident view would need a
  borrowed resident session plus the same read-only proxy rule for the portal
  cookie; until then the demo persona (/demo) is the way to see the portal.
- **Volunteers (TANDEM) are not listed**: their area is `/freiwillig`, which has
  no borrowed-view banner, so the opener would be stranded.
- The portal switcher has only «Meine Ansichten»; colleague views are opened
  from the staff chrome.

## Next steps

All nine steps are done. Left for the integrator / a next stream:

- Generate ONE drizzle migration for the schema changes below after merging
  into `feat/aoz-polish`.
- Run the full suite and `record-verify`; walk the portal on a 390px phone
  (agenda, team, apartment, unterlagen) and the dossier's Integration tab.
- Verify the Freizeit source URLs (homepages only were set).
- Open backlog: B44–B46 in `docs/PRODUCT-STRATEGY.md`.

Schema changes MADE so far (no migration generated):
- New table `ClientLegalContact` (step 3), with its relations.
- New table `ActivityInterest` (step 4, `schema-community.ts`): residentId,
  activityId, status GOING|INTERESTED (check constraint), unique per pair.
- User: `bio`, `languages text[]` (default empty), `reachability` (step 5).
- CareerProfile: `shareWithHousemates boolean default false` (step 5).
- Resident: `interests text[] not null default '{}'` (step 7).
- New table `ActivityRecommendation` (step 8, `schema-community.ts`).

Planned schema (all additive; do not generate a migration here — the
integrator generates one after merging into `feat/aoz-polish`):
- Activity: `sourceId`, `externalId` (unique pair), `audiences text[]`
- A per-source auto-publish setting only once a source has a feed and an
  adapter (none today).

## Feed research (checked against the live sites, 2026-12-08)

None of the 11 sources on the AOZ Freizeit page publishes an official feed of
dated events, so build NO import adapters for now. Staff, or residents via
«suggest an activity», paste a link and the user-invoked AI fill drafts the
activity.

| Source | Finding |
|---|---|
| Localcities | HTML only |
| Stadt Zürich sport | Static HTML; the zuerich.com open-data API blocks automated clients (not verified) |
| PBZ | Unadvertised RSS `pbz.ch/feed/?post_type=event`, but without event dates |
| GZ | `/wp-json/gz/v1/angebote` needs an API key: ask GZ |
| Zürich unbezahlbar | No feed |
| Deutschkurs-Datenbank | POST search. The open-data GeoJSON lists subsidised venues (CC0, `poi_id`), not dated events |
| Sportamt kids | Static HTML |
| OJA | Programmes are PDFs |
| MAPS Agenda | `/api/events` returns 403 and robots.txt returns 500, so treat it as disallowed. It is AOZ's own product: ask AOZ for access |
| KulturLegi | Only an internal, undocumented JSON for all of Switzerland, with no region field |
| AOZ Tandem | Calendly, no feed |

Worth asking the owner to request: GZ API key; MAPS Agenda access (AOZ).

## Rules

Same as `docs/HANDOFF.md` §5 on `feat/aoz-polish`. In particular:
- All 11 locales must be complete, or the language stops being offered
  (`i18n.test.ts`).
- uk and ru may contain no Latin letters; exceptions go in `IDENTIFIER_KEYS`
  in `script.test.ts`.
