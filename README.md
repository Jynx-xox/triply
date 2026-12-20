# Triply

Triply helps individuals, families and friends plan a trip together. Organize days, monitor fares and stays, keep bookings private, split expenses and take a read-only plan offline. New accounts start empty.

[Run locally](#run-locally-without-a-hosted-account) · [Deploy](#deploy-to-vercel-hobby) · [Limits](#free-tier-limits) · [Audit](AUDIT.md) · [Development](DEVELOPMENT.md)

## Features

| Area | What you can do |
| --- | --- |
| Trips and accounts | Confirm email, recover a password, manage a profile, plan in local time, duplicate and archive trips. |
| Itinerary | Reorder activities by touch, mouse or keyboard, compare timeline and calendar views, find overlaps and place map pins. |
| Prices | Save flight and accommodation searches. With free tracking enabled, compare observations and get personal in-app drop alerts. |
| Bookings and costs | Link reservations to activities, store private documents and receipts, split multiple currencies and record settlements. |
| Sharing | Invite editors or viewers, revoke access, review history and optionally receive live updates. |
| Travel day | Install the PWA, download selected summaries, print and export JSON. |

## Architecture and technology stack

Next.js App Router and strict TypeScript run on Node.js 24. React Server Components load authorized data. Interactive components use Tailwind CSS, local shadcn/ui conventions, Lucide, Recharts and Leaflet. Sharp processes images. PostgreSQL enforces membership and revision checks alongside Next.js handlers. Supabase clients, keys and pricing requests stay on the server.

```mermaid
flowchart TD
    Browser["Browser / installed PWA"] -->|HTTPS and HttpOnly cookies| Web["Next.js · Vercel Hobby"]
    Browser -->|Explicit download| Local["IndexedDB · read-only summaries"]
    Browser -->|Service worker| Shell["Public offline reader and icons"]
    Browser -->|Map opened| Tiles["OpenStreetMap tiles"]
    Web --> Auth["Supabase Auth"]
    Web -->|User-scoped queries and RPCs| DB["PostgreSQL · RLS"]
    Web -->|Authorized streams| Store["Private Supabase Storage"]
    DB -->|Per-member signals| Live["Supabase Realtime"]
    Live --> Web
    Web -->|Event stream| Browser
    Cron["Supabase Cron + Vault"] -->|Authenticated POST| Worker["Next.js travel worker"]
    Web -->|Manual refresh| Worker
    Worker -->|Lease and atomic reservation| DB
    Worker -->|Verify Free, then search if reserved| Provider["SerpApi · Flights and Hotels"]
```

### Database relationships

The diagram shows the main foreign keys. The job ledger, lease, cooldowns and cache live in the private schema and span all trips. See [ordered migrations](supabase/migrations) for constraints, grants and policies.

```mermaid
erDiagram
    auth_users ||--|| profiles : initializes
    profiles ||--o{ trips : owns
    profiles ||--o{ trip_members : joins
    trips ||--|{ trip_members : includes
    trips ||--o{ trip_invitations : authorizes
    trips ||--o{ trip_history : records
    trips ||--o{ trip_sync : signals
    profiles ||--o{ trip_sync : receives
    trips ||--o{ activities : schedules
    trips ||--o{ reservations : contains
    profiles ||--o{ reservations : creates
    activities |o--o{ reservations : links
    reservations ||--o{ reservation_files : attaches
    trips ||--o{ travelers : lists
    trips ||--o{ expenses : records
    travelers ||--o{ expenses : pays
    expenses ||--o| receipts : attaches
    trips ||--o{ flight_trackers : tracks
    flight_trackers ||--o{ flight_prices : observes
    flight_trackers ||--o{ flight_follows : alerts
    profiles ||--o{ flight_follows : follows
    trips ||--o{ stay_searches : searches
    stay_searches ||--o{ stay_watches : monitors
    stay_watches ||--o{ stay_prices : observes
    stay_watches ||--o{ stay_follows : alerts
    profiles ||--o{ stay_follows : follows
```

### Capture portfolio screenshots

Use the [local test stack](DEVELOPMENT.md#local-verification) with disposable accounts. After `npm run check` and installing Chromium, run `TEST_SCREENSHOT=1 npm run test:local` in a POSIX shell. In PowerShell set `$env:TEST_SCREENSHOT='1'` before running `npm run test:local`. Inspect `.next/login.png` and `.next/audit-*.png` locally. For a clean mobile frame, capture the visible viewport at 390 × 800 to keep the fixed navigation at the bottom. Review names, email addresses, codes, links and booking details before publishing. Generated images are ignored by Git.

## Plan a trip

Sign in and choose **My trips → New trip**. Add up to 20 destinations in travel order, inclusive travel dates, a trip time zone, currency and an optional estimated budget. Choose a color theme or upload a JPEG, PNG or WebP up to 3 MB and 25 megapixels. Triply stores a cropped thumbnail and discards the original. Changing currency does not convert the amount.

**All** excludes archived trips. Upcoming, ongoing and past are determined by the current date in each trip’s time zone. Owners can archive, restore and permanently delete trips. Only owners change trip details and budgets. Any member can duplicate the trip settings and cover as a new private trip without copying membership, activities, trackers, reservations or attachments. The member count opens the roster.

## Install Triply and take a plan offline

Open Triply over HTTPS or on localhost. Choose **Settings → Install Triply** or use your browser’s installation menu. On iPhone and iPad, use **Share → Add to Home Screen** in Safari. Browser support varies. Open the installed app online before travel and save the plan in the browser or installed app you intend to use.

1. Open a trip or its itinerary and choose **Offline, print & export**.
2. Choose the itinerary, reservation summaries, or both. Addresses are optional. Select **Download for offline use** on a trusted device. Confirm the last sync time, then try opening **Downloads** in airplane mode.
3. Use **Refresh download** online to replace the saved copy with the same selections. To change sections, make a new selection and download again. **Remove download** also works offline. Each copy expires seven days after sync. Your browser may evict site data sooner.
4. Choose **Print itinerary** to print or save as PDF using the device print dialog. **Export JSON** saves a local file. Both fetch the current selection online without requiring an offline download. Each section supports up to 500 items. Larger sections show an error to prevent incomplete copies.

Anyone with access to this browser profile can read local plans. Use a private, trusted device. Trip titles, destinations, dates, time zones, activity titles, reservation names, types and times may be sensitive. Keep secrets out of names and addresses. No documents, confirmation fields, notes, booking links, credentials or map tiles are included. Downloads are read-only. Edits are never queued. Signing out clears Triply downloads in this browser. Membership and booking visibility are checked on reconnect. Disconnected devices cannot detect revocation immediately. Printed or exported copies must be removed separately.

## Plan together

1. Open the trip and select the link under **Trip members**. As owner, choose Viewer or Editor, then **Create link**. Copy the full link before leaving. Send it privately using your own messaging app. Anyone with the link can redeem it once within 48 hours. Revoke unused links here. Each trip can have ten active invitations.
2. Recipients open the link, sign in or register, then select **Join trip**. If sign-in takes longer than 30 minutes, reopen the link. Only accept links from someone you trust. Trip members see your display name.
3. Owners can change roles or remove members. Editors can manage activities, shared trackers, expenses and their own reservations. Viewers can read shared content. Each member controls their own price alerts. Non-owners can **Leave trip**. Historical expenses remain intact. Removing access cannot recall downloaded files or content already displayed.
4. **Recent changes** on the dashboard shows the latest five visible events. The members page shows up to 100. Live updates refresh an open trip. Pause or resume using the status button. Updates pause automatically after 15 minutes without keyboard or pointer input. If a form is open, finish or copy your edits before reloading. A stale save is rejected. Without live updates, refresh the page to fetch saved changes.

### Enable live updates

Apply [collaboration](supabase/migrations/20261218020000_collaboration.sql) after expenses, then apply [activity history](supabase/migrations/20261218021000_activity_history.sql). The collaboration migration adds only the per-member signal table `public.trip_sync` to `supabase_realtime`. Keep source tables and invitations out of the publication. No new credentials or messaging service are required.

For local use start Supabase with Realtime as shown below. For hosted use first check account-wide [Supabase Realtime usage and limits](https://supabase.com/docs/guides/realtime/quotas) and Vercel Hobby function usage. Only enable with spare free capacity. Set `TRIPLY_REALTIME=1` on the Next.js server and restart or redeploy. Verify **Live updates** appears on a trip and a second member sees a saved change. Each visible, unpaused trip tab holds a short-lived stream that reconnects automatically. Clear the variable and restart to disable streaming when capacity is low. Sharing, history and manual refresh continue to work.

## Build an itinerary

Open a trip and select **Open itinerary**. Owners and editors can add activities to any day or leave the date blank to save an idea under **Unscheduled**. Viewers can read, search and filter the plan.

- Expand a row for details, links and actions. Drag its grip to another position or day. Click the grip or press Enter to choose an exact date and position without dragging. Drop on a day heading to append. The timeline shows 14 days at a time. Use the date control to jump further.
- Select a day in **Calendar** to see the full list. Manual order is independent of clock time. Overlap warnings use the full itinerary even when a filter hides the other activity.
- Times use the trip's time zone. An earlier end time means the next day. Choose **Use duration** to enter elapsed minutes instead. Dates outside a shortened trip move to Unscheduled. Existing costs keep their recorded currency.
- Enter coordinates directly or choose **Pick on map**. **Map** shows saved locations and links. The [OpenStreetMap tile service](https://operations.osmfoundation.org/policies/tiles/) receives tile requests when a map opens. External address searches happen only when you follow a link. Triply uses no geocoding or routing service and does not prefetch offline tiles.
- Saving requires a connection to Triply and Supabase. Editing, ordering and browsing do not require map tiles. Reload if another editor has changed the plan.

## Track flight prices

Open a trip and choose **Flight trackers → Track a flight**. Owners and editors can save a route using three-letter IATA airport codes, a departure date, optional return date, 1–9 adult travelers, cabin, currency and a target price. Optionally restrict stops or enter up to ten comma-separated two-character airline codes. Trackers can be saved, edited, paused, resumed or deleted without a provider account.

Each successful check records the lowest usable price in the returned results. Round-trip searches show the quoted round-trip price with outbound segment details. Times use each airport's local time. Check fees, restrictions, dates and current availability on Google Flights before booking. The link opens an external search and shares its search criteria with Google. Prices can change or disappear.

Each member can follow a tracker. A drop from the previous successful observation creates an in-app alert, even above the target. The target marks affordable results separately. Changing search criteria starts a fresh comparison history. Changing only the target preserves it. Results are stale after 24 hours, when overdue, after an unsuccessful check or while inactive. See **Settings → Travel searches** for the shared allowance and last verification.

## Compare accommodation

Open **Accommodation** on a trip. Owners and editors can save a destination, 1–60 nights, up to 24 adults, 1–8 rooms and the currency. A configured search checks prices immediately, subject to the same cooldown and allowance as flights. Without credentials you can still save criteria for later.

The [Google Hotels API](https://serpapi.com/google-hotels-api) accepts adults without a room-count field. Triply divides adults evenly and searches for the occupancy of the fullest room, with at least one adult in each room and at most six. Three adults in two rooms therefore request a two-adult quote. Prices cover **one room for the full stay** including taxes and fees. Confirm rates and availability for all rooms separately.

Use **Save option** to compare properties in your trip. **Monitor & notify** enables scheduled checks and your own alerts for the search minimum or a specific saved property. A property is tracked by its provider identity within the original search. Only the first results page is checked. If the property is missing or its tax-inclusive total is absent, the previous history stays available. A manual refresh checks all saved options for that search. Each member can mute or read their alerts independently.

## Budget and expenses

On a trip, choose **Budget and expenses**. Use **Budget** to change the trip total and category estimates. Unallocated money is the difference between those plans. Remaining money subtracts actual expenses from the trip total. Reservation prices and itinerary estimates do not count as payments.

Owners and editors can add travelers without giving them accounts. Add an expense with its original currency and enter the value of one original currency unit in trip currency. The saved rate stays with that entry. The trip currency is locked while estimates or entries exist. Select the travelers for an equal split, enter exact original-currency amounts, or enter percentages totaling 100. Use **Balances** to see who owes whom and record payments already made in trip currency. No money moves through Triply.

Filters apply to the entry list. Analytics and balances always cover the whole trip. Current trip members can read all entries and receipts. Upload one PDF, JPEG, PNG or WebP up to 2 MB per expense, with a project limit of 50 receipts. Remove the receipt before deleting the expense or trip.

For an installation with reservation management, apply [the expense migration](supabase/migrations/20261218010000_expenses.sql) after the booking activity migration. It creates traveler records for existing members and reuses the private Storage bucket. No new credentials or services are required.

## Manage reservations

Choose **Reservations → Add reservation** for a flight, hotel, car rental, train, bus, restaurant or activity. Use the trip time zone. The dashboard lists the next three visible bookings. Select an existing activity to link it and optionally fill empty fields. For a shared booking within the trip dates, **Add to itinerary** creates a linked activity with its name, location and start time. End times less than a day later carry over too. Editing either record keeps the link without overwriting the other record.

By default the creator and trip owner can see the booking and files. Check **Share reservation and files** to let all current trip members read them, including viewers. Only the owner and creating editor can make changes. Removing access cannot recall a downloaded copy.

After saving, expand **Documents** to attach PDFs, JPEGs, PNGs or WebP images. Limits are 2 MB per file, 16 megapixels per image, 3 files per booking, 10 per trip and 100 per project. Images are re-encoded. PDF checks are structural and do not guarantee a safe document. Only open trusted files. Downloads go through the authenticated application. Remove files before deleting a reservation or trip so Storage can delete the underlying objects. No OCR service or additional credential is required.

Read [PRD.md](PRD.md) for scope, [AGENTS.md](AGENTS.md) for engineering rules and [DEVELOPMENT.md](DEVELOPMENT.md) for testing and Git.

## Run locally without a hosted account

Use Node.js 24, npm 11 and a running Docker engine. The Supabase CLI runs PostgreSQL, Auth, PostgREST and a local email inbox. Run on a trusted development machine. Keep Docker ports private and never deploy the CLI's local credentials.

1. Run `npm ci` at the repository root.
2. Start the local stack. The first start downloads containers and applies migrations. Keep the terminal output private. It can include local administrative credentials.

   ```sh
   npx --yes supabase@3.7.0 start -x imgproxy,studio,edge-runtime,logflare,vector,supavisor
   ```

3. On an existing stack apply pending changes with `npx --yes supabase@3.7.0 migration up --local`. If missing, copy `.env.example` to `.env.local` (PowerShell `Copy-Item .env.example .env.local`). Set the three variables below. Use `npx --yes supabase@3.7.0 status` to retrieve the **publishable** key privately. Never copy a secret or service-role key.
4. Run `npm run dev` and open [Triply](http://localhost:3000). Use this exact hostname for origin checks. A missing or invalid configuration disables sign-in. Restart the server after changing environment variables.
5. Register with a unique test email. Open the confirmation link from [local Mailpit](http://127.0.0.1:54324) in the browser where you registered. Reset emails use this inbox too. No real mail is sent by this local stack.
6. Stop Next.js with Ctrl+C and run `npx --yes supabase@3.7.0 stop` when finished. Local data persists between runs.

### Environment variables

| Variable | Local value | Hosted value |
| --- | --- | --- |
| `APP_ORIGIN` | `http://localhost:3000` | Exact HTTPS app origin without a trailing slash |
| `SUPABASE_URL` | `http://127.0.0.1:54321` | Project URL without a trailing slash |
| `SUPABASE_PUBLISHABLE_KEY` | Local publishable key | Project publishable key beginning with `sb_publishable_` |

Only the Next.js server reads these values. Do not use `NEXT_PUBLIC_`, paste keys into chat, commit local settings or supply elevated keys. Leave `SERPAPI_API_KEY` and `TRAVEL_JOB_SECRET` blank for local work.

## Optional hosted Supabase Free setup

Skip these steps for local development. No project is provisioned by the app.

1. Sign in to the [Supabase dashboard](https://supabase.com/dashboard). Check the organization's [Free plan allowances](https://supabase.com/pricing), current usage and available project slots. Select a **Free** organization, choose **New project**, set a database password in a password manager and select a nearby region. Stop if billing, a trial or an upgrade is required. Keep automatic upgrades and paid add-ons off.
2. Open **SQL Editor → New query**. Apply missing migrations once in order, including their transactions. Start with [identity and trips](supabase/migrations/20261217120000_identity_and_trips.sql), [trip management](supabase/migrations/20261217160000_trip_management.sql) and [itinerary](supabase/migrations/20261217190000_itinerary.sql). Then apply [flight monitoring](supabase/migrations/20261217210000_flight_monitoring.sql), [flight alerts](supabase/migrations/20261217211000_flight_alerts.sql), [fare publication](supabase/migrations/20261217212000_flight_publication.sql) and [flight guards](supabase/migrations/20261217213000_flight_guards.sql). Next apply [reservations and private Storage](supabase/migrations/20261217230000_reservations.sql), [accommodation and the shared scheduler](supabase/migrations/20261217231000_accommodation.sql) and [itinerary linking](supabase/migrations/20261217232000_booking_activity.sql) followed by [expenses](supabase/migrations/20261218010000_expenses.sql), [collaboration](supabase/migrations/20261218020000_collaboration.sql) and [activity history](supabase/migrations/20261218021000_activity_history.sql). Verify RLS on all public tables. Under **Storage → Buckets**, verify that `triply-documents` is private with a 2,000,000-byte limit. Never enable public access. Manual SQL does not populate the CLI migration ledger. Do not replay it with a linked CLI.
3. Under **Authentication → Sign In / Providers**, enable email and password, new signups and email confirmation. Disable anonymous sign-ins. Set minimum password length to 10, email link expiry to 900 seconds. Keep Auth rate limits enabled. Set **URL Configuration → Site URL** to the exact app origin.
4. Keep Supabase’s default confirmation and password reset emails. If you previously customized the templates to show only a numeric code, restore the default links using `{{ .ConfirmationURL }}`. Open the newest link in the same browser profile that requested it. Triply exchanges the one-time authorization code at the Site URL and redirects to your trips, a pending invitation or the new password form. If you confirmed on another device, sign in manually. For password recovery, request a fresh link in the browser you will use.
5. In **Connect** or **Project Settings → API Keys**, locate the project URL and publishable key. Set them only in the server environment as described above. For local testing with hosted Supabase keep the local app origin. For Vercel use a personal Hobby project and scope variables to the intended environment. Restart or rebuild after changes.
6. Verify signup, logout, login and recovery with a permitted mailbox. The [built-in Supabase email service](https://supabase.com/docs/guides/auth/auth-smtp) is rate limited and restricted to project team addresses. Do not grant administrative access to travelers for mail delivery. Use the local inbox for multi-user testing. External signups require separately verified, free-only SMTP capacity. No external SMTP service is configured.

## Enable flight checks on a personal deployment

These same steps enable accommodation checks. Existing flight installations reuse the same key, Vault entries, job and endpoint. Pause the job before upgrading, apply pending migrations in order, deploy the matching code and resume it after verifying free capacity. Do not create a second schedule. Check [Supabase usage](https://supabase.com/dashboard) before accepting uploads. The private bucket can use up to 300 MB of the account's shared storage budget. Allow room for other projects and download traffic.

The migrations install an **inactive** Supabase Cron job. Leave it off and both pricing variables blank to disable all SerpApi access. Setup requires one production database for the entire application.

1. Verify current [SerpApi Free limits](https://serpapi.com/pricing), remaining account usage, Supabase Free resources and [Vercel Hobby](https://vercel.com/docs/plans/hobby) capacity. Use only an active Free account with no billing details, trial, extra credits, automatic upgrades or paid overages. If unsure, leave checks off.
2. After applying all migrations, generate a unique secret with 32 random bytes encoded as hex in a password manager. In **Supabase → Vault**, add it as `triply_job_secret`. Add `triply_origin` with the trusted production HTTPS origin matching `APP_ORIGIN`, without a path, port or trailing slash. Confirm this is the final domain and does not redirect. Use the Vault UI to keep secrets out of SQL history.
3. In **Vercel → Project → Settings → Environment Variables**, add the same secret as `TRAVEL_JOB_SECRET` and the private key from your SerpApi account as `SERPAPI_API_KEY`. Scope both to Production only. Keep the provider key out of Supabase. Redeploy with the server variables and migrations in place. Manual refresh now uses the same budget as scheduled checks.
4. To enable automatic checks, run this in Supabase SQL Editor. To stop scheduling, use `false` instead. To disable manual access too, remove both optional server variables and redeploy.

   ```sql
   select cron.alter_job(jobid, active := true)
   from cron.job where jobname = 'triply-flight-check';
   ```

5. Confirm the job is active in **Supabase → Cron**. For a due tracker, check its last successful refresh and Settings after the next half-hour tick. A successful Cron invocation only queues the request. If no price appears, check the job status, secret match, deployment access, provider plan and quota. Never log headers, provider URLs or account responses.

Each tick processes at most one due search. Equivalent trackers share a result for one hour. Manual refresh is limited to once per user per five minutes and repeat attempts on the same query wait at least 15 minutes. Automatic intervals start at four hours and grow with demand and limited capacity. Archived and ended trips and past UTC departure dates are skipped.

Triply verifies the free plan and balance through the [non-billable Account API](https://serpapi.com/account-api) before reserving each [flight](https://serpapi.com/google-flights-api) or [hotel](https://serpapi.com/google-hotels-api) search. Missing or unverifiable account data stops searches. All travel attempts, including retries and failures, count toward **225 per provider period** and **45 per rolling hour**. At least 25 monthly and five hourly searches are held back from the provider balance. A second 225-attempt limit over 32 rolling days can delay replenishment after renewal. Keep other environments disconnected.

## Deploy to Vercel Hobby

1. Use a personal, non-commercial [Hobby team](https://vercel.com/docs/plans/hobby). Check team usage before building. For an existing connected project, open it and verify **Settings → Git** points at the correct repository and the Production branch is `main`. For a new installation, use **Add New → Project**, import your GitHub repository and select the repository root and Next.js preset. Decline trials and paid integrations.
2. Select Node.js **24.x**, install with `npm ci`, build with `npm run build` and leave the output directory on the framework default. The npm prebuild compiles the offline reader. A first deployment without variables can establish the stable HTTPS domain. Sign-in will be disabled.
3. Complete [Supabase setup](#optional-hosted-supabase-free-setup) using that stable domain. Under **Settings → Environment Variables** select **Production** only. Set `APP_ORIGIN` to the exact origin (for this repository, `https://triply-beta-jet.vercel.app`), `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Use the project's own origin for forks. Keep secrets off preview branches. See [.env.example](.env.example).
4. Leave `TRIPLY_REALTIME`, `TRAVEL_JOB_SECRET` and `SERPAPI_API_KEY` unset until their separate capacity checks pass. See [live updates](#enable-live-updates) and [scheduled searches](#enable-flight-checks-on-a-personal-deployment). A preview build cannot run travel checks when Vercel identifies it as a preview.
5. Choose **Deployments → latest production deployment → Redeploy** after variable changes. Subsequent merges to `main` deploy via Git. Wait for Ready and verify the production commit. Open the stable domain in a private window. Confirm that `/trips` leads to sign-in, the setup warning is gone, and `/manifest.webmanifest`, `/sw.js` and `/offline.html` load. Test an allowed email, sign out and confirm the trip and downloads are inaccessible. Use a second authorized test account to verify sharing and revocation before inviting travelers.
6. If a release fails, pause Cron and disable optional integrations. Restore a compatible known-good deployment in Vercel. Preserve the database and quota ledger. Use forward migrations for database corrections.

## Free-tier limits

Review the linked limits and account dashboards before enabling services. Budget across projects and deployments. Stop the affected feature when capacity is uncertain. The application has no checkout, upgrade or paid fallback path. Provider billing settings require separate verification.

| Provider | Limits relevant to this app | Operating rule |
| --- | --- | --- |
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) | 100 GB fast transfer, 10 GB origin transfer, 1 million CDN requests, 1 million function invocations, 4 active CPU hours and 360 GB-hours memory per month. [100 deployments per day](https://vercel.com/docs/limits). [Functions](https://vercel.com/docs/functions/limitations) default to 4.5 MB requests and limit non-streamed responses to 4.5 MB. | [Personal, non-commercial use](https://vercel.com/legal/terms). Count previews and builds. Live streams reconnect about every 50 seconds and consume function capacity. Disable streaming first if capacity runs low. |
| [Supabase Free](https://supabase.com/pricing) | Two active free projects, 500 MB database per project, shared CPU, 500 MB RAM, 1 GB file storage, 5 GB egress and 5 GB cached egress, 50,000 monthly active users. Free projects can pause after one inactive week. | Monitor database growth, Storage and egress. The document and receipt caps together permit 300 MB. Covers consume database space. Keep independent backups and allow for downtime. Never schedule keep-alives. |
| [Auth email](https://supabase.com/docs/guides/auth/auth-smtp) | Default mail is restricted to project team addresses and currently two messages per hour. | Public signup and recovery need separately verified free delivery. Invitations use manually shared links. |
| [Realtime](https://supabase.com/docs/guides/realtime/quotas) | [2 million messages](https://supabase.com/docs/guides/platform/billing-on-supabase) per month, 200 concurrent connections, 100 messages and 100 channel joins per second. | Only enable with headroom. Each active trip tab can consume a connection. Manual reload works when disabled. |
| [SerpApi Free](https://serpapi.com/pricing) | 250 searches per month, 50 per hour. Triply caps both engines together at 225 per period and rolling 32 days, 45 per rolling hour, subject to lower verified availability. | One production database and one dedicated Free key. Do not share keys across independent installations. The ledger cannot account for concurrent use elsewhere. |
| [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) | Best effort, no guaranteed capacity. Access can be blocked. | Visible attribution, origin referrer and normal browser caching. No bulk downloads, prefetch, proxy or offline tiles. Use manual coordinates and map links when unavailable. |

## Known issues and release checks

- A Ready deployment can serve the public interface with sign-in disabled. Hosted database migrations, email delivery and optional services need separate verification. See the [audit and release checklist](AUDIT.md).
- Quotes cover the first results page and can change. Hotel totals apply to one room. Recovery from account or rate-limit failures waits at least an hour. Failed searches consume reservations. There is no immediate retry loop.
- Offline access depends on browser storage, installation support and the device clock. A disconnected device can retain revoked summaries until expiry or reconnection. A JSON export or printout remains outside Triply's control.
- Test installation, safe areas, print and offline relaunch on the actual travel devices. Chromium emulation does not validate all mobile browsers.

## Commands

- `npm run lint` checks Next.js, React Hooks and TypeScript conventions.
- `npm run typecheck` generates route types and checks TypeScript.
- `npm run check` runs lint, type checking and the production build. No backend is needed to build.
- `npm start` serves a completed production build.
- `npm run test:local` runs the [local integration suite](DEVELOPMENT.md) after a build.

The UI uses Tailwind v4, shadcn/ui conventions, Lucide and locally bundled Manrope. Sharp processes covers on the server. Leaflet loads on demand in the browser. Playwright Core is a development dependency. No new credentials or paid services are needed.
