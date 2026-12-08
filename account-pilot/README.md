# PokéCommand account pilot

Invite-only sign-in and isolated trainer profiles and sample Pokémon lists. This is a separate Worker, not a build of the main app. It has no integration with the live GitHub Pages app, its browser storage, OCR, or the existing encrypted collection backup. **Do not use real collection data in the pilot.**

Cloudflare Access handles the login. The Worker accepts only the expected Access application, on the configured origin, for an authenticated human. It uses the Access user UUID (not the email address or a client-supplied ID) to select a separate SQLite Durable Object. Account pages are not cached. The sign-out link uses Access. A trainer removed and recreated in Access can receive a new user ID; do not rely on this pilot for long-term data retention.

## Test

Use Node 22+ with `node:sqlite` available:

```sh
node --test account-pilot/worker.test.mjs
npx --yes wrangler@4.171.1 deploy --dry-run --config account-pilot/wrangler.toml
```

The tests simulate Access's trusted runtime context with two throwaway identities and use real SQLite queries. They exercise account separation, sign-in requirements, stale profile writes and duplicate submissions. Deployed Access must be checked independently with two invited identities and one unauthenticated browser.

## Activate the pilot in Cloudflare

1. Create a **new** Workers & Pages project, `pokecommand-account-pilot`, using the repository's `account-pilot` branch and **the deploy command below**. Do not modify the existing collection backup Worker. Leave preview builds off. Do not enable any paid feature as part of the pilot.
2. On the **new Worker's Access tab**, protect this Worker. In the corresponding Zero Trust application's policies, allow only explicitly invited pilot email addresses. Do not add a bypass, service token or public sign-up. Enable the One-time PIN login method for the pilot if you want invitees to sign in with email codes. See [Worker Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) and [One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/).
3. Set two variables on the pilot Worker: `ACCOUNT_ORIGIN` to its exact HTTPS URL, without a trailing slash, and `ACCESS_AUD` to the Access application's Audience (AUD) tag. The Worker deliberately refuses every request without both. These values are not login credentials. Do not enter or share an API token, email code or Pokémon GO password.
4. Open the pilot from a signed-out browser: it should show the Access screen, not any account data. Sign in with two invited identities in separate browser profiles using different **sample** Pokémon and trainer names. Reload each, verify neither shows the other's records, and sign out. Disable access if any verification fails; do not invite more people until this passes.

From the repository root on the pilot branch, deploy via:

```sh
node --test account-pilot/worker.test.mjs && npx --yes wrangler@4.171.1 deploy --config account-pilot/wrangler.toml
```

The next phase is adding the tested sign-in to a separate full-app staging build and designing an explicit, verified and reversible copy from a local collection. Do not point the pilot at the private backup vault or migrate anyone's actual collection from this branch.
