# Changelog

All notable changes to this project are documented here, newest first.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); the
project does not tag semver releases yet — entries are grouped by deploy date
(the product deploys continuously from `master`).

Related documents: [Roadmap](docs/ROADMAP.md) · [Blog](docs/blog/README.md)

created_date: 2026-01-15
last_modified_date: 2026-12-31
last_modified_summary: Nothing is lost on one tap, and nothing ties the code to one organisation. Before that: The walkthrough is a film over the real pages. Before that: No link leads to a closed page. Before that: People to talk to, in the back office. Before that: On a phone the walkthrough leaves the page visible. Before that: Every role walks through its whole job. Before that: Jobs find people, and real people get in with one scan. Before that: Help for the first phone call. Before that: The team's side in French and English. Before that: Ready for 100,000 people. Before that: Another organisation is a matter of settings: jobs, region, programmes. Before that: The work is prepared, and the menu follows the job. Before that: One next step on every page, nothing forgotten, and every job explained on the website. Before that: The demo stays of today. Before that: Walkthroughs in the demo, spoken if you like. Before that: House cleaning: one sign-in system, a demo that shows a well-run organisation. Before that: Views and demo return to your own account; shorter start pages. Before that: Everyone reaches their goals in fewer steps. Before that: Messages are a real messenger. Before that: One address and one password open the demo; customers in the back office; roadmap and homepage rewritten. Before that: Every path works from both ends, tandem first. Before that: ready to start: positions, one entry per fact, tandem area, first sign-in. Before that: the whole product redesigned, a back office, presentations. Before that: demo and real people kept apart in every suggestion. Before that: household tasks with fair turns, «not known yet» for every intake fact, people who move together, tandem messages.

## 2026-12-31 — Nothing is lost on one tap, and nothing ties the code to one organisation

Three readings of the whole code base (access, another customer, where people
get stuck) and what they found.

- **Access.** The routes for household tasks and absences let every signed-in
  account through, the external inspector included. They ask for the housing
  permission now (`staffGate`). A person's photo is served to staff only with the
  permission to open the file, and only in their own world. The daily job's lock
  is taken and given back on one connection, so two runs cannot both send mail.
- **Another organisation.** The emergency line shown to clients, the discount
  card and the site's address came from one organisation in nine languages and
  three files; they come from the preset, the region and the environment. Two
  house rules carried one city's waste system and one organisation's rule on
  losing a place: that wording is in its preset, and a test pins the signed
  text. Who runs the installation is `config/vendor.ts`. The guard test also
  refuses an organisation's numbers and an installation's address in the code.
- **Clients.** The flat search no longer shows the team's working notes about the
  reader, and a demo persona no longer sees real flats. Removing an insurance, a
  doctor or a legal contact asks once more; a saved form folds away and says so.
  A stored roommate wish is shown again in the form. Without a flat, five pages
  name the people to write to. Errors and dead links speak the reader's language.
- **Staff.** A refused incident, repair or bed keeps what was typed and says why.
  Searching placements looks through everybody, not the newest 200; «overdue»
  starts with the oldest. The critical alarm leads to the critical incidents.
  Revoking a partner's link asks first. Submit buttons show they were pressed.

## 2026-12-31 — The walkthrough is a film over the real pages

- The walkthrough's card covered part of the page and stood still while it
  talked. Now the page moves to what each sentence is about, a light rests there
  while the rest dims, and the words appear on half-transparent glass as they are
  said. It plays by itself, can be paused and stepped through, and whoever touches
  the page has it (`@bitbaum/sitekit` 0.20.4, `GuideFilm`).
- Every sentence of every role has its own close-up (`shots` in
  `lib/simulation/guides.ts`); the test of the walkthrough checks the light line by line.
- An agreed follow-up after a conflict comes with its message, in the client's
  language, like the other steps. It asks how things have been and never says what
  happened. Under «Wirkung» everybody who may open the page sees which values from
  before the start it needs; entering them stays with the administrator.
- Repairs: what has waited longest stands first, and the list says where the order
  to the company is already written.
- Two steps show the answer instead of an empty choice: the jobs that fit Selam, and
  the homes that fit the person who still needs a room.

## 2026-12-31 — No link leads to a closed page

- Every page was opened as each of the nine roles, on phone and computer. Some
  links led people to «Diese Seite gehört zu einem anderen Aufgabenbereich».
  The team's links now know who may open what: a button that is not for you is
  not there, a name stays as text. A test compares every page with that list.
- Forms that would refuse a role on «Speichern» are not shown to it: an
  incident's follow-up, resolution and agreements, confirming a house decision,
  loading the rule catalogue. A test looks for new ones.
- «Was neu ist» is written for the people who use the product (docs/NEUES.md).
  This file, with its notes for developers, is no longer shown in the product,
  and the blog lists the German articles.
- The volunteering coordinator's inbox in the demo has conversations.
- Form fields are named for screen readers. The box for deleting test entries
  no longer appears on real people and homes, where nobody could use it.

## 2026-12-29 — People to talk to, in the back office

- Whoever sells the product adds the people they know: a name, what they work
  on, du or Sie. The portal writes the invitation and one reminder, keeps the
  date and brings the questions for that person's work, IT and finance
  included. During the conversation it opens the demo in their role and takes
  notes by question; afterwards the thanks are ready.
- «Was die Leute sagen» puts everybody's answers side by side, by question.
- Organisations are made of people: each organisation lists the people in it.
- Notes about a person can be deleted with the person. Only the seller sees
  any of this, never an administrator at the customer.
- adminkit 0.12.0 carries it for every product.

## 2026-12-29 — On a phone the walkthrough leaves the page visible

- The card took up to half of a phone's screen and hid what it explained. It is
  now the task, its sentence and one row of buttons; the rest unfolds with
  «Mehr». Somebody who walked off sees only the way back.
- The walkthrough test measures it: never more than 30 % of the screen.

