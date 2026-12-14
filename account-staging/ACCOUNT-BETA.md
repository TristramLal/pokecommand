# Invite-only PokéCommand account beta: release checklist

This candidate is not the Pages beta, the existing sample phone pilot, or private staging. Do not deploy before explicit approval for the new protected host. Do not touch the installed or live app, add invitees, enable migration, or send invitations as part of first hosting.

1. Build the reviewed commit and run the account and staging Node suites, the local mobile account browser check, the staging comparison browser check, and the existing live and beta suites. Use generated test data only. Record the exact SHA. Keep the working source and release history separate from public Pages.
2. With approval, provision only the distinct Worker and its new account storage binding using `wrangler.account-beta.toml`. Keep preview URLs off. Before activating a route, configure Access on all traffic, exact approved emails, and the new origin and audience. Do not reuse an older Worker's audience or store. Leave `ACCOUNT_BETA_ENABLED` unset until the intended Worker, storage, and access policy are verified. No public sign-up.
3. After enabling the intended protected route, verify a signed-out browser hits Access, an approved identity starts empty, and a generated entry and original photo reopen under that account in a second session. Confirm the alternate approved identity starts empty, migration routes remain disabled, and existing hosts and public files are unchanged. A browser fixture is not evidence that the hosted sign-in or installed iPhone version works.
4. If verification fails or there is a report of cross-account visibility or missing data, pause the account beta by setting `ACCOUNT_BETA_ENABLED=false` and confirm requests fail closed. Keep Access and the account storage intact. Do not delete, rename, or recreate the binding or revert to a different data namespace. The existing local PokéCommand stays available. Reopen only after confirming the fix against the same isolated store. People should keep their manual backup rather than depend on this beta as the only copy.

The read-only backup preview uses the saved account's revision; it never sends the chosen file, creates an import, or changes either collection. This checklist does not authorise a later public sign-in option or a transfer of existing collections.

## Before inviting a new person

Keep the current two logins and the shared pilot policy unchanged until an exact
new email is approved. For the account beta only, prepare a dedicated Access
policy with the exact approved addresses and a matching Worker allowlist.
Attach and verify that policy only on the account beta before enabling a new
user; do not edit the policy currently shared by the other pilots. If the
two allowlists disagree, require a match in both rather than granting broader
access. Do not send an invitation or enable signup without approval. A new
user should see an empty account, not sample or existing account data. Revoking
Access and Worker allowlist membership should stop reads and writes without
deleting data. Leave migration and the public Sign in entry out of this change.

For real device handoff, keep one backup off the device and check that the
intended account and the original app are clearly labelled. Before promising
hosted photo preservation, verify an original generated photo survives save,
reopen and export on the deployed Worker, in addition to the loopback tests.
