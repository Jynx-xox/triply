# Triply product requirements

**Status** — Email authentication, profiles, settings, trip management, member rosters, interactive itineraries, reservations, private attachments and optional flight and accommodation tracking are implemented. Trip budgets, expense splits, receipts and recorded settlements are implemented. Single-use invitations, role management, recent changes and optional live updates are implemented. Triply supports installation, selected read-only downloads, printable schedules and local JSON export. Unfinished sections are labeled and do not contribute placeholder dashboard totals.

## Purpose and audience

Triply gives a travel group one place to plan a trip, follow prices, keep reservations handy and settle shared costs. A solo traveler can use every planning tool without inviting anyone. Families can share a schedule and manage expenses for travelers without accounts. Friends can coordinate edits and see who owes whom.

Success means a traveler can answer four questions from a phone. What happens next in local time? Has a comparable fare or stay become cheaper? Where is my confirmation? What do I owe?

## Constraints

- Operating cost must stay at **$0** for personal use. Require free accounts only. No paid APIs, billable overages, automatic upgrades, AI integrations or features that depend on trial credits.
- Use real user entries and authorized provider results. Show empty, unavailable, stale and quota-limited states explicitly. Never fabricate records or infer a price drop from missing data.
- Keep every external API credential on the server. Default trips and uploads to private. Enforce permissions for reads, writes and downloads.
- Design for small touch screens first. Preserve the same tasks on larger screens. Support keyboard navigation, visible focus, labeled controls, accessible errors and text alternatives for maps and charts.
- Exclude direct booking, payment processing and commercial hosting. Display reference prices with source, currency and time checked. Availability and final prices can change.

## Planned releases and acceptance criteria

### 1. Private trips and collaboration

Registration and password recovery use single-use email links with same-browser session verification. Users can sign in again after signing out, resume a session on the same browser, edit their display name and select a light or dark theme. Protected pages require a verified identity. A new account starts with an empty trip list.

| Capability | Acceptance criteria |
| --- | --- |
| Accounts and trips | A signed-in traveler can create a trip with a title, ordered destinations, valid date range, time zone, currency, optional estimated budget and a themed or uploaded cover. Show upcoming, ongoing and past trips using local dates. Owners confirm archive and deletion and can restore archived trips. Any member can create a private copy without sharing it. Saved changes survive a new session. |
| Membership | Owners manually share single-use viewer or editor links that expire in 48 hours. They can revoke links, change roles and remove members. Joining requires sign-in and explicit confirmation. Non-owners can leave. Editors can change shared trip content, viewers can read it, and only owners manage settings, budgets and access or delete the trip. A traveler listed for expense splitting gains no account access. |
| Shared edits | Members see shared activity, reservation, expense and tracker changes on refresh or automatically with live updates enabled. Show recent changes with actor and time, respecting booking privacy and owner-only invitations. Concurrent edits to the same record preserve the newer saved version and offer the other editor a chance to reload or reconcile. Revoked members lose server access on their next request, including direct links. |

### 2. Itineraries, reservations and costs

- **Itinerary** — Add, edit, remove, move and reorder activities by day. Include places, notes and optional start and end times with local zones. Support overnight journeys and flag overlaps. Provide touch and keyboard controls for reordering. The ordered list works when the Leaflet map is unavailable. Map pins use saved coordinates and show OpenStreetMap attribution.
- **Reservations and documents** — Link a flight, stay or other booking to itinerary entries. Store confirmation details and optional private attachments. Allow explicit sharing with authorized trip members. Reject unsupported or oversized files before upload. An unauthorized traveler cannot retrieve a file by guessing its path. Removing a file removes access and cleans up storage.
- **Expenses** — Record payer, amount, currency, date and participants. Split equally, by exact amounts or by percentages. Preserve manual exchange rates and compare original charges in the trip currency. Shares must sum to the expense, including rounding remainders. Show net balances and suggested transfers in trip currency and record settlements without moving money. Editing or deleting an expense recalculates balances. Across participants the net sum is zero for each currency.

### 3. Price tracking and notifications

Flight tracking supports one-way and round-trip searches for 1–9 adults. Owners and editors manage shared trackers, including target price, airline and stop preferences. Members control their own alerts. Show the latest and lowest observed totals, change since the prior comparable observation, target status, outbound details where available, last success, staleness and an external search link. A price is a snapshot with no availability guarantee. Saving trackers and viewing history must work with external checks disabled. Accommodation monitoring compares a destination search or a specific saved property using the same occupancy, dates, currency and full-stay price including taxes and fees. For multiple rooms, search for the busiest room and clearly disclose this limitation. An absent property or incomplete quote cannot trigger a drop.

1. A traveler can start, pause and stop a flight or hotel watch. Save dates, route or property, travelers, cabin or room criteria and currency. Show the expected check cadence based on available free capacity.
2. Scheduled checks use SerpApi. Compare equivalent offers on the same total-price basis, including consistent fees and occupancy. A new or changed search establishes a baseline. Preserve genuine observations for a Recharts history view and readable table.
3. Notify opted-in travelers in the app once when a comparable total falls below the preceding valid total. Include old and new totals, difference, timestamp and a link to the watch. A retry, the first observation, an unavailable result or a currency mismatch produces no alert. Travelers can mute and mark alerts read.
4. Reserve every manual, scheduled and retry attempt atomically against one application-wide budget of at most 225 travel searches per provider billing period, shared between flights and accommodation. Respect lower provider limits, keep a safety margin and show the remaining allowance in Settings. When capacity runs out, pause requests, retain the last successful result and show when checking can resume if known. Expired trips stop consuming requests. Avoid promises of real-time monitoring.

### 4. Mobile, offline access and export

Support installation from compatible browsers, with a mobile navigation bar, comfortable touch targets and a tap alternative to dragging. Keep the interface usable at 320 CSS pixels and respect safe areas.

Offer opt-in, read-only access to a trip summary with a choice of itinerary, reservation summaries and addresses on a trusted device. Expire plans after seven days. Refresh only on request. Show the last sync time and offline status. After an online save, the traveler can reopen the plan in airplane mode. Recheck membership before refreshing on reconnect. Clear local data on sign-out, detected revocation, expiry or explicit removal. Explain that a disconnected device cannot receive immediate revocation. Exclude private files, confirmation codes, offline edits and map tile downloads from this first release.

Print the complete selected schedule or export it as a local JSON file on demand. Apply the same field restrictions as downloads. Keep print and export independent of offline storage.

## Release gates

- Exercise solo and shared journeys on a narrow phone viewport (320 CSS pixels), a larger screen and a keyboard. No essential action requires hover, dragging, color alone or a map.
- Check cross-trip isolation with two independent accounts. Include revoked invitations, private attachments, direct requests and stale edits.
- Verify that quota exhaustion, a paused backend or a provider outage causes no unexpected charges, false alerts or silent data loss. Previously saved offline content follows its local expiry policy.
- Use actual isolated test records for end-to-end verification. Keep test fixtures out of the running product. Record outstanding limitations before declaring any milestone complete.

## Decisions to revisit

Confirm the preferred notification channels beyond in-app alerts and review the seven-day download lifetime with travelers. Documents currently have a 2 MB per-file ceiling with three files per reservation. Any expansion must satisfy the same cost and privacy constraints. See [AGENTS.md](AGENTS.md) for engineering rules and quota sources.