## 2026-12-28 — Every role walks through its whole job

- The demo's walkthrough of every role now follows one case from start to end,
  as the job coach's did: care team, social work, homes, volunteering,
  inspections, tandem, management and the client. Each step names what gets
  lost without the portal, shows the page and offers something to try.
- The demo is always of today: a visit this afternoon with an open checklist,
  repairs the client reported, a survey with answers, somebody moving in.
- The start page mixes kinds of work: a third step of one kind comes after the
  other work, and safety always stays first.
- Household tasks count what is overdue, so the figures match the list below.

## 2026-12-28 — Jobs find people, and real people get in with one scan

- New jobs arrive on a list by themselves, from public job lists or from a
  pasted e-mail. One yes publishes a job, one no removes it.
- «Passende Stellen» compares what people want to work with every open job, in
  both directions, with the reason. A client is told when a new job suits them.
- «Bereit für die Arbeit»: clients practise the usual interview questions, read
  what matters at work, and ask for a look at their CV in seven languages. The
  job coach sees what is there and what helps next, with the feedback already
  written. There is no score.
- An organisation loads the list it already has, as an Excel file or pasted. Its
  headings are recognised, every person is shown before anything is saved, and
  what stands in a file already is never overwritten.
- Access for many people at once: an e-mail, or a printed sheet with a code in
  the person's language. Without an e-mail address the code signs in the phone
  that scans it. Whoever had registered already keeps what they entered.
- The demo's walkthroughs show all of this, for the job coach, the client and
  the management.
- Fixed: the import no longer invents answers nobody gave.

## 2026-12-28 — Help for the first phone call

- Whoever sells the product has a guide for the call: what to say, what the other
  person may answer, and what to say then. It asks first and offers one small
  thing at the end.
- The result of a call is noted at the end of the guide. If an e-mail was
  promised, it is ready at once and stays on top until it is sent.
- One list shows everything a customer gets and sees, in order, with the real
  e-mails.

## 2026-12-28 — The team's side in French and English

- An organisation chooses the language its team works in: German, French or
  English. One line in its settings changes every page, message, mail and letter,
  and dates and numbers with it. Clients keep choosing their own language.
- The invented second organisation now works in French, and every change walks
  through its first day in French.
- No text can be forgotten: a check lists each one that lacks a translation.
- The translations were written by a model and have not been read by a native
  speaker yet.

## 2026-12-28 — Ready for 100,000 people

- Every list, queue and figure is sorted and counted in the database and opens
  with one page of rows. With 100,000 invented people the start page went from
  110 MB to 0.24 MB; most pages open in about half a second.
- The number next to a queue is the true total, also when only the first part
  is shown.
- Choosing a person or a home searches as you type instead of loading everybody.
- The team page finds a colleague by name.
- A check opens every staff page with 100,000 invented people before a change to
  these pages goes live.

## 2026-12-28 — Ready for the next organisation

- An organisation says in its own file what each job is called and who does
  which work. If casework and job coaching are one job there, that person has
  the permissions, the clients, the menu and the start page of both. The
  database stays as it is.
- Local offers and the canton's rules on work permits belong to a region. Where
  nobody has read the rules yet, the product says «ask your team» instead of
  guessing.
- On every change, the first day of a new installation is now walked through
  twice: once as before, once for an invented second organisation with another
  name, another canton and a team divided differently.
- Texts for clients say «in the city» instead of naming one.

## 2026-12-28 — Already prepared

- The next step comes with the work done as far as it can be: the message to
  the client, the application letter with the CV, the follow-up to an employer,
  the order to a repair company, or the open places that fit somebody, each
  with its reasons. Staff read it, change it and say yes. Nothing is sent
  without that yes, and letters go out through their own mail program.
- A message to a client goes in German and in the client's own language. If
  staff change the German text, the old translation is left out and they are
  told so.
- It is ready on the start page, on the page of a place for everybody who
  applied, in somebody's file (fitting places) and on the page of a repair.
- Asked and no answer? The step comes back after a week.
- AI can word a draft more simply, shorter or warmer, at the press of a button.
  For now only in the demo with invented people: for real people it stays off
  until the operator has a contract and sets `AI_CLIENT_TEXTS=on`. Names,
  addresses and numbers are taken out before anything is sent.
- The menu follows the job: Heute, Nachrichten, then the areas of one's own
  work first, and everything else under them, folded.
- The walkthroughs say more: what to look at on each page and something to
  try. The job coach's follows one person from the first wish to the first
  weeks at work.
- The invented employers of the demo have contacts, at addresses no mail
  reaches.

## 2026-12-28 — What do I do next?

- The start page names ONE next step: what to do, why now, when it is done and
  what happens then. Below it, what follows, in order. Safety comes first, then
  whatever has waited longest for its kind. The old fixed order is gone.
- The same thread runs through every page. On somebody's file it says what to
  do for them; once it is done, it says so and names the next thing.
- «Später» puts a step off until tomorrow, for three days or a week. It returns
  by itself. A critical incident cannot be put off.
- Nothing disappears after «Übernehmen» any more: an application without an
  answer, an interview nobody asked about and the first weeks of a new job come
  back to the person who took them on.
- An agreement whose review day has passed is listed even without a follow-up
  date, and an open critical incident no longer drops out after 30 days.
- The website explains every job in the team step by step (`/arbeit/…`): what
  the work is, what easily gets lost, and how the portal helps, with pictures.
  The walkthrough in the demo says the same, from the same text.
- The walkthrough itself is now a shared package (`@bitbaum/sitekit/guide`),
  so other products can use it.

## 2026-12-28 — The demo stays of today

- Refreshing the demo data also moves the tandem's next meeting, its
  conversation and the review dates of conflicts. They used to stay on the day
  of the first refresh, so the tandem walkthrough would have pointed at nothing.

## 2026-12-26 — The demo shows you around

