# Developing Triply

Use [README.md](README.md) for local setup. Keep the application on the local stack for integration work. Never run tests against hosted accounts.

## Change workflow

1. Fetch `origin`, check `git status` and branch from current `main` for a focused change. Preserve existing user edits.
2. Keep SQL migrations under `supabase/migrations`. Add a new timestamped file for each schema change. Apply pending migrations locally with `npx --yes supabase@3.7.0 migration up --local`. Never reset a shared database.
3. Regenerate `src/server/supabase/database.types.ts` from the local schema. In PowerShell run `npx --yes supabase@3.7.0 gen types typescript --local --schema public | Set-Content -Encoding utf8 src/server/supabase/database.types.ts`. Format the result and review it.
4. Run the checks below. Review the staged diff, confirm `.env.local` is ignored and scan for secrets. Commit a focused change. Push the branch when requested and use a normal review and merge. Never force push.

## Local verification

Start the local stack and configure `.env.local` per the README. Leave port 3000 free. The test command starts and stops the built Next.js server automatically.

```sh
npm run check
npx playwright-core install chromium
npm run test:local
```

Skip the browser download if `TEST_CHROMIUM` points to an installed compatible Chromium executable. Tests create disposable accounts and mail in the local stack only. They leave local Auth users for inspection. Repeated runs can hit Auth rate limits. Wait for the limit to reset instead of disabling protection.

- The browser test uses real form submissions, Mailpit confirmation and recovery links, a fresh browser context with persisted HTTP-only cookies, profile edits, dark mode, logout, old and new passwords, protected routes and a cross-origin rejection.
- The database test uses four independent signed-in clients and one anonymous client through PostgREST. It checks isolation, forgery attempts, owner-only operations, editor updates, viewer restrictions, immediate revocation and deletion. Run this suite again after every policy change.
- The trip browser scenario exercises the trip lifecycle, upload and removal, private image access, archive cancellation, all dashboard routes, invalid dates, stale writes and direct requests from nonmembers, viewers and editors. Pure checks cover calendar boundaries and currency precision.
- Itinerary tests use simultaneous database requests to verify revision conflicts and role-based access, including revocation. They cover overnight activities, the spring daylight-saving gap, displaced activities and ordering. The Chromium scenario intercepts and blocks OpenStreetMap tiles, exercises the picker, pointer dragging and keyboard moves, and verifies the saved plan after a new sign-in.

The local suite runs [catalog assertions](tests/security.sql) against grants, RLS, definer search paths, the private bucket and the Realtime publication. The [quota race](tests/quota-race.mjs) copies the installed lease and reservation functions into a randomly named local schema. Five independent PostgreSQL sessions compete for a lease and then the last slot. Only the test schema is dropped on completion. No external request is involved.

## Flight monitoring

Apply all four flight migrations in timestamp order. Keep the local Cron job disabled, Vault unconfigured and both pricing environment variables empty. The local test command requires Docker access to `supabase_db_triply`. It runs [transaction tests](tests/flight-worker.sql) inside a rollback with a disposable Vault secret, checks normalization and partial responses, and exercises tracker controls, read access, revocation, chart rendering and personal alerts in the local application. Price fixtures exist only in tests. Never use a live provider key for verification.

Trip members read current observations through RLS. Use `manage_flight` for membership-checked, revision-checked writes, including each member’s own notification preferences. A change in canonical search parameters creates a new baseline. The read cursor and a unique observation per tracker and timestamp prevent repeat alerts. A target-only edit preserves the baseline.

The manual endpoint verifies origin, session, trip role and tracker. The scheduled endpoint accepts only the configured job bearer secret. Both use the same worker, which claims a two-minute database lease, checks the provider account and commits a reservation before one bounded outbound search. Publish only under the matching lease. A crash consumes any reservation and leaves the lease to expire. Never bypass the shared ledger for new engines, retries, additional result pages or return-leg details. Preserve the 32-day guard across provider renewal changes and do not issue a search if allowance verification fails.

## Accommodation and reservations

