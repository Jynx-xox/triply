import Link from "next/link";
import { ArrowLeft, BedDouble } from "lucide-react";
import { requireTrip } from "@/server/trips";
import { stayDrops, stays, staleStay } from "@/server/stays";
import { enabled } from "@/server/serpapi/worker";
import { amount, phase } from "@/features/trips/model";
import { displayTime } from "@/features/flights/model";
import { StaySearch } from "@/features/stays/StaySearch";
import { TripForm } from "@/components/TripForm";

export default async function Accommodation({
  params,
}: PageProps<"/trips/[tripId]/accommodation">) {
  const { tripId } = await params;
  const { trip, role } = await requireTrip(tripId);
  const [list, drops] = await Promise.all([stays(tripId), stayDrops()]);
  const base = "/trips/" + tripId,
    path = base + "/stays",
    edit = role !== "viewer";
  const configured = enabled(),
    eligible = !["Past", "Archived"].includes(phase(trip));
  const now = new Date(),
    today = now.toISOString().slice(0, 10);
  const saved = list.flatMap((s) =>
    s.watches.filter((w) => w.property).map((w) => ({ w, s })),
  );
  const unread = new Set(drops.map((d) => d.watch_id));
  return (
    <div className="space-y-6">
      <Link href={base} className="inline-flex items-center gap-2 text-sm">
        <ArrowLeft size={16} />
        {trip.title}
      </Link>
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
        Accommodation
      </h1>
      {edit && (
        <TripForm
          path={path}
          label={configured && eligible ? "Search & save" : "Save search"}
          fields={{ action: "search" }}
          primary
          className="trip-editor space-y-4 rounded-3xl border p-5 sm:p-6"
        >
          <label>
            Destination
            <input
              name="destination"
              defaultValue={trip.destination}
              required
              maxLength={120}
            />
          </label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            <label className="col-span-2 sm:col-span-3">
              Check-in
              <input
                name="arrival"
                type="date"
                required
                min={today}
                defaultValue={trip.start_date}
              />
            </label>
            <label className="col-span-2 sm:col-span-3">
              Check-out
              <input
                name="departure"
                type="date"
                required
                min={today}
                defaultValue={trip.end_date}
              />
            </label>
            <label className="sm:col-span-2">
              Guests (adults)
              <input
                name="guests"
                type="number"
                min="1"
                max="24"
                required
                defaultValue={2}
              />
            </label>
            <label className="sm:col-span-2">
              Rooms
              <input
                name="rooms"
                type="number"
                min="1"
                max="8"
                required
                defaultValue={1}
              />
            </label>
            <label className="col-span-2">
              Currency
              <select name="currency" defaultValue={trip.currency}>
                {Intl.supportedValuesOf("currency").map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-sm text-muted-foreground">
            Split guests evenly, up to six per room. Google Hotels via SerpApi
            quotes the fullest room only. Check availability for additional
            rooms separately.
          </p>
        </TripForm>
      )}
      {!configured && (
        <p className="rounded-2xl bg-muted p-4 text-sm">
          Live searches are disabled. Saved searches and history remain
          available. <Link href="/settings">Setup and shared allowance</Link>
        </p>
      )}
      {!eligible && <p>Checks are inactive for past or archived trips.</p>}
      {!!saved.length && (
        <section className="space-y-3">
          <h2 className="text-xl font-extrabold">Compare saved options</h2>
          <p className="text-sm text-muted-foreground">
            One-room stay totals including taxes and fees. Compare matching
            dates, occupancy and currency. Prices and availability may change.
          </p>
          <div className="divide-y rounded-2xl border">
            {saved.map(({ w, s }) => (
              <div
                key={w.id}
                className="grid gap-2 p-4 text-sm sm:grid-cols-[1fr_1fr_auto] sm:items-center"
              >
                <Link href={"#" + w.id} className="wrap-anywhere">
                  {w.name}
                  {w.offer?.rating != null && " · " + w.offer.rating + "/5"}
                </Link>
                <div>
                  {s.c.check_in_date} – {s.c.check_out_date}
                  <p>
                    {s.c.adults} per room · {s.rooms}{" "}
                    {s.rooms === 1 ? "room" : "rooms"} requested
                  </p>
                </div>
                <div className="sm:text-right">
                  <strong>
                    {w.offer
                      ? s.c.currency +
                        " " +
                        amount(w.offer.amount, s.c.currency)
                      : "Missing from latest results"}
                  </strong>
                  {s.checked_at && (
                    <p className="text-xs text-muted-foreground">
                      {displayTime(s.checked_at)}
                      {staleStay(
                        s,
                        configured && eligible && s.c.check_in_date >= today,
                        now.getTime(),
                      )
                        ? " · Stale"
                        : ""}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {!list.length && (
        <div className="rounded-2xl bg-muted p-8 text-center">
          <BedDouble className="mx-auto mb-3 text-primary" />
          No saved searches yet
        </div>
      )}
      {list.map((s) => (
        <StaySearch
          key={s.id}
          s={s}
          path={path}
          edit={edit}
          active={configured && eligible && s.c.check_in_date >= today}
          unread={unread}
          now={now.getTime()}
        />
      ))}
    </div>
  );
}
