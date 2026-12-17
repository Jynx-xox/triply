# Working on Triply

Read [PRD.md](PRD.md) for product scope, [README.md](README.md) for setup and [DEVELOPMENT.md](DEVELOPMENT.md) for local checks. Implement only the requested slice. Roadmap entries are future requirements, not permission to build features, provision resources or deploy them.

## Hard limits

- Keep operations at **$0** for personal use. Use Vercel Hobby, Supabase Free, SerpApi Free and policy-compliant OpenStreetMap access. No AI integrations, paid APIs, credit-backed trials, billable add-ons, overages or automatic upgrades. Do not add billing details.
- Treat free limits as ceilings shared by the whole account. Check existing usage and current terms before enabling any integration. If a design cannot stay free, stop that operation and explain the constraint. Never switch to a paid fallback.
- Never put external credentials in client code, public environment variables, browser storage, client props, URLs returned to users, logs, fixtures or version control. This includes Supabase publishable keys under Triply's stricter policy.
- Use real persisted data or clear empty and error states. No demo records, random prices or pretend success paths. Isolated test fixtures belong in tests only.

## Architecture

Use Next.js App Router with strict TypeScript and the `@/*` alias for `src/*`. Keep route files thin. Prefer React Server Components. Send minimal, typed serializable values to small Client Components for interactions.

| Location | Responsibility |
| --- | --- |
| `src/app/` | Layouts, pages, loading and error states, route handlers and global CSS. |
| `src/features/<domain>/` | Domain types, validation, pure rules and feature-specific components. Add a domain when needed. |
| `src/components/ui/` | Local shadcn/ui primitives. Shared compositions go in `src/components/`. |
| `src/hooks/`, `src/lib/` | Shared browser hooks and environment-independent utilities respectively. Keep secrets and provider clients out. |
| `src/server/` | Server-only authorization, services, data access and provider adapters. Isolate Supabase and SerpApi in their own folders. |
| `supabase/migrations/` | Ordered SQL migrations for schema, grants, row-level security (RLS), Storage policies and scheduled jobs. |
| `tests/` | Cross-module integration, authorization and end-to-end checks. Pure unit tests may live beside their modules. |

### Data access and security

1. Read secrets only inside modules marked with `import "server-only"`. Validate required variables when an integration runs. Use unprefixed environment variables from local or deployment secret stores. Never use `next.config.ts` to inline secrets.
2. Route browser data access through Next.js. Use request-scoped Supabase SSR clients, server-managed secure session cookies and verified identity. Authenticate and authorize every server action, route handler and download independently. Validate input, check origin for cookie-authenticated mutations and rate-limit costly requests.
3. Enforce trip membership and roles with RLS on all exposed tables and matching private Storage policies. Use user-scoped queries. Keep elevated keys out of ordinary requests and the scaffold. Restrict any future job privileges to the minimum required. Test access with unrelated accounts.
4. Use private buckets, opaque object names and validated file sizes and types. Authorize downloads before streaming. Keep private responses out of public caches. Redact tokens, provider query strings, travel details and document contents from diagnostics.
5. Check in migrations and regenerate database types with schema changes. Keep applied migrations immutable. Never change a hosted database or deploy as part of local setup.

### Cost controls for future integrations

The following figures are planning references. Recheck the linked provider pages and account dashboards at implementation and release time. Apply the lower of the verified free allowance and the configured local cap.

- [SerpApi Free](https://serpapi.com/pricing) lists 250 searches per month and 50 per hour. Use server-side `fetch` with fixed provider endpoints, bounded timeouts and normalized search criteria. Cache equivalent queries within freshness and provider rules. Reserve capacity atomically in PostgreSQL **before** each outbound attempt, including manual refreshes, retries and pagination. Deduplicate concurrent requests. Retain headroom for other usage. If capacity is unknown or exhausted, skip the call, show the last successful timestamp and report the pause. Back off on rate limits.
- Use [Supabase Cron](https://supabase.com/docs/guides/cron) for bounded batches of due watches. Authenticate scheduled requests with a dedicated secret held in [Vault](https://supabase.com/docs/guides/functions/schedule-functions) and the server environment. Make runs idempotent and deduplicate alerts. Disable jobs until limits and authentication are configured. Never run keep-alive jobs to defeat free-tier pauses.
- [Supabase Free](https://supabase.com/pricing) lists 500 MB of database space per project, 1 GB of file storage and 5 GB of egress. Account for cached egress separately. Limit uploads, prune obsolete observations and monitor usage across projects. Inactive projects can pause. Surface unavailability and preserve unsaved user input where safe.
- Use [Vercel Hobby](https://vercel.com/docs/plans/hobby) for [personal, non-commercial use](https://vercel.com/legal/terms). Budget builds, compute and transfer. Avoid duplicate schedulers, background polling and paid observability or notification services.
- Load Leaflet only in browser code. Follow the [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/) for visible attribution, browser identification and caching. Do not bulk download, prefetch or store public tiles for offline use. Cache only explicitly permitted trip data per user and expire it.
- Use Recharts with an accessible summary or table. Dynamically load maps and charts where needed to keep initial mobile bundles small.

## Development workflow

- Use Node.js 24 and npm. Keep `package-lock.json` consistent. Prefer the existing stack, document new dependencies and review generated shadcn code before adopting it. Honor local shell instructions, including the `rtk` prefix where configured.
- Use PascalCase for components, `use...` for hooks and descriptive names for domain functions. Avoid `any`, unchecked casts and duplicate business rules. Use integer minor units plus currency for money. Keep date-only values distinct from instants and preserve IANA time zones.
- Use Tailwind's mobile-first utilities and shared theme tokens. Prefer semantic HTML, visible focus and reusable controls with touch and keyboard alternatives. Provide loading, empty, error and offline states where relevant.
- Run `npm run check` before handoff. Add automated tests with the first behavior change. Cover permissions, rounding, time zones, concurrent edits, quota boundaries, retries and cache invalidation as relevant. Do not spend live search quota in automated checks.
- Review changed files for secrets, unrelated edits and generated artifacts. Report checks and limitations accurately. Update the PRD for changes to scope and the README for changes to setup.