- Every role has a short walkthrough. It starts from a problem of that
  person's day and solves it in three to five steps in the real product, on
  the client's side too. Nobody has to take it, and it closes with one tap.
- «Mit Ton» reads each step aloud. The voice was recorded once with a free
  German voice; nothing is sent anywhere.
- At the end there is one question: would this help you? The answer arrives
  in the back office under «Kundschaft», without a name.
- A link can lead to one role: `/demo?rolle=jobcoach`.

## 2026-12-26 — House cleaning

- One sign-in system. The old one ran beside it, switched off, with its own
  screens, sessions and address checks; about 9,000 lines are gone.
- The greeting on the start page and the number beside «Eingang» are the same
  number: people who wait for an answer. Planned work is listed below it.
- Phones: short words in the bottom bar, figures two by two, nothing cut off.
  Long lists of inspections and of people who have already started are folded.
- Languages are written out everywhere instead of «ti» or «so».
- Betreuung no longer sees requests for work places it cannot answer.
- The demo shows a team that keeps up: flats have names, every person has a
  reference person, most have a place to work or help, repairs get done and
  conflicts become fewer.
- Finished plans, business papers, unused scripts and import tools left the
  repository. One guide for developers instead of 2,000 lines.

## 2026-12-26 — Looking at other roles, and shorter start pages

- Opening a colleague's view signed the administrator out: the sign-in cookie
  was encoded twice. Fixed, and walked in a browser on every change.
- One way to look at another role: «Als andere Rolle ansehen», always with
  invented people. A real colleague's view opens on the team page only.
- Leaving a view or the demo always returns to your own account.
- Start page of the team: the next step first, the two most important lists
  open, the rest one line each.
- A new client gets one question and the shortcuts, instead of three lists.

## 2026-12-26 — Register yourself

- «Konto erstellen» on the sign-in page and in the demo: e-mail and password, or
  Google, then your name, and your own area as a client is open.
- Whoever signs in for the first time with Google or a mail link lands there
  too, instead of on the demo password page.
- A personal link works with an account you already have: sign in, press
  «Zugang übernehmen». It used to refuse an address that was already known.
- Registering with a known address now really sends a link to sign in.

## 2026-12-26 — Everyone reaches their goals in fewer steps

- Clients choose what they want to achieve: German, work, training, a home of
  their own, papers, people, helping others. Each goal shows the one step that
  is possible now, and who helps.
- The team sees the goals nobody helps with yet, on the home page of whoever
  is responsible, in the client's file and as a filter in the client list.
  One click takes a goal on, and the client is told.
- Job coaches and volunteering write directly with their own clients. The
  household conversation stays closed to them.
- Everybody in the team finds their next appointments first on their home, and
  «Nachricht» and «Termin» at the top of every client's file.
- Learning starts with courses; without one, it leads to a tandem partner.
- Recommending an activity and creating an event say when something went wrong
  and keep what was typed.
- One plain question per colleague instead of three settings: «Eigener Bereich»,
  «Alle Bereiche» or «Administration», which can do the work of every role.
- An administrator can open a client side of their own under «Konto», with the
  same sign-in, and switch between both. Everybody in the team can change their
  own name there.
- The first administrator of the live installation gets a personal link without
  any name, address or code passing through the public build log.

## 2026-12-25 — Messages that work like messages

- Client and team, and a tandem pair, now write in the shared messenger
  (`Messenger` from `@bitbaum/chatkit`) instead of screens built here: the
  whole screen on a phone, days, delivered and read ticks, an answer that
  quotes what it answers, a failed message that can be sent again.
- What the other side writes appears by itself, and so does «Gelesen».
- The client's tandem conversation has a page of its own, as the volunteer's.
- The coordination still only reads, and its visit still marks nothing read.
- The demo's tandem has a conversation in it, and `demo-data.yml` brings the
  demo's invented people up to date on the server with one click.

## 2026-12-24 (fifth) — One link to send

- The site's own address opens the demo with one password. Until the
  organisation agrees to be shown, strangers see nothing else.
- «Kundschaft» in the back office, for whoever sells the product: who to write
  to today with the letter ready, sent one at a time under the sender's own
  name, and what came of it. A customer's administrators never see it, nor the
  presentation for investors.
- A new presentation link comes with the message to send.
- Homepage: one matter followed from both sides, and tandems. The roadmap is
  short and in German. A new article: what a tandem needs.

## 2026-12-24 (fourth) — Every path, from both ends

- Tandem: the two arrange their meetings in the app (suggest, agree, cancel,
  «Haben Sie sich getroffen?»), write down what they want to achieve and get
  ideas that fit it. After six weeks each says with one tap how it is going;
  «Ich möchte darüber sprechen» goes to the coordination. A proposal says why
  the two fit. Mails announce each step. Volunteers can print what they gave.
- The coordination sees who needs them: a new volunteer to invite, a pair that
  never met or has gone quiet. Nobody who said no is suggested again.
- «Neu für Sie» on the client's home: an answer to a report or complaint, a
  decision on a move, an appointment, a document, a job. One mail a day at
  most, without saying what it is about.
- The home of every colleague shows what waits on them, also what used to sit
  on a page nobody opened: new reports, appointment requests, found jobs,
  approved moves, inspections without a date, people without a contact.
- Closing a conflict or refusing a repair needs an answer to the person. A
  refused repair no longer reads «Erledigt».
- «Zugang zurücksetzen» for someone locked out, «Austritt» for someone leaving.
- Forms say why something was refused instead of doing nothing.
- Fixed: the move request form offered real flats to a demo visitor.

## 2026-12-24 (third) — Ready to start

- Positions: whoever works on the job desk adds one in a short form. Pasted text
  fills it in; title, organisation, place and description come first, the rest
  is folded. «Veröffentlichen» puts it on the clients' board at once; the
  translations follow a moment later. The demo has open positions too (invented).
- Said once is enough. The permit comes from the client's own papers; the board
  no longer asks. Languages and name carry over to the CV, the tandem request
  and the preferences.