After the flight migrations apply `20261217230000_reservations.sql`, `20261217231000_accommodation.sql` and `20261217232000_booking_activity.sql` in that order. Restart the local stack using the README command if it was started without Storage. No new environment variables are needed. Migrations are forward-only. To roll back functionality, disable the scheduler and use a corrective migration, retaining existing data and provider reservations.

The existing flight-named RPCs and Cron job service both engines. `private.travel_queue` selects the oldest eligible search. A stay with no monitored options is eligible only for a manual check. Destination, dates, adults in the fullest room and currency form its provider key. Party and room counts remain on the trip. The worker stores only normalized totals, hashed property identities, names and optional ratings. Missing results never create a zero price. An empty property identifier tracks the lowest comparable search total.

Reservations use wall times in the trip zone and a composite foreign key that prevents links across trips. Their own revision protects edits. `schedule_booking` requires a shared, unlinked reservation and the trip revision, and uses the existing activity transaction. File visibility follows booking visibility under RLS. The upload path reserves a bounded slot under a transaction lock and uses its opaque ID as the Storage key. Delete objects through the Storage API before deleting metadata. If a transfer is interrupted, remove any incomplete attachment from the booking and retry. Never make the bucket public.

The local suite exercises cache reuse, quota exhaustion across engines, missing prices, alert read state, private and shared Storage access, revocation, PDF downloads, upload limits, itinerary links in both directions and mobile layouts. Keep fixtures confined to the local test stack.

## Expense verification

Apply `20261218010000_expenses.sql` after booking activity linking. Keep the existing private bucket. Expense and receipt reads require membership. Owners and editors write entries, with expense revisions for edits and the trip revision for budget changes. Traveler IDs belong to one trip and survive membership removal for historical accounting. Revoke access by removing membership.

The pure rules in `src/features/expenses/math.ts` use integer minor units, exact decimal rates and BigInt intermediates. Round once to the nearest trip minor unit, with halves rounded up. Allocate that total by largest fractional remainder, breaking ties by ascending traveler ID. Percentages use basis points. Positive balances are credits. Match largest outstanding debts to credits in deterministic order. Recorded transfers reduce balances without changing expenditure. Run `npm run test:local` for conversion, split conservation, suggested payments, browser and receipt isolation tests.

## Itinerary persistence

Apply `20261217190000_itinerary.sql` after the trip management migration. The table is read-only for clients under membership RLS. Send writes through the same-origin Next.js activity endpoint. Its caller-scoped client invokes `change_activity`, a fixed-search-path function that checks the caller's membership, locks the trip and membership, and requires the displayed trip revision. All trip and itinerary writes use the same revision. A stale request gets a conflict response and cannot overwrite a newer change.

Positions are one-based within each local date or the single unscheduled group. The deferred unique constraint treats null dates as equal. Moves close the source gap before opening the final destination slot. A duplicate gets a new ID and the next position. A date edit appends to the new day. Shortening trip dates preserves displaced entries at the end of Unscheduled.

Wall times are relative to the trip's IANA zone. PostgreSQL resolves actual instants for comparisons, including when the trip zone changes. A skipped local time fails validation. Repeated times use PostgreSQL's default standard-time interpretation. An earlier end time crosses midnight. A duration adds elapsed minutes instead. A start without a finish is treated as a point for overlap warnings. Unscheduled activities retain optional wall times without occupying a calendar interval.

Only load Leaflet in the browser on explicit map use. Keep the visible attribution and origin-only tile referrer. Browser cache headers are respected. Do not add automated tile prefetches, address lookups or offline tile storage.

## Collaboration

Apply `20261218020000_collaboration.sql` and then `20261218021000_activity_history.sql` after expenses. The activity history trigger ignores position-only shifts of neighboring rows. Keep writing `day` for the target of each move. If Realtime was excluded, stop Supabase without resetting it and restart using the README command. The integration suite enables the relay on its own Next.js process. Verify single-use concurrent redemption, expiry, cancellation, stale member versions, owner protection, leaving and revocation with separate authenticated clients. Chromium checks actual live updates and removal on an open trip.

