# Water Operations Platform

React/Vite PWA for company-scoped water operations. Company identity and access
roles come from Supabase Auth and tenant membership, not from browser-stored
passwords or a client-controlled session.

## Local development

Requirements: Node.js 20.19+ or 22.12+ and npm.

1. Create a Supabase project and enable email/password authentication with
   email confirmation. Configure SMTP delivery, the production Site URL, and
   allowed redirect URLs for the app origin so confirmation links return to
   the application.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in an untracked
   `.env.local` file. Never put a service-role key in a `VITE_` variable.
3. Export and review the live schema, confirm that the migration assumptions
   match it, and take a tested backup. Apply
   [`supabase-migrate-safe.sql`](./supabase-migrate-safe.sql), then
   [`supabase-tenant-records.sql`](./supabase-tenant-records.sql), then the
   [`20261219000000_workspace_record_sync.sql`](./supabase/migrations/20261219000000_workspace_record_sync.sql),
   [`20261219000100_cashier_stock_only_sync.sql`](./supabase/migrations/20261219000100_cashier_stock_only_sync.sql),
   [`20261219000200_church_finance_idempotency.sql`](./supabase/migrations/20261219000200_church_finance_idempotency.sql),
   [`20261219000300_church_member_transfer_idempotency.sql`](./supabase/migrations/20261219000300_church_member_transfer_idempotency.sql),
   [`20261219000400_school_workspace_category.sql`](./supabase/migrations/20261219000400_school_workspace_category.sql),
   and [`20261219000500_organization_record_collections.sql`](./supabase/migrations/20261219000500_organization_record_collections.sql)
   to a staging project first. The first migration retains and locks legacy
   tables; the second creates tenant-scoped operational records and disables
   the old whole-document write path. The school-category migration backfills
   the existing registered category and prevents category changes afterward.
   Then apply
   [`20261220000200_require_school_category_registration.sql`](./supabase/migrations/20261220000200_require_school_category_registration.sql)
   so school settings cannot silently assign a category.
4. Deploy the application only after all eight base migrations and the school
   category enforcement migration have passed staging
   verification. Run `npm install`, then `npm run dev` for local development.
5. Register a verified account and create the first company workspace. School
   workspace registration asks the owner to choose exactly one of the ten
   categories. Workspace setup also asks for the owner's first and last name
   and saves it in the authenticated Supabase user profile. A school category
   cannot unlock another category; each requires its own workspace and
   subscription. Owners can create email-bound, single-use invitations in
   Company Settings. Invited staff must sign up with that email, verify it,
   then enter the invite code.

## Paystack subscription checkout

The platform subscription administrator configures monthly, yearly, and
lifetime prices per workspace in the Subscription Administration portal. A
zero price hides that checkout option. Workspace owners can pay through
Paystack instead of redeeming a manual activation token; successful payments
are verified server-side before the selected workspace subscription is
activated. Monthly and yearly payments are one-time charges for the selected
term; the app does not automatically charge a saved card.