- Tandem volunteers have a full area: header, menu, messages, account.
- An invitation shows the colleague's personal link, and says honestly whether
  a mail went out. Before, it showed a code nobody could sign in with.
- The team list shows when somebody last signed in. Since the change of sign-in
  it had stopped counting.
- A new installation starts with one command, which prints the first
  administrator's link. «Verwaltung» then lists what is missing: team, flats,
  clients, positions. The whole first day is tested on an empty database.
- New presentation for investors, which says what is not proven yet.
- Every private conversation (client, team, tandem) uses the shared chat.

## 2026-12-24 (second) — The whole product, redesigned

- Every page is new, on the phone and on the computer. On a phone the product
  works like an app: a bar at the bottom with the places used most, everything
  else under «Mehr». On a computer the places are in a column on the left.
- The start page of each role says what comes next, who is waiting, and what is
  due soon. Long forms are folded into named parts; a part with a missing field
  opens by itself.
- New for whoever runs the product: «Verwaltung» (`/manage`), with open
  questions, the team, usage, the effect of a pilot, presentations, the log and
  the state of the technology. It replaces «Einstellungen» and «Protokoll»; the
  old addresses lead there.
- New: four presentations as pages, one per audience. They are sent as a
  personal link without an account; the reader can ask a question, and the link
  can be closed at any time.
- Whoever may open the «Verwaltung» opens the demo from there with one tap,
  without a code.
- The demo switches between team and client in one tap and lands on the matching
  page. A long presentation no longer runs into the sign-in limit.
- Message times were one or two hours early, because the server's clock is not
  Zurich's. Every date and time is now said in Zurich time.
- German text on an Arabic or Farsi page reads correctly, full stops included;
  the date field speaks every portal language.
- Another organisation can run the product under its own name, words, colours
  and modules with one file. A test keeps names out of everything else.

## 2026-12-24 — Demo and real people kept apart everywhere

- A demo persona could be shown real clients in three places: «Wer passt
  hierher» on a flat, the suggestions on a person's page, and the staff
  assistant's answers. Real staff could meet invented people and flats there
  too. Every one of these now stays inside the viewer's own world.
- The staff assistant answers as the person asking: only what their role and
  their sites let them open on the pages themselves.
- The automatic check now looks at every single list query, not only at
  whether a file knows about the two worlds.

## 2026-12-08 (third) — Fair turns for household tasks, and nothing guessed about a person

- Household tasks can have a rhythm (every week, every two weeks, …). The app
  then plans each round, gives it to whoever is fairest, skips people who are
  away or exempt, and reminds the person on the day — and once if it is late.
  Existing tasks keep their written schedule and plan nothing until someone
  sets a rhythm; the task page says so and offers «Rhythmus festlegen».
- Every intake fact can stay «Noch nicht bekannt». The matcher leaves unknown
  facts out instead of guessing, and says how many it knew. A client's own
  preferences page now starts from «Noch nicht bekannt» too: saving it
  unchanged stores nothing.
- Staff can record that two people live or move together. A move offers them
  along (pre-ticked in the same flat); someone who has left is no longer
  offered. Moves that stopped halfway are listed first on the transfers page,
  which now has the same filter bar as every other list.
- A tandem pair has its own message thread; residents get an email in their
  language when an inspection visit is booked in their flat.

## 2026-12-08 (second) — One way to filter, CVs in every script, and what dogfooding found

- Every list that can be narrowed — places on the board, the marketplace,
  Freizeit, the address directory, and on the team side clients, flats,
  placements, incidents, repairs, listings, learning, activities and the audit
  log — now has the same filter bar: a search box where there is text to
  search, buttons for the common choices, the rest folded under "More filters"
  on a phone, the active filters listed with a way to remove each one, "clear
  all", and how many results there are. It works without JavaScript, and old
  links still open the same filtered list.
- The CV made from a client's profile now prints Arabic (right to left),
  Cyrillic, Greek, Ge'ez (Tigrinya) and Turkish letters correctly. Only scripts
  that still cannot be printed get a note suggesting the Word version.
- Sign-in, email confirmation and password emails are now entirely in German;
  before, a German heading sat over an English text.
- The sign-in page no longer throws an error in the browser on every load, and
  the site has a proper icon in the browser tab.
- On the board, each place says one thing about permits instead of two almost
  identical badges; a task list where everything is "also part of it" is said
  in one sentence; and there is one "I found something" button instead of two.
- The portal home starts with what needs the reader now — next steps, replies,
  appointments — and the list of all areas is folded away. Reports show two
  lines and their status on its own line; the expenses balance reads as a
  normal sentence with the amount in the reader's own format.
- Found while using the product ourselves and fixed in this release: invented
  demo people appearing in a scheduled email to real staff, the intake form
  forcing staff to make up facts they did not have, and a move that was started
  but not finished leaving a person without a flat in any list.
- Decided: no travel distance to listings — the town filter is enough. All
  machine-assisted languages are treated the same: marked as such in the
  language picker and reviewed whenever a speaker is available.

## 2026-12-08 — Links instead of codes, a fuller board, a career profile, and the people around a client

- Nobody signs in with a code any more. Team members and clients get a personal
  link that works once; with it they set their own password. The code stays an
  internal record number.
- Clients can report a place they found themselves — a link, a text or a photo
  of a notice. A coach checks it before anyone else sees it, and the finder's
  name is never shown. Places leave the board once they are taken.
- Partner organisations can post a place through their own link, without an
  account, and see how many people are interested.
- Each listing says what usually applies with the reader's permit, and always
  adds "check with your team first", with links to the official pages. New kinds:
  apprenticeships and occupation programmes.
- Clients choose how much help they want with applying. Those who search on
  their own see the contact and apply directly, and can note applications they
  made elsewhere.
- After a trial day, the client and the host each say how it went; anything
  that was wrong about the listing goes back to the coach to correct.