Use `issue_invitation`, `accept_invitation`, `revoke_invitation` and `change_member` for writes. Never grant membership DML directly. Treat the link fragment as a bearer secret. Only its digest is persisted in the database. The join page removes the fragment and can carry it through authentication in a short-lived HttpOnly cookie. Never log the request body or include links in activity history.

The server subscribes to the signed-in user's RLS-scoped `trip_sync` row using Supabase Realtime and relays opaque changes over a same-origin event stream. Re-read the stamp after subscribing to catch missed changes. Removal leaves a frozen revocation signal. No further changes reach that user. Reload data under the current session and retain optimistic revisions for writes. Limit history to 100 events per trip. Keep private booking events visible only to their creator and the owner. Never put confirmation codes, filenames, personal notification settings or invitation secrets into history.

## Boundaries

`src/proxy.ts` refreshes session cookies. Server pages and mutations verify identity through Supabase Auth independently. Form POSTs require the exact configured Origin. Private responses use no-store caching. The theme preference is separate from authentication. Supabase redirects to the site root with a single-use PKCE code. Exchange it on the server and redirect immediately to a clean URL. Never log callback URLs or email links. Password changes require a verified recovery session and a matching short-lived HttpOnly cookie.

The Auth insert trigger creates a private profile. The trip insert trigger creates the owner membership from the server identity. Column grants prevent changing ownership or rewriting membership IDs. A private, fixed-search-path role lookup avoids recursive RLS. Keep the private schema outside the Data API.

| Action | Owner | Editor | Viewer | Nonmember |
| --- | --- | --- | --- | --- |
| Read trip and roster | Yes | Yes | Yes | No |
| Update itinerary, expenses and shared trackers | Yes | Yes | No | No |
| Duplicate as a new private trip | Yes | Yes | Yes | No |
| Archive and restore | Yes | No | No | No |
| Change trip settings and budget | Yes | No | No | No |
| Leave trip | No | Yes | Yes | No |
| Manage invitations and non-owner memberships | Yes | No | No | No |
| Delete trip | Yes | No | No | No |

Each account can only read and edit its own profile row. The roster function exposes display names and roles to current members of that trip. Only the display name is editable. The signed-in identity supplies the profile ID.

The first destination uses the original column. The ordered stops array holds additional destinations. Dates are date-only values. Use the trip time zone to determine today's date and integer minor units for budgets. Updates and deletions match the displayed revision. The database increments it on every update. Copies use a caller-scoped insert-select and the original owner trigger assigns the new trip to the caller.

Covers are small JPEG thumbnails persisted alongside the trip under the same RLS. This keeps copies and deletion atomic. Sharp strips metadata and bounds each thumbnail to 66 KB before Base64 encoding. List and dashboard queries omit the bytes. The private cover endpoint returns only images the requesting user can read. Monitor database space and egress on the free tier.

## Mobile and offline verification

Run `npm run build` before `npm run test:local`. Use the npm scripts in development and hosting so the existing TypeScript compiler builds the standalone reader from `src/features/offline/*.ts` into ignored `public/offline/`. Use the production build for install and offline tests. No new Supabase migration, provider or environment variable is needed.

Keep the shell independent of Next.js session cookies. The worker only stores the specific public files in `public/sw.js`. Bump its cache version when changing a shell asset. Never include a server-rendered page, RSC payload, API response, external tile, cover or document. The download endpoint verifies origin, user and membership with a request-scoped client and queries only summary fields under RLS. The reader uses IndexedDB and renders text using DOM text nodes. Refresh, print and export always request authorized data.

The Chromium suite audits public and authenticated pages at 320 × 800, 390 × 800, 667 × 375, 768 × 800 and 1024 × 360 CSS pixels. It exercises the skip link, touch drag, keyboard and mouse moves, service worker control, offline navigation, content selection, the print handler and JSON output, refresh, deletion and cross-tab logout. On a physical device, install via the platform menu, download a plan, quit and launch in airplane mode, then reconnect and recheck the plan. Verify the system print preview and safe areas in both orientations.
