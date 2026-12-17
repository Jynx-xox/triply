import Link from "next/link";
import { ArrowLeft, ExternalLink, Plane } from "lucide-react";
import { requireTrip } from "@/server/trips";
import { drops, trackers } from "@/server/flights";
import { enabled } from "@/server/serpapi/worker";
import { TrackerControls } from "@/features/flights/TrackerControls";
import { History } from "@/features/flights/History";
import {
  cabins,
  stops,
  normalize,
  publicSearch,
  record,
  displayTime,
  states,
} from "@/features/flights/model";
import { amount, digits, phase } from "@/features/trips/model";

export default async function Flights({
  params,
}: PageProps<"/trips/[tripId]/flights">) {
  const { tripId } = await params;
  const { trip, role } = await requireTrip(tripId);
  const [list, events] = await Promise.all([trackers(tripId), drops()]);
  const canEdit = role !== "viewer",
    configured = enabled();
  const now = new Date().getTime(),
    today = new Date(now).toISOString().slice(0, 10);
  const props = {
    canEdit,
    currencies: Intl.supportedValuesOf("currency"),
    tripId,
    currency: trip.currency,
  };
  return (
    <div className="space-y-6">
      <Link
        className="inline-flex items-center gap-2 text-sm"
        href={"/trips/" + tripId}
      >
        <ArrowLeft size={16} />
        {trip.title}
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          Flight trackers
        </h1>
        {canEdit && (
          <TrackerControls {...props} key={list.length} active={configured} />
        )}
      </header>
      <p className="text-sm text-muted-foreground">
        Prices from Google Flights via SerpApi can change or sell out. Verify
        the fare, fees and availability before booking. Times are local to each
        airport.
      </p>
      {!configured && (
        <p className="rounded-xl bg-muted p-4 text-sm">
          Tracking is disabled. You can save searches now.{" "}
          <Link href="/settings">View setup and allowance</Link>
        </p>
      )}
      {!list.length && (
        <div className="rounded-3xl border p-12 text-center">
          <Plane className="mx-auto mb-4 text-primary" size={32} />
          <h2 className="text-lg font-bold">No tracked flights yet</h2>
        </div>
      )}
      {list.map(({ watch: w, prices }) => {
        const c = normalize(w.criteria);
        if (!c) return <p key={w.id}>Invalid tracker settings.</p>;
        const latest = prices.at(-1),
          details = latest && record(latest.details) ? latest.details : null;
        const diff =
          latest && latest.previous_minor !== null
            ? latest.amount_minor - latest.previous_minor
            : null;
        const money = (v: number) => c.currency + " " + amount(v, c.currency);
        const expired =
          c.outbound_date < today || ["Past", "Archived"].includes(phase(trip));
        const active = configured && !w.paused && !expired;
        const stale =
          !active ||
          !!w.last_issue ||
          Date.parse(w.next_check) <= now ||
          !w.checked_at ||
          now - Date.parse(w.checked_at) >= 86400000;
        return (
          <article
            id={w.id}
            key={w.id}
            className="min-w-0 space-y-5 rounded-3xl border p-5 sm:p-7"
          >
            <header className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-2xl font-extrabold">
                  {c.departure_id} → {c.arrival_id}
                </h2>
                <span className="text-sm font-semibold">
                  {w.paused
                    ? "Paused"
                    : expired
                      ? "Inactive"
                      : configured
                        ? "Active"
                        : "Saved"}
                </span>
              </div>
              <p>
                {c.outbound_date}{" "}
                {c.return_date ? "– " + c.return_date : "· One way"}
              </p>
              <p className="text-sm text-muted-foreground">
                {c.adults} adult{c.adults !== "1" ? "s" : ""} ·{" "}
                {cabins[Number(c.travel_class) - 1]} · {stops[Number(c.stops)]}{" "}
                {c.include_airlines && "· " + c.include_airlines}
              </p>
            </header>
            <div className="grid gap-4 rounded-2xl bg-muted p-4 sm:grid-cols-3">
              <div>
                <p className="trip-label">
                  Latest {latest && stale ? "· Stale" : ""}
                </p>
                <strong className="wrap-anywhere">
                  {latest ? money(latest.amount_minor) : "No price yet"}
                </strong>
                {diff !== null && (
                  <p className="text-sm">
                    {diff === 0
                      ? "No change"
                      : (diff < 0 ? "Down " : "Up ") + money(Math.abs(diff))}
                  </p>
                )}
              </div>
              <div>
                <p className="trip-label">Lowest recorded</p>
                <strong className="wrap-anywhere">
                  {latest
                    ? money(Math.min(...prices.map((p) => p.amount_minor)))
                    : "—"}
                </strong>
              </div>
              <div>
                <p className="trip-label">Target</p>
                <strong className="wrap-anywhere">
                  {money(w.target_minor)}
                </strong>
                {latest && latest.amount_minor <= w.target_minor && (
                  <p className="text-sm">At or below target</p>
                )}
              </div>
            </div>
            {details && (
              <div className="space-y-1 text-sm">
                <p className="font-bold">
                  {c.return_date ? "Outbound · " : ""}
                  {[
                    details.airlines,
                    details.duration && details.duration + " min",
                    details.stops === 0
                      ? "Nonstop"
                      : details.stops + " stop(s)",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {typeof details.departure === "string" && (
                  <p>Departs {details.departure}</p>
                )}
                {typeof details.arrival === "string" && (
                  <p>Arrives {details.arrival}</p>
                )}
              </div>
            )}
            <div className="space-y-1 text-sm text-muted-foreground">
              <p>
                Last successful refresh ·{" "}
                {w.checked_at ? displayTime(w.checked_at) : "Never"}
              </p>
              {active && (
                <p>
                  Next eligible check · {displayTime(w.next_check)} (subject to
                  allowance)
                </p>
              )}
              {w.last_issue && (
                <p role="status" className="text-destructive">
                  {states[w.last_issue] ?? "Last search failed."}
                </p>
              )}
            </div>
            {latest && (
              <>
                <History
                  points={prices.map((p) => ({
                    time: Date.parse(p.observed_at),
                    value: p.amount_minor / 10 ** digits(c.currency),
                  }))}
                  currency={c.currency}
                />
                <details>
                  <summary className="cursor-pointer text-sm font-bold">
                    Price history ({prices.length})
                  </summary>
                  <div className="max-h-60 overflow-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr>
                          <th>Checked</th>
                          <th>Price</th>
                        </tr>
                      </thead>
                      <tbody>
                        {prices
                          .slice()
                          .reverse()
                          .map((p) => (
                            <tr key={p.observed_at}>
                              <td>{displayTime(p.observed_at)}</td>
                              <td>{money(p.amount_minor)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            )}
            <a
              href={publicSearch(c)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm"
            >
              Search Google Flights
              <ExternalLink size={15} />
            </a>
            <TrackerControls
              {...props}
              key={w.revision}
              active={active}
              watch={{
                id: w.id,
                revision: w.revision,
                criteria: c,
                target: w.target_minor,
                paused: w.paused,
                following: w.flight_follows.length > 0,
                unread: events.some((e) => e.tracker_id === w.id),
              }}
            />
          </article>
        );
      })}
    </div>
  );
}
