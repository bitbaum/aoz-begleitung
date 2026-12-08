# Handoff — F4 portal stream

created_date: 2026-12-08
last_modified_date: 2026-12-08
last_modified_summary: Steps 1–3 done.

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

## Next steps, in order

4. Agenda: the page, `where` facet and redirects exist (step 1). Left: HouseEvent (in my house) and published Activity (in Zurich) in one
   chronological list. Use a FilterBar facet «Im Haus / In Zürich / Alle»
   plus the existing activity filters. RSVP for house events; «Ich komme /
   Interesse» for activities.
5. Profiles:
   - apartment (name, address, rooms, residents → profiles, rules, chores,
     expenses, next announced visit);
   - housemate, extending the minimal `/portal/roommates/[id]` from f3;
   - staff (User `bio`, `languages`, `reachability`, editable on their own
     `/konto`).

   Visibility: `ProfileForm` already has the control; relabel it Niemand /
   Meine Mitbewohner*innen / Alle in meiner Unterkunft. Add a
   `sharesBuilding` check (same `buildingCode`) to `canSeeProfile` for
   residents, which narrows who can see, the safe direction. Names link
   through the shared PersonLink.
6. Freizeit sources and KulturLegi:
   - config plus a staff page;
   - «Mehr entdecken» cards in the reader's language;
   - a prominent KulturLegi card;
   - optionally the sources as DirectoryEntry rows.
7. Matching and weekly digest:
   - a pure engine in `src/lib/match/` (weighted factors, unknown never
     penalised, reasons on every result; no DB or Next imports);
   - an activity/event adapter;
   - a resident `interests text[]` field;
   - «Für Sie passend, weil …»;
   - a weekly e-mail via `deliverPersonal` with a new `freizeit` list in
     `NOTIFICATION_LISTS`, on `isDigestDay` and `reminderLocale`, in the
     existing cron route;
   - max 5 items, never empty, never to simulated people.
8. Staff can recommend an activity to a resident: an `ActivityRecommendation`
   table, shown as «Empfohlen von <Name>».
9. The «AI where it pays» section in `docs/PRODUCT-STRATEGY.md`, plus
   backlog rows.

Schema changes MADE so far (no migration generated):
- New table `ClientLegalContact` (step 3), with its relations.

Planned schema (all additive; do not generate a migration here — the
integrator generates one after merging into `feat/aoz-polish`):
- User: `bio`, `languages text[]`, `reachability`
- Resident: `interests text[]`
- CareerProfile: `shareWithHousemates`
- Activity: `sourceId`, `externalId` (unique pair), `audiences text[]`
- New tables: `ActivityRecommendation`,
  `ActivityInterest`, and a per-source auto-publish setting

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
