# Triply production readiness

**Decision** — Suitable for a personal Hobby deployment with integrations disabled. Hosted sign-in and multi-user use remain gated on Supabase setup. The Vercel project showed Hobby, production branch `main` and no environment variables during the review. The public login page displayed the setup notice. No hosted database, paid feature, mail service or price search was enabled by this audit.

## Evidence

Run [the local checks](DEVELOPMENT.md#local-verification) on Node.js 24 with Docker, Supabase CLI, Mailpit and Chromium. The reviewed build passed `npm run check` (zero-warning lint, route generation, TypeScript and Next.js production build) and `npm run test:local` (14 passed, zero skipped). `npm audit` reported zero known vulnerabilities at review time. Node emitted a module-type warning when loading TypeScript directly in the test process.

| Area | Local evidence | Boundary |
| --- | --- | --- |
| Authentication | [Browser and API tests](tests/local.test.mjs) use real Supabase Auth, confirmation and recovery codes, session cookies across contexts, profile changes, logout and protected redirects. | Mailpit only. Hosted mail delivery and real-world token expiry remain unverified. |
| Trip management | Creation, editing, duplication, covers, time-zone categories, archive and deletion with multiple roles. | Test records only. No hosted changes. |
| Itinerary | Database ordering and conflicting saves, overnight and DST cases, keyboard, pointer and touch moves, reload and re-login. | Tile requests blocked during map testing. Live tile availability was not tested. |
| Flight and hotel tracking | Normalization, comparable results, invalid or missing prices, tracker controls, cached results, historical prices and per-member drop/read state. | [Worker transactions](tests/flight-worker.sql) and isolated parser/price fixtures. No live provider traffic or scheduled delivery. |
| Reservations | Activity links, sharing, upload limits, private downloads and revocation. | Image re-encoding and PDF structure checks do not establish malware safety. |
| Expenses | Integer conversion, rounding, split conservation, balances, settlement suggestions, browser edits and receipt access. | Rates are manual. No payment or rate provider is involved. |
| Collaboration | [Multi-user tests](tests/collaboration.mjs) exercise expiry, revocation, single-use redemption races, roles, stale versions and live updates. | Local Realtime and Next.js relay. Hosted streaming capacity remains unverified. |
| Offline | [Chromium](tests/mobile.mjs) checks manifest, shell allowlist, selection, offline reload, expiry, deletion, reconnect, refresh, logout and JSON download. The print callback is intercepted. | Physical installation, native print preview, screen readers, iOS and Android remain manual checks. |
| Accessibility and layout | Keyboard skip link on login and trips, keyboard ordering and mobile target/overflow checks at five viewport sizes. | Automated coverage and local screenshot review are narrower than a full WCAG audit. |

## Security and reliability findings

- [Catalog tests](tests/security.sql) passed for the 18 local public tables. They check RLS and anonymous table grants, private tables, definer search paths, membership writes, Storage and the Realtime publication. Behavioral tests verify unrelated, viewer, editor, former-member and owner access. Authorization relies on verified sessions, server-side checks and database policies.
- The private bucket is capped at 2 MB per object. Access flows through authenticated download handlers. Sharing a booking extends document access to current members. Receipts are shared within the trip.
- Invitations use single-use expiring secrets, fragment URLs, a short-lived HttpOnly handoff and database digests. Share links privately. The scheduled endpoint requires a server bearer secret and the database checks a Vault proof. Tests reject missing/invalid HTTP credentials with pricing disabled and a wrong SQL proof. Valid production bearer delivery remains untested.
- Hardened form sizes and shared checks, blocked framing and object embeds, restricted browser permissions and retained the stricter offline policy. The page policy does not limit all script execution. Credential-pattern scans of Git history and public bundles cannot prove the absence of every secret. Keep environment files and generated screenshots out of commits.
- Replaced one history query per flight tracker with ordered trip-wide pages. Parallelized independent traveler and membership reads, indexed duplicate names in memory and reduced download validation during navigation within a trip. No production latency benchmark was run.
- Removed an unused animation package, empty scaffold files and the catch-all trip section in favor of a dedicated members route. Added visible keyboard bypass navigation, preserved pending button names and protected short screens and display cutouts.

## Cost and failure controls

The [provider limits and setup checklist](README.md#free-tier-limits) describe the free allowances. Vercel Hobby was confirmed. Supabase and SerpApi account plans, usage, payment methods, automatic upgrades and overage settings were unavailable for verification. The repository contains no provisioning or billing workflow. Keep optional jobs off until the provider dashboards are checked.

1. The [server worker](src/server/serpapi/worker.ts) claims a two-minute singleton lease. It rejects nonproduction Vercel environments, missing secrets and unverified Free account information. Conflicting plan identifiers, paid credits and invalid renewal dates now fail closed.
2. The [shared SQL routines](supabase/migrations/20261217231000_accommodation.sql) lock the control row and reserve a unique token before the one permitted search. All engines and triggers share a ledger. The cap is 225 per provider period with a rolling 32-day guard and 45 per rolling hour. Lower balances and safety margins can stop searches sooner. The separate non-billable account check precedes a reservation.
3. The [race test](tests/quota-race.mjs) uses copies of the installed functions in an isolated local schema with test queue and Vault records. With 224 earlier flight attempts and a changed renewal date, five PostgreSQL sessions produced one lease and four busy responses. Five competing reservations for that lease produced one hotel reservation. A simulated crash and expired lease left the ledger at 225 and the next flight claim blocked.
4. Provider requests use one fixed host without redirect following or automatic retries. Timeouts are six seconds for account verification and twenty seconds for search. Failures retain reservations. The SQL suite checks manual throttling, cache reuse, a four-hour failure delay and a one-hour global block on account or rate-limit failures. New checks can resume within the caps. Future retries must reserve again.
5. Keep a single authoritative database. A second deployment with an independent ledger, a database restore that loses reservations or other consumers of the same key can invalidate global accounting. Pause jobs and reconcile usage before recovery. Review Vercel transfer, Supabase storage, database size, egress and stream usage regularly.

## Release gates

- Follow [hosted configuration](README.md#optional-hosted-supabase-free-setup) and [deployment](README.md#deploy-to-vercel-hobby). No new migration is required for these audit changes. Apply all pending migrations for a new installation.
- Verify the stable production domain, sign-in, an authorized mailbox, two-account isolation and private files. Check a physical device offline before relying on a download.
- Leave search keys absent and Cron inactive until free status and headroom are confirmed. A Vercel deployment check alone cannot certify Auth, database policies, mail delivery or external pricing.
