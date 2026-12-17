# Triply

Triply is a personal travel planner with email authentication, private profiles and shared trip dashboards. New accounts start empty.

## Plan a trip

Sign in and choose **My trips → New trip**. Add up to 20 destinations in travel order, inclusive travel dates, a trip time zone, currency and an optional estimated budget. Choose a color theme or upload a JPEG, PNG or WebP up to 3 MB and 25 megapixels. Triply stores a cropped thumbnail and discards the original. Changing currency does not convert the amount.

**All** excludes archived trips. Upcoming, ongoing and past are determined by the current date in each trip’s time zone. Owners can archive, restore and permanently delete trips. Editors can change details. Any member can duplicate a trip as a new private trip without copying membership. A roster shows display names and roles. Invitations, itinerary, flights, accommodation, reservations and expenses are still planned.

Read [PRD.md](PRD.md) for scope, [AGENTS.md](AGENTS.md) for engineering rules and [DEVELOPMENT.md](DEVELOPMENT.md) for testing and Git.

## Run locally without a hosted account

Use Node.js 24, npm 11 and a running Docker engine. The Supabase CLI runs PostgreSQL, Auth, PostgREST and a local email inbox. Run on a trusted development machine. Keep Docker ports private and never deploy the CLI's local credentials.

1. Run `npm ci` at the repository root.
2. Start the local stack. The first start downloads containers and applies migrations. Keep the terminal output private. It can include local administrative credentials.

   ```sh
   npx --yes supabase@3.7.0 start -x realtime,storage-api,imgproxy,studio,edge-runtime,logflare,vector,supavisor
   ```

3. On an existing stack apply pending changes with `npx --yes supabase@3.7.0 migration up --local`. If missing, copy `.env.example` to `.env.local` (PowerShell `Copy-Item .env.example .env.local`). Set the three variables below. Use `npx --yes supabase@3.7.0 status` to retrieve the **publishable** key privately. Never copy a secret or service-role key.
4. Run `npm run dev` and open [Triply](http://localhost:3000). Use this exact hostname for origin checks. A missing or invalid configuration disables sign-in. Restart the server after changing environment variables.
5. Register with a unique test email. Read the confirmation code in [local Mailpit](http://127.0.0.1:54324). Enter the same email and code in Triply. Reset emails use this inbox too. No real mail is sent by this local stack.
6. Stop Next.js with Ctrl+C and run `npx --yes supabase@3.7.0 stop` when finished. Local data persists between runs.

| Variable | Local value | Hosted value |
| --- | --- | --- |
| `APP_ORIGIN` | `http://localhost:3000` | Exact HTTPS app origin without a trailing slash |
| `SUPABASE_URL` | `http://127.0.0.1:54321` | Project URL without a trailing slash |
| `SUPABASE_PUBLISHABLE_KEY` | Local publishable key | Project publishable key beginning with `sb_publishable_` |

Only the Next.js server reads these values. Do not use `NEXT_PUBLIC_`, paste keys into chat, commit local settings or supply elevated keys. Leave `SERPAPI_API_KEY` blank.

## Optional hosted Supabase Free setup

Skip these steps for local development. No project is provisioned by the app.

1. Sign in to the [Supabase dashboard](https://supabase.com/dashboard). Check the organization's [Free plan allowances](https://supabase.com/pricing), current usage and available project slots. Select a **Free** organization, choose **New project**, set a database password in a password manager and select a nearby region. Stop if billing, a trial or an upgrade is required. Keep automatic upgrades and paid add-ons off.
2. Open **SQL Editor → New query**. On a new project run [identity and trips](supabase/migrations/20261217120000_identity_and_trips.sql) followed by [trip management](supabase/migrations/20261217160000_trip_management.sql), once each including their transactions. If the first migration is already applied, run only the second. Verify RLS on all three tables. Manual SQL does not populate the CLI migration ledger. Do not replay it with a linked CLI.
3. Under **Authentication → Sign In / Providers**, enable email and password, new signups and email confirmation. Disable anonymous sign-ins. Set minimum password length to 10, email OTP length to 8 digits and expiry to 900 seconds. Keep Auth rate limits enabled. Set **URL Configuration → Site URL** to the exact app origin.
4. Under **Authentication → Emails → Templates**, replace **Confirm signup** with [confirmation.html](supabase/templates/confirmation.html) and **Reset password** with [recovery.html](supabase/templates/recovery.html). Save both. The forms expect the numeric `{{ .Token }}` value. Default link templates will not work.
5. In **Connect** or **Project Settings → API Keys**, locate the project URL and publishable key. Set them only in the server environment as described above. For local testing with hosted Supabase keep the local app origin. For Vercel use a personal Hobby project and scope variables to the intended environment. Restart or rebuild after changes.
6. Verify signup, logout, login and recovery with a permitted mailbox. The [built-in Supabase email service](https://supabase.com/docs/guides/auth/auth-smtp) is rate limited and restricted to project team addresses. Do not grant administrative access to travelers for mail delivery. Use the local inbox for multi-user testing. External signups require separately verified, free-only SMTP capacity. No external SMTP service is configured.

## Commands

- `npm run lint` checks Next.js, React Hooks and TypeScript conventions.
- `npm run typecheck` generates route types and checks TypeScript.
- `npm run check` runs lint, type checking and the production build. No backend is needed to build.
- `npm start` serves a completed production build.
- `npm run test:local` runs the [local integration suite](DEVELOPMENT.md) after a build.

The UI uses Tailwind v4, shadcn/ui conventions, Lucide and locally bundled Manrope. Sharp processes covers on the server. Playwright Core is a development dependency. No external font, map or pricing calls are made by this release.
