# Triply

Triply is a personal travel planner for individuals, families and friends. This repository contains the initial project setup. The home route is intentionally blank. No product features, sample data, external connections, migrations or scheduled jobs are active.

Read the [product requirements](PRD.md) for planned behavior and [engineering guide](AGENTS.md) for architecture, security and cost limits.

## Run locally

Install Node.js 24.x (see `.nvmrc`) with npm 11. From the repository root, run the following commands.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) or the URL printed by Next.js. The page should return HTTP 200 with the title **Triply** and no application content. Stop the server with Ctrl+C.

No environment file, API key, database, Docker installation or hosting account is required for this milestone.

## Check the project

| Command | Purpose |
| --- | --- |
| `npm run lint` | Run ESLint with TypeScript, Next.js Core Web Vitals and React Hooks rules. Warnings fail the check. |
| `npm run typecheck` | Generate Next.js route types and run strict TypeScript checks. |
| `npm run build` | Build the production app. |
| `npm run check` | Run lint, type checks and the production build in sequence. |
| `npm start` | Serve an existing production build locally. |

There is no product test suite yet. Introduce tests alongside the first feature. Use `npm ci` to reproduce dependencies from the lockfile.

## Project layout

```text
src/
  app/              Next.js App Router, root layout and global styles
  components/ui/    Local shadcn/ui primitives
  features/         Future trip, itinerary and other domain modules
  hooks/            Reusable client hooks
  lib/              Shared helpers, including cn() for Tailwind classes
  server/
    supabase/       Future server-side Auth, PostgreSQL and Storage access
    serpapi/        Future server-side pricing requests
supabase/migrations/  Future database schema, access policies and Cron jobs
tests/                Future integration and end-to-end checks
```

TypeScript resolves `@/*` to `src/*`. Tailwind CSS v4 uses PostCSS and theme variables in `src/app/globals.css`. The shadcn/ui CLI reads `components.json`. Inspect its configuration with `npx shadcn@4.24.1 info`. Add individual components only when needed. Leaflet, React Leaflet and Recharts are installed for later use.

## Future service setup

Skip this section until developing an integration. Copy `.env.example` to `.env.local` at the repository root, set only the values the integration needs and restart the dev server. In PowerShell, use `Copy-Item .env.example .env.local` if no local file exists.

| Server variable | Future use |
| --- | --- |
| `SUPABASE_URL` | Project URL from Supabase Free. |
| `SUPABASE_PUBLISHABLE_KEY` | User-scoped Supabase requests from the Next.js server. |
| `SERPAPI_API_KEY` | Server-side flight and hotel searches via native fetch on the free plan. |

Keep every key server-side, including the publishable key. Never use a `NEXT_PUBLIC_` prefix or commit local credentials. Regular requests require no administrative key. OpenStreetMap public tiles require visible attribution and cannot be downloaded for offline use.

Use only free plans. Before activating live services, verify account quotas, access policies and request limits in [AGENTS.md](AGENTS.md). For a future personal deployment, use Vercel Hobby with the Next.js preset, repository root, Node.js 24 and server environment variables scoped to the intended environment. Keep paid options and automatic upgrades disabled. No deployment is required for local development.
