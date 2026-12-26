# Sign-in and sessions

AccountKit (`@bitbaum/accountkit`) is the only sign-in. It owns passwords,
passkeys, second factor, recovery, confirmation mails, sessions and their
screens. This app owns three things:

- **Which record a login holds** (`src/lib/auth/shared/identity.ts`): a login
  (`users`) maps to one staff record, one client record, or both, through
  `AccountIdentity`. An e-mail address never decides who somebody is.
- **What one session may open** (`AccountSessionScope`): a full sign-in opens
  everything the login holds. An administrator's borrowed view opens one
  colleague's staff side and is read-only on every path (`src/proxy.ts`). A demo
  persona opens its own side.
- **What a person may do** (`src/lib/auth/role-policy.ts`): role, scope,
  `isSystemAdmin` and site access are read from the rows on every request, so
  taking a right away works at once.

## Ways in

| Who | How |
| --- | --- |
| Anybody | `/register`, then `/start` opens their own area |
| A colleague | An administrator invites them; they open their claim link |
| A client with an existing file | Staff hand over a claim link from the file |
| The first administrator | `pnpm run db:seed:admin`, or the "Administrator access" workflow |
| A demo visitor | `/demo` and its access code, as a simulated persona |

Claim links are personal, single-use and valid for 14 days; only their hash is
stored (`src/lib/auth/claim-invites.ts`). Record codes such as `KL-…` are
identifiers. Nobody signs in with one.

## Sessions

One cookie, `aoz.session_token` (`__Secure-` on https), signed with
`BETTER_AUTH_SECRET`. A login that holds a staff record ends after
`SESSION_DURATION` idle seconds (8 hours by default).
`src/lib/auth/shared/session.ts` reads it for pages, routes and the proxy.

## Passwords from before AccountKit

They were imported as bcrypt hashes and stay valid (`legacyBcrypt` in
`src/lib/auth/shared/runtime.ts`), which is why `bcryptjs` is a dependency. The
tables `Account` and `AuthToken` are no longer read or written.