- A career profile in the portal: goals, languages, experience and education,
  a CV upload, and a CV made from the profile as PDF or Word. The team sees it
  only if the client agrees; the help they asked for is always visible.
- Everyone gets a weekly overview by email — numbers and links only, never a
  name — and clients are reminded in their language before an insurance or
  permit runs out.
- Transfers can be carried out to the end in one step. Inspections — including
  one that opens itself when someone moves out — are scheduled with external
  inspectors, who see only their own visits. New residents get a move-in
  checklist.
- A shared address directory (offices, doctors, insurers, partners), better
  filters for free and cheap things to do, a short tour on first use, and
  tandems with vetted volunteers, where both sides say yes before anything is
  shared.
- The marketplace lets residents sell their own things (whole francs, at most
  500; services are never paid), swap, add up to three photos, choose who sees
  a post (their flat, their building or everyone), search and filter, and
  report a post to staff. Posts expire after 30 days unless renewed.
- A demo at `/demo`, behind an access code, shows the product as each role sees
  it, with invented people in invented flats. Invented data is marked as such,
  never appears to the real team and is never counted.

## 2026-12-07 — Find a place, know what the work is, and be answered

- Clients can search the board of jobs, internships and volunteering by typing,
  in their own language or by the German word on the workplace door, with
  typos forgiven.
- Every listing can state what a shift consists of — company and activities,
  personal care, serving food, kitchen, cleaning and more — with a rough share
  for each. A task nobody stated is shown as not known, never as "not part of
  the work"; the AI that fills a listing from an advert may draft it, and the
  coach checks it.
- When a client presses "Ich habe Interesse", the team's address gets an email
  naming the listing and the desk that answers it (never the person), instead
  of the interest waiting until someone opens the tool.
- The portal speaks Turkish, marked as machine-assisted until a speaker has
  reviewed it.
- Portal pages show one language: text that used to appear in German on a page
  read in another language goes through the translations now, and a test keeps
  it that way.
- `docs/PRODUCT-STRATEGY.md`: the people, journeys, value chain, rebrand audit,
  backlog and plan this work follows.

## 2026-11-15 — Every text box is the shared one, with voice kept off

- All 50 text areas, plus the one-line staff notes in care and placements,
  are now `@bitbaum/chatkit`'s `DictationField` through one app wrapper
  (`src/components/ui/TextBox.tsx`): same 16px text, growing box, label and
  hint wiring across staff screens and the resident portal; server forms
  keep posting natively. The microphone stays off everywhere until AOZ
  approves a speech vendor for refugee data (Offerte §5a/§5b).

## 2026-11-12 — Each landing language is its own page to search engines

- `/en/willkommen` and `/fr/willkommen` name themselves as canonical instead
  of the German page, and a shared link shows the page itself, in its
  language, rather than the site root in German.


## 2026-11-12 — Roadmap, changelog and blog read cleanly

- `/roadmap` and `/changelog` no longer show the docs' internal maintenance
  notes as a paragraph under the header; they show a "Stand" date instead.
- Blog posts, written in English, are marked as English, so screen readers no
  longer read them with German pronunciation.


## 2026-11-12 — Every server action checks who is asking

- Ten read functions exported as server actions (care team, assignable
  staff, care attributes, appointments, staff event and marketplace lists,
  unit addresses, system configuration) now check the session themselves
  instead of relying on the page that calls them. Staff, or the client the
  data is about, may read; nobody else.
- A test fails when a new server action exports without a check.


## 2026-11-12 — The claim-link workflow no longer publishes a name

- The operator workflow that issues a claim link takes the staff member's
  user id instead of their name, and logs only the id. The repository's
  Actions logs are public, and a name entered there was printed in them.


## 2026-11-12 — The privacy pages say what happens today

- `/ki-datenschutz` no longer calls the AI a placeholder that is switched off
  "before real data" is processed: the data in this product is real, and the
  page now says that AI receives it today under free-tier terms.
- `/datenschutz` no longer says an account exists only by invitation. It lists
  the ways an account can be created, says an account reaches data about
  people only once an invitation or code links it, names the health, insurance
  and permit data the product holds, lists Google and GitHub as sign-in
  services, and says the feedback window can record voice and uses AI.


## 2026-11-12 — The AI never sees health data, and only disclosed providers are called

- The form assistant no longer receives the stored health and support
  answers of a person (the whole "Unterstützungsbedarf" section, medical
  devices and mobility), and cannot write them. `/ki-datenschutz` promised
  this; until now the edit form sent them as current values.
- AI calls go only to the providers `/ki-datenschutz` names. A key for any
  other vendor on the server is ignored.

## 2026-11-12 — Published login codes are refused

- Login codes that were printed in this public repository (the admin seed
  default, a legacy demo code, a code quoted in a comment) no longer open
  anything: sign-in, account registration and claim refuse them. The accounts
  themselves are unchanged and sign in with e-mail and password.
- `db:seed:admin` has no default code any more; it generates a random one and
  prints it once.

## 2026-11-12 — Real team list out of the public repository

- The list of real staff members that `ensure-aoz-team.ts` provisions is no
  longer committed. It is read from a gitignored local file
  (`scripts/db/real/aoz-team.local.json`, or `REAL_TEAM_FILE`), the same way
  the real apartments already are; `aoz-team.example.json` shows the shape
  with invented people. Earlier commits are unchanged.

## 2026-11-12 — Landing page claims match the deployment

- The landing page no longer invites visitors to a "direct access on the
  sign-in page": those one-click doors were replaced by single-use claim links
  on 2026-10-01. It now says an account comes through an invitation.
- The AOZ page no longer advertises house votes, which are switched off for
  AOZ. A test ties what each brand's page claims to that brand's feature flags,
  in every language the page comes in.

## 2026-11-12 — Impressum and privacy statement