Apply
[`20261220000100_workspace_subscription_payments.sql`](./supabase/migrations/20261220000100_workspace_subscription_payments.sql)
after reviewing it against the live subscription schema. Configure
`PAYSTACK_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_KEY` as server-only Netlify
environment variables, along with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
`PUBLIC_APP_URL` (Netlify's site `URL` can supply the public URL). Never use a
`VITE_` prefix for either secret. Set workspace prices in the admin portal
after applying the migration. Keep the existing manual token flow available
as a fallback.

## Workspace chat

Apply
[`20261220000000_workspace_messages.sql`](./supabase/migrations/20261220000000_workspace_messages.sql)
to enable membership-scoped, realtime workspace chat. The floating chat button
can be dragged to reposition it; its location is saved per user and workspace.

## Tenant-record migration and rollout

New operational reads and writes use `organization_records`, keyed by company,
product, collection, and record ID. Members can read company-shared records,
but can edit or delete only records created by their account. Owners can manage
all records for their company. The database RPC applies a batch atomically and
rejects stale record timestamps; clients cannot write directly to the table.

After applying the tenant-record migrations, an owner must sign in, verify the old company
document belongs to that organization, then use **Company Settings → Import
verified legacy records**. Imported records are marked owner-stewarded because
historic authorship cannot be established. The original `organization_data`
document is retained; imports are one-time, and conflicting IDs with different
content cause the transaction to fail instead of silently overwriting data.
The app locks edits and shows a migration warning while a legacy document is
waiting for owner approval.

Apply `20261219000500_organization_record_collections.sql` before syncing school
records so the database collection constraint accepts the school workspace
collections.

The migration does not automatically map rows from `pureledger_store`, other
legacy tables, or old device-only caches. Verify ownership and reconcile those
sources separately before production rollout. A pending local cache from the
previous whole-document sync model has no safe record-level baseline and will
not be uploaded automatically. Preserve it and reconcile it before clearing
browser storage or removing the old deployment. The explicit **Confirm replace
with cloud data** action is available only after downloading that pending cache
as a backup; it replaces the device cache with the fetched cloud baseline and
clears the stale tenant outbox marker.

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
newer cloud record. Records have a composite identity across organization,
product, collection, and record ID. If a network interruption or concurrent
retry produces an ambiguous or unique-key response, the app verifies the
authoritative cloud rows before marking the local queue synced. The sync
indicator reports a reconciled cloud write, not merely network connectivity.

Offline access can be enabled on a signed-in device with a 6-character
alphanumeric device PIN. Repeated characters and obvious ascending or
descending sequences are rejected. Existing vaults configured with an 8–12
digit PIN remain unlockable for compatibility. The app encrypts its offline
snapshot with AES-GCM using a key derived
from that PIN (PBKDF2); it never stores the account password. On sign-out, the
latest snapshot is encrypted and the ordinary plaintext cache is removed when
encrypted offline access is enabled.
Without encrypted offline access, sign-out is allowed with unconfirmed tenant
changes only when the current changes are verified in the durable local cache.
Those pending changes remain in plaintext on the device and retry after the
same user signs in with an internet connection. If local persistence cannot be
verified, sign-out is blocked to protect the only copy.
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

## Offline availability and sync

The service worker precaches the built application, including lazy-loaded
workspace bundles, so previously installed routes can open without a network
connection. The first visit/install still requires connectivity. Successful
authenticated Supabase table reads and read-only `get_*` RPC responses are
cached in IndexedDB per user and removed on sign-out; when IndexedDB is
unavailable, persistent browser storage is used as a fallback. Uncached reads
still require connectivity.

The PWA manifest uses the active workspace name while keeping a stable app
identity. Compatible browsers can refresh the installed launcher label from
that manifest; an existing installation may need to be reopened or reinstalled
before the new label appears. iOS home-screen names are generally fixed when
the shortcut is added, so remove and add the shortcut again there.

The existing tenant-record workflow stores local changes and a durable
tenant-scoped outbox in IndexedDB (or the persistent browser-storage fallback).
Pending changes are retained until the
atomic database write and a read-back of authoritative records are verified.
If the connection drops during a write, the app reads the tenant state again
before deciding whether the write completed; unverified changes remain
pending, and stale-record conflicts are not overwritten.

Each school workspace is bound to the single school-level category selected
during registration. Its subscription and records cover that category only;
additional categories require separate school workspaces and subscriptions.

The durable mutation sync workflow covers water records and, after applying the
workspace sync migration, school and product inventory/catalog records. Product
catalog edits remain manager/owner controlled. The follow-up migration allows
cashier inventory writes only for stock quantities; pharmacy batch metadata
remains catalog data. Authenticated reads may be available offline if previously
cached; first-time reads and uncached data still require connectivity. Church
role assignments and exact-count reads are cached for offline display; cached
roles may be stale until reconnection, and the server remains authoritative.
Queued writes can be rejected if access was revoked while offline. Church
CRUD operations on the offline allowlist are persisted and replayed: inserts
use stable IDs and conflict-safe upserts, while updates/deletes require a
cached `updated_at` and are rejected on stale-record conflicts. The app shows
pending writes and allows sign-out while retaining queued writes locally.
Church outbox items are scoped to the original user and replay when that user
signs in again; tenant changes are likewise kept in the pending local cache.
Pending data remains on the device until sync succeeds, so only sign out from a
device you trust. The finance idempotency migration adds
server-side receipts for creating transaction and transfer drafts; clients
reuse a request ID after an ambiguous response. These RPCs still require
connectivity and are not yet queued offline. The Church membership transfer
RPC is persisted offline with an optimistic local branch update and a
server-side request receipt, so replay after a network interruption is safe.
Finance posting/editing/voiding, role assignments, invitations, and other
Church RPC mutations remain online-only. Verify repeated requests, queued
transfers, and interrupted responses on staging before rollout.

Client page visibility is not a database authorization rule; company
membership and record ownership are enforced in PostgreSQL. New school and
product collection writes use explicit product/role allowlists; future
collections still require a schema and authorization review.
