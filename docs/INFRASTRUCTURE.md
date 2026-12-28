Last verified: 2026-12-08

# Running AOZ Begleitung

The deployment register is [Loki's apps.conf](https://git.orangecat.ch/bitbaum/loki/src/branch/main/scripts/hetzner/apps.conf).
The [fleet deployment and merge rules](https://git.orangecat.ch/bitbaum/fleet/src/branch/main/AGENTS.md)
own the delivery process; this document records AOZ-specific checks.

## Production

Verified 2026-12-08 by SSH, systemd and PostgreSQL:

- Public host: https://aoz.orangecat.ch.
- App box: Hetzner `bitbaum` (`167.233.22.31`), per `apps.conf`.
- Runtime: `/opt/aoz-wohnen/app`, a symlink into `/opt/aoz-wohnen/releases/`.
- Service: `aoz-wohnen-app`, active at inspection.
- Database: `aoz_wohnen`, PostgreSQL 17 on the app box, loopback-only.
- Environment source: `/opt/aoz-wohnen/shared/.env`.
- Product preset: `NEXT_PUBLIC_BRAND=aoz`; sign-in: see [SIGN-IN.md](SIGN-IN.md).

The historical `aoz-wohnen` deployment and database addresses do not rename the
product. Read the current host and ownership from the register before operating.
Do not infer the production database from a laptop environment file.

## Delivery and verification

The previous GitHub Actions deployment description is superseded: fleet uses
Forge's `forge/verify` merge check and Gitea deployment path while GitHub Actions
is unavailable. Open a non-draft PR and follow the fleet procedure; do not merge
manually or dispatch the retired GitHub path as a recovery plan.

Loki's existing `deploy.sh` runs `apply-schema.sh` before building. Its guarded
schema step applies pending additive migrations and aborts on destructive changes
(verified 2026-12-08 against those scripts). Do not run a separate schema push.

After deployment, check the serving symlink's commit, the service, `/api/health`
and the changed client/staff journey. A healthy process alone does not prove
that a workflow works. `pnpm run verify` does not include `next build`; the
production build is a separate required check in this repository.

## Local development and simulated data

Use a dedicated local PostgreSQL database and `.env.example`. Keep it clearly
separate from production. A deliberate production tunnel must use the app's
own runtime configuration; never copy another client's credentials.

`pnpm db:seed:simulation --yes` inserts the protected simulated world;
`--reset --yes` removes it. Read the script and its world-isolation checks before
either action. The seed is not an automatic deploy step. Do not reset a shared
demo while people are using it. Simulation is separate from real onboarding;
real people use the account and claim-link flows documented in `AGENTS.md`.

## AI and languages

Provider selection is owned by [provider.ts](../src/lib/ai/provider.ts) and the
installed AI Kit; disclosure is owned by [ai-disclosure.ts](../src/lib/config/ai-disclosure.ts).
Do not copy provider lists, model identifiers or credentials into this document.
Keys belong to the client whose app they serve, as recorded by `apps.conf`.
AOZ does not offer OrangeCat sign-in (see the auth adapter). Cross-app key
sharing elsewhere requires explicit identity linking, consent and a supported
shared gateway; signing in does not itself transfer provider keys.

Staff surfaces have one language per installation (`staffLanguage` in the preset:
de, fr or en). Portal languages are defined in
[locales.ts](../src/lib/i18n/locales.ts), with formal address in client copy.