- The public site has an Impressum (`/impressum`) and a privacy statement
  (`/datenschutz`), linked from the footer of every public page. They name the
  operator and contact, where the data is hosted, which subprocessors receive
  data, and which cookies are set. The AI providers in the list come from the
  same config as `/ki-datenschutz`.

## 2026-11-02 to 2026-11-03 — Sign-in on the shared account screens

- Sign-in moved onto AccountKit's own screens, with passkeys and a second
  factor (#362); code sign-in and the account claim followed onto the same
  screens (#365). The sign-in page offers e-mail and password, an e-mail
  link, a passkey, a Lightning wallet, and Google, GitHub or OrangeCat.
- Inter and JetBrains Mono come from the shared design tokens and are served
  from this site, no longer loaded from Google (#366).
- The landing page's language switcher renders the same on server and
  browser (#363).

## 2026-10-29 — Shared account runtime behind a switch, staff search

- The shared account runtime (AccountKit) was wired in behind
  `AUTH_RUNTIME`, off by default (#342), with its identity schema staged and
  an import rehearsed (#340); staff sessions on it last 8 hours (#344).
- Every staff list uses the shared typo-tolerant search (#346); survey
  audiences use the shared matching and selection (#338).
- The public shell and date fields come from shared packages (#335).

## 2026-10-29 — Shared private-message reconciliation

- ThreadKit reconciles optimistic and confirmed messages in both the resident
  and staff views, with stable message ordering and unique browser correlation
  IDs. Existing team-inbox read rules remain in place.
- Staff message APIs now enforce messaging permission as well as a staff
  session. The inbox, dashboard queue and direct conversations apply the
  staff member's active-unit scope before reading or creating a thread.

## 2026-10-28 — Shared AI completion transport

- AI Kit now sends and validates provider completions for form assistance and
  the staff assistant. Provider selection and staff-tool authorization remain
  app-owned; a failed tool exchange restarts cleanly at the fallback provider.
- Stopping the chat cancels the server's provider request. Empty replies still
  trigger fallback, and provider diagnostics remain outside user-facing output.

## 2026-10-28 — Shared satisfaction chart

- ChartKit renders the five satisfaction levels in their original order,
  proportional to all check-ins, with semantic colors, German labels and an
  accessible data table. Existing summaries and the empty state are preserved.

## 2026-10-28 — Shared rate limiting

- LimitKit now owns bounded rate-limit storage, trusted-proxy IP extraction and
  sliding windows. Failed-login accounting, successful-login reset and metered
  endpoints retain their app-level contracts. Each attempt expires separately,
  preventing a full allowance from returning while recent failures still count.

## 2026-10-28 — Compatible dependency security patches

- Updated Sentry's monitoring integration and compatible test/build dependencies
  to remove known critical and high dependency advisories. The remaining
  development-tool finding and its review condition are documented in the
  [dependency review](docs/security/dependency-review-2026-10-28.md).

## 2026-10-28 — Shared account passwords and admin chat

- AccountKit owns the password rule and new password hashes. Existing bcrypt
  passwords remain readable; long Unicode passwords are checked in full.
- The admin assistant uses ChatKit's thread and composer, including scroll
  intent, cancellation, an editable next draft and retry. AI Kit handles
  network-fragmented response events instead of discarding partial JSON lines.

## 2026-10-14 to 2026-10-22 — Claim links replace quick access

- The public quick-access login into staff accounts was replaced by
  personal, single-use claim links (#311), with an operator workflow that
  stores a link by token hash only (#312, #313).
- Real residents and real addresses were taken out of the public repository
  (#308), and the MIT licence the README claims was added (#307).
- The staff chat uses the shared audio-enabled chat engine (#314) and shared
  visual AI answers (#309); the feedback widget may take voice notes (#303).

## 2026-10-01 to 2026-10-06 — Everything on the site is real; roles by desk

- The invented demo world and its nightly reset were removed; besides real
  data, the site holds only unclaimed placeholder profiles (#283). The login
  page's quick-access buttons then signed in as named staff, until claim
  links replaced them (#311). A demo with invented people
  had run from 2026-09-25, first on its own instance and then on the main
  site behind separate doors (#258, #265, #272, #282); demo logins were
  switched off in production on 2026-09-25 (#256).
- One desk per role decides each person's Eingang, hero and dossier tab
  (#284).
- Einsatzplätze got a real application lifecycle and one review page (#286).
- Client filters come from one config, and groups can be saved (#288).
- Anonymous surveys for client groups (#289).
- The portal addresses clients with Sie in every language (#291).
- Fixes from walking every role on the live site (#285, #287, #290, #293,
  #294).

## 2026-09-24 to 2026-09-30 — Person-centred navigation, honest pages

- The start page became Eingang: who is waiting on me, with a badge (#254).
  Staff navigation is person-centred, with one catalogue of places (#257).
- The feedback widget is off private pages, and the landing page says only
  what is true (#259).
- Household fit notes replace per-person problem ranking (#260); nothing
  that places people uses religion or origin proxies (#261).
- Where AI is used, what it sends and to whom is shown everywhere staff meet
  it (#262).
- The portal has an Einsatzplätze tab with a one-tap filter (#264); the
  person's page is split into sections, each role opening on its own work
  (#268).
- The AOZH badge was retired: the product is AOZ's (#270).
- The Einsatzplatz assistant fills gaps, writes the description and speaks
  German (#253).

## 2026-09-08 to 2026-09-17 — Placeholder profiles, login throttle

- Claimable placeholder profiles replaced the fabricated demo world (#231).
- The login throttle no longer keys on a value the caller picks (#245).
- Docs name the live product (aoz.orangecat.ch) and the renamed repository
  (#237, #243).

## 2026-09-07 — The client's own record, and decisions that explain themselves

Three weeks in which the product stopped being only about who lives where.

### Added
- **A client keeps their own admin facts** (`/portal/unterlagen`): health
  insurance with its renewal date, the health professionals they see, and their
  residence permit — type and expiry only, never case details. Betreuung checks
  them in a queue at `/approvals`. Extending an insurance every six months used
  to mean writing to your Betreuerin and waiting; the facts lived in her inbox
  rather than in the profile of the person they belong to (#212).
  - **"Geprüft" means seen, not true.** Nobody here can ring the insurer, and
    the copy never implies otherwise. Editing a checked entry un-checks it.
  - **Visibility is per fact, not per person.** A Jobcoach sees the permit —
    which work is lawful is their job — and never the insurance or the doctors.
  - **These facts reach no decision.** Unreadable from `lib/compatibility`,
    `lib/analytics` and `lib/export`, enforced by a test rather than a promise.
- **Renewals say so before they lapse** (#213): 60 days out, on the staff
  dashboard, in the approval queue, and on the client's own page. In-app rather
  than by email, because staff notifications had no configured recipient.
- **The audit trail became readable** (#211, #214). 120 sites wrote to it and
  nothing read it — including the record of one staff member opening another's
  view, whose reviewability *is* the safeguard for that feature. `/audit` for
  the system-wide view, plus a per-record "Änderungsverlauf" on a client and on
  a flat.
- **Einsatzplätze work end to end** (#181, #183): a coach publishes, a client
  applies, and the board carries the first real vacancy. Listing prose is
  machine-translated into the offered portal languages, while the permit
  sentence never is (#184).
- **AI form assist for a listing** — paste an advert, correct it. Permit route
  and publication are excluded on purpose: a model must not assert an
  authorisation route (#187).
- **LIEGENSCHAFTEN**, a fourth staff role: running the buildings is not a care
  domain (#196, #197).

### Changed
- **Placements and matches explain themselves.** The reasoning composed for
  every placement was stored and never shown (#208); the ranking of the match
  list is not the score printed on the card, and now says so (#209).
- **Each board opens on the viewer's own half**, and the message inbox is
  gated — both message surfaces had no permission check at all (#191, #192).
- **The dashboard names who has been waiting** for an answer, which review
  dates have slipped, and whether an interpreter can still be arranged
  (#205, #207).
- **A client's team may only name people who could do that job** (#206).
- **The person is a Klient\*in**; "Bewohner" is reserved for who lives in a
  flat (#200).

### Fixed
- **Nobody could create a client.** The intake form never asked for
  `socialStyle`, which the schema required — every submission failed and took
  the form with it (#199).
- **Ids stopped matching their own validator** at the Drizzle move: `.cuid()`
  accepted 70 of 2000 generated ids, so most rows could not be edited (#186).
- **A work-permit refusal reached nobody** and destroyed the form it refused
  (#183).
- **The compatibility engine had a finding and withheld it** — a demanding,
  low-tolerance client was flagged internally and never mentioned to whoever
  was placing them (#210).
- A CLOSED building advertised free beds (#180); the placement page crossed the
  demo boundary (#178); "Aktiv" meant two different things eight lines apart
  (#175); an intake placeholder produced clients who could never sign in (#177).

### Infrastructure
- One package manager for the fleet: pnpm (#179). `@bitbaum/ai-kit` and the AI
  form package come from npm, leaving no git dependencies (#176, #188). Mail
  goes through `@bitbaum/mail-kit` (#195).
- `verify` and CI were running different bundles; a test now pins that CI runs
  every check `verify` names (#189, #190).

## 2026-08-19 — Launch hardening, portal chrome, role split

Previously filed under "Unreleased" while every item below was already live —
a public changelog saying "not yet released" about shipped behaviour is worse
than saying nothing.

### Changed
- **Workflow feedback for launch.** Portal layout shows URL-driven success/error toasts (e.g. missing account, chore created). Activity category filters and staff integration board show empty states with a clear reset. Transfer request list links back to open requests when a status tab is empty.
- **Staff admin URL feedback.** Layout-wide toasts after placements, check-ins, incidents, and spot changes — pathname-scoped so `?created=true` means the right message on the right page. Resident learning page confirms saved evidence and offers empty states with next steps.
- **Fleet AI provider for all surfaces.** Staff chat and form assist now use Groq → OpenRouter (OpenAI-compatible API). Anthropic removed. Same keys as other OrangeCat apps on the box.
- **Resident portal i18n (expenses, profile, transfer, preferences).** 181 new dictionary keys; `buildExpenseLabels`, `buildProfileLabels`, `buildTransferLabels`, `buildPreferencesLabels` and related helpers in `lib/i18n/portal-surfaces.ts`. Remaining portal pages and dashboard cards no longer read `PORTAL_LABELS` for resident copy.
- **Public positioning now matches the expanded product.** The public narrative no longer treats the software as only a placement or housing tool. It is framed through four operational pillars: Stability, Capability, Participation and Guidance.
- **Infrastructure SSOT.** Production is Postgres on Hetzner (`aoz_wohnen` on bitbaum). Docs, `.env.example` and `src/lib/db.ts` describe that host. A leftover laptop `.env` pointing at Neon is not the database. i18n dictionaries stay on the resident portal; staff UI stays German.
- **Resident portal chrome.** Header keeps brand, a compact language select, and an account dropdown (Profil, Einstellungen, Hilfe, Abmelden). Destinations moved into a **collapsible left sidebar** on desktop and the same accordion in the mobile Mehr sheet. Wohnung and Mitbewohner pages are gone from the menu — they had no profiles behind the names; old bookmarks redirect to Übersicht.
- **AOZ and WG are different surfaces of the same product.** On AOZ/AOZH the portal pins Übersicht, Melden, Regeln, Hilfe — not chores/expenses/votes. Login opens on the code first; email stays the other door. Matching opens in compact Top-3 mode.
- **Staff roles are no longer one ADMIN blob.** Betreuung, Sozialarbeit, Jobcoach and Freiwilligenarbeit each have a permission set; `ADMIN` survives only so existing rows and live JWTs resolve, and cannot be assigned to anyone new. What it used to grant now lives on two separate axes — `scope` (whose files may I open) and `isSystemAdmin` (may I reconfigure the product). Nav, invites, export/import and the algorithm page follow it. Existing JWTs keep working. (Liegenschaften joined later — see 2026-09-07.)
- **Complete languages are offered before a native speaker vouches.** A locale reaches the picker once every string is translated — Arabic, Ukrainian and Russian cleared that bar alongside German, English and French. Farsi, Tigrinya, Turkish, Albanian and Somali are in the repo and stay hidden until finished. Help, report and rules chrome are translated; the signed Hausordnung body stays German.
- **The org rule catalog now IS the signed AOZ Hausordnung.** The in-app
  AOZ tier of the rule book was rewritten against the official two-page
  Hausordnung every resident signs on paper (Stand Januar 2026). Materially
  corrected rules: visiting hours are 08:00–22:00 with **no overnight
  guests** (previously "with permission"), pets are **not permitted**
  (previously "with permission"), quiet hours now include the midday rest
  12:00–13:00 and Sundays/holidays. Amended rules bump their version, so
  every resident is asked to re-acknowledge exactly the wording that
  changed — nobody stays bound to text they never saw.
- **Real contact channels replace invented ones.** The portal help page and
  every "contact us" fallback now carry the channels from the signed
  document — Bewirtschaftung 044 415 67 31 / bewirtschaftung@aoz.ch
  (office hours 09:00–11:00, 14:00–16:00) and the out-of-hours emergency
  number 044 415 63 30 — sourced from a single new config
  (`src/lib/config/organization.ts`) instead of numbers hardcoded in labels.

### Added
- **Public roadmap and changelog routes.** Blog already existed; roadmap and changelog are now first-class public pages too, so product direction and shipped changes are readable from the site itself.
- **Integration research framework.** `docs/INTEGRATION-RESEARCH-FRAMEWORK.md` defines the broader scientific basis beyond housing alone: stability, capability, participation and guidance.
- **New blog post on the four-pillar model.** The public blog now explains why the product expanded beyond pure housing operations.
- New AOZ rules covering the previously missing Hausordnung sections: keys
  and entrance doors, unattended cooking, waste & recycling (Züri-Säcke,
  ERZ), daily airing, care of property & repairs, staff access &
  appointments, reachability & absence.
- "Sanktionen und Konsequenzen" section on the portal rule book — the
  enforcement ladder (warning → termination) is shown with the rules it
  enforces.
- Catalog guard test pinning the Hausordnung coverage and the
  non-negotiable rules (`src/lib/config/__tests__/house-rules.test.ts`).
- This changelog, the [roadmap](docs/ROADMAP.md) and the
  [engineering blog](docs/blog/README.md).
- **Learning records** on the resident profile — language tests, courses, informal learning, qualifications. Residents can add their own; Sozialarbeit and Jobcoach see a queue (`/learning`) and missing Deutsch tests.
- **Room-level matching.** Placement scores the Zimmer, not only the Wohnung average, and the fast-place action uses that bed.
- **Short intake** as the default: sleep, noise, directional cleanliness, smoking, languages, mobility first; the rest behind "Weitere Angaben".
- **Gebäudecode** on housing units — enough to group a Standort without a Building CRUD.
- **Pilot evidence** on the staff dashboard: baseline vs now for the mission KPIs.
- **Care team** on the resident file and in the portal: Wohnen/Betreuung, Sozialarbeit, Jobcoach — one named person per seat.
- **Care workspace** on the resident file: appointments (Zurich wall-clock) and catalog-driven work attributes per domain. Adding a field is a line in `CARE_ATTRIBUTE_CATALOG`, not a migration. Residents see team + upcoming appointments.
- **Learning achievements** in the portal: completed tests, courses, qualifications, volunteering and community-service hours, plus language activity offers next to existing Aktivitäten.

## 2026-08-13 — Real deployment + full-product demo

- The live instance switched to REAL mode: one actual shared flat
  (the pilot flat) under the `wg` brand, with the demo doors kept
  alongside via prefix-scoped daily reset (#37–#39, #43–#44).
- Reports route to the desk that can act on them: maintenance reports land
  on the maintenance board, conflicts on the incident ladder — residents
  still see one merged list (#43).
- One account, two roles: email+password credentials live on `Account`,
  optionally linked to both a staff and a resident identity (#40, #42).
- Admin megamenu navigation (#41).

## 2026-07 — Governance, expenses, identity

- Two-tier house rules (org floor + house rules), house decisions with
  quorum/threshold snapshots, and the conflict-resolution ladder (#19,
  #21, #24).
- Brand becomes config: `aoz` / `aozh` / `wg` presets, AOZ palette
  preserved byte-for-byte; flat/technical design language re-skin (#22,
  #30, #38).
- Shared expenses (integer Rappen, full-history balances, debt
  simplification), resident self-profiles with photos, apartment profiles
  (#35, #36).
- AI-assisted intake: fill the resident form from prose (#29, #31).
- CI: green PRs merge and deploy themselves; merge queue drains
  oldest-first (#18, #20, #25, #28).

## 2026-06 — Self-hosting and hardening

- Migrated off Vercel/Neon/Supabase to a self-hosted Hetzner box
  (2026-06-12); deploy on push to `master` (#15).
- Security, accessibility, DB performance and i18n hardening across four
  audit sweeps; env validation, `/api/health`, Sentry tagging, JWT schema
  validation.
- E2E gate made real and green (#14, #26).

## 2026-05-28 — Initial build

- Compatibility-based placement: config-driven resident/housing factors,
  directional cleanliness model, weighted scoring with blocking conflicts.
- Staff admin (residents, housing, placements, incidents, matching,
  maintenance) and resident portal (preferences, roommates, chores,
  reports, transfers).
- Jest + Playwright suites, mobile-first design system, German (Swiss) UI.
