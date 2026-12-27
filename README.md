# Water Operations Platform

React/Vite PWA for company-scoped water operations. Company identity and access
roles come from Supabase Auth and tenant membership, not from browser-stored
passwords or a client-controlled session.

## Local development

Requirements: Node.js 20.19+ or 22.12+ and npm.

1. Create a Supabase project and enable email/password authentication.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in an untracked
   `.env.local` file. Never put a service-role key in a `VITE_` variable.
3. Export and review the live schema, confirm that the migration assumptions
   match it, and take a tested backup. Apply
   [`supabase-migrate-safe.sql`](./supabase-migrate-safe.sql), then
   [`supabase-tenant-records.sql`](./supabase-tenant-records.sql) to a staging
   project first. The first migration retains and locks legacy tables; the
   second creates tenant-scoped operational records and disables the old
   whole-document write path.
4. Deploy the application only after both migrations have passed staging
   verification. Run `npm install`, then `npm run dev` for local development.
5. Register a verified account and create the first company workspace. Owners
   can create email-bound, single-use invitations in Company Settings. Invited
   staff must sign up with that email, verify it, then enter the invite code.

## Subscription payment function

Subscription checkout runs in the Supabase Edge Function
`subscription-payment`. For local function development, copy
`supabase/functions/.env.example` to `supabase/functions/.env`, set the Paystack
secret, legacy service-role JWT, and public application URL, then run
`supabase functions serve subscription-payment --env-file supabase/functions/.env`.
For production, add `PAYSTACK_SECRET_KEY`, `PUBLIC_APP_URL`, and
`PAYMENT_SERVICE_ROLE_KEY` under Supabase Dashboard > Edge Functions > Secrets,
then deploy with
`supabase functions deploy subscription-payment`. Supabase supplies the project
URL and API keys to the function runtime. The payment RPCs and their database
schema must already be installed in the project.

## Tenant-record migration and rollout

New operational reads and writes use `organization_records`, keyed by company,
product, collection, and record ID. Members can read company-shared records,
but can edit or delete only records created by their account. Owners can manage
all records for their company. The database RPC applies a batch atomically and
rejects stale record timestamps; clients cannot write directly to the table.

After applying both migrations, an owner must sign in, verify the old company
document belongs to that organization, then use **Company Settings → Import
verified legacy records**. Imported records are marked owner-stewarded because
historic authorship cannot be established. The original `organization_data`
document is retained; imports are one-time, and conflicting IDs with different
content cause the transaction to fail instead of silently overwriting data.
The app locks edits and shows a migration warning while a legacy document is
waiting for owner approval.

The migration does not automatically map rows from `pureledger_store`, other
legacy tables, or old device-only caches. Verify ownership and reconcile those
sources separately before production rollout. A pending local cache from the
previous whole-document sync model has no safe record-level baseline and will
not be uploaded automatically. The app labels this as legacy data needing
review; download the pending device backup before choosing to replace that
device's cache with the current cloud copy. Keep the downloaded file and
reconcile it separately before clearing browser storage or removing the old
deployment.

For production, rehearse backups and restores, role-based reads/edits/deletes,
cross-company isolation, concurrent stale updates, legacy import conflicts,
and offline recovery on a staging clone. Keep the old source tables and a
rollback deployment available until records are verified. The live schema and
data ownership mapping still require operator confirmation; no live migration
is run by the application. This design is not a capacity guarantee for millions
of companies: load-test the intended Supabase plan and query volume before
public scale.

## Validation

- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `npm audit`

## Data and security boundaries

Cloud data is isolated by `organization_id` and `product_id`, with
database-enforced membership and record ownership checks. Writes use an atomic
record-change RPC with per-record optimistic timestamps; a stale offline copy
is retained locally and reported as a sync conflict instead of overwriting a
newer cloud record. The sync indicator reports an acknowledged cloud write,
not merely network connectivity. The RPC accepts at most 10,000 record changes
and 8 MiB per request. If updating the migration for an existing deployment,
rerun `supabase-tenant-records.sql` so the function limit is updated; existing
servers keep the older limit until the SQL is applied.

Workspace sections are lazy-loaded. If a section cannot load because of a
network or deployment error, the app displays a recovery screen with a reload
action instead of leaving the entire workspace blank.

Offline access can be enabled on a signed-in device with a 6-character
alphanumeric device PIN. Repeated characters and obvious ascending or
descending sequences are rejected. Existing vaults configured with an 8–12
digit PIN remain unlockable for compatibility. The app encrypts its offline
snapshot with AES-GCM using a key derived
from that PIN (PBKDF2); it never stores the account password. On sign-out, the
latest snapshot is encrypted and the ordinary plaintext cache is removed.
Offline unlock gives access only to that device's local company copy; it does
not authenticate to Supabase, and edits remain local until the same account
signs in online. Pending changes are uploaded with revision checking; if the
cloud revision changed, the encrypted local copy is preserved for manual
reconciliation. A first-time account sign-in still requires internet access.

The device PIN is not recoverable. If it is forgotten, use online sign-in and
re-enable offline access; unsynced encrypted changes cannot be recovered
without the PIN. Browser storage can be cleared by the operating system, so
offline data should not be treated as the only copy of business records.
Unlocking with the device PIN is local-only, even if connectivity returns; sign
in with the account to resume cloud sync. Passkey/biometric unlocking is not
currently enabled. WebAuthn can invoke a device authenticator, but using its
result to derive an offline encryption key depends on browser and authenticator
support for the WebAuthn PRF extension, so a PIN fallback remains necessary.

Client page visibility is not a database authorization rule; company
membership and record ownership are enforced in PostgreSQL. The product
collection allowlist currently targets water operations; future independent
products need their own product-scoped schema and authorization review.
