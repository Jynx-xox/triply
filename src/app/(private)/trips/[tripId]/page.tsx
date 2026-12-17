import Link from "next/link";
import {
  ArrowLeft,
  Plane,
  BedDouble,
  Ticket,
  CalendarDays,
  ArrowRight,
  MapPin,
  UsersRound,
  Wallet,
} from "lucide-react";
import { requireTrip, roster } from "@/server/trips";
import { upcoming } from "@/server/itinerary";
import { upcomingBookings } from "@/server/reservations";
import { wallTime } from "@/features/reservations/model";
import { label } from "@/features/itinerary/model";
import { dates, locations, phase } from "@/features/trips/model";
import { planned } from "@/features/trips/sections";
import { TripActions } from "@/features/trips/TripActions";
import { Cover } from "@/features/trips/Cover";

export default async function Overview({
  params,
}: PageProps<"/trips/[tripId]">) {
  const { tripId } = await params;
  const { trip, role } = await requireTrip(tripId);
  const [members, activities, bookings] = await Promise.all([
    roster(tripId),
    upcoming(tripId),
    upcomingBookings(tripId),
  ]);
  const money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: trip.currency,
    currencyDisplay: "code",
  });
  const budget =
    trip.budget_minor === null
      ? "Not set · " + trip.currency
      : money.format(
          trip.budget_minor /
            10 ** (money.resolvedOptions().maximumFractionDigits ?? 2),
        );
  return (
    <div className="space-y-6">
      <Link
        href={trip.archived_at ? "/trips?view=Archived" : "/trips"}
        className="inline-flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} />
        My trips
      </Link>
      <div className="relative h-40 overflow-hidden rounded-3xl sm:h-56 lg:h-64">
        <Cover trip={trip} />
      </div>
      <header>
        <p className="mb-1 text-sm font-bold text-primary">{phase(trip)}</p>
        <h1 className="mb-5 text-3xl font-extrabold tracking-tight wrap-anywhere sm:text-4xl">
          {trip.title}
        </h1>
        <TripActions
          id={trip.id}
          role={role}
          revision={trip.revision}
          archived={!!trip.archived_at}
        />
      </header>
      <div className="grid gap-5 rounded-3xl border p-5 sm:grid-cols-2 lg:p-7">
        <section>
          <h2 className="trip-label">
            <CalendarDays />
            Travel dates
          </h2>
          <p className="font-bold">{dates(trip)}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {trip.time_zone.replaceAll("_", " ")}
          </p>
        </section>
        <section>
          <h2 className="trip-label">
            <MapPin />
            Destinations
          </h2>
          <p className="font-bold wrap-anywhere">
            {locations(trip).join(" → ")}
          </p>
        </section>
        <section>
          <h2 className="trip-label">
            <Wallet />
            Estimated budget
          </h2>
          <p className="font-bold wrap-anywhere">{budget}</p>
        </section>
        <section>
          <h2 className="trip-label">
            <UsersRound />
            Trip members
          </h2>
          <Link
            className="inline-flex items-center gap-2"
            href={"/trips/" + tripId + "/members"}
          >
            {members.length} {members.length === 1 ? "member" : "members"} · You
            ({role})<ArrowRight size={16} />
          </Link>
        </section>
      </div>
      <section className="rounded-3xl border p-5 lg:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">Itinerary</h2>
          <Link
            href={"/trips/" + tripId + "/itinerary"}
            className="trip-button primary"
          >
            Open itinerary <ArrowRight size={16} />
          </Link>
        </div>
        {activities.length ? (
          <ol className="mt-4 divide-y">
            {activities.map((activity, index) => (
              <li
                key={index}
                className="flex flex-wrap items-center gap-x-5 py-3"
              >
                <span className="text-sm text-muted-foreground">
                  {label(activity.day!)} · {activity.start_time?.slice(0, 5)}
                </span>
                <span className="font-bold wrap-anywhere">
                  {activity.title}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            No upcoming timed activities.
          </p>
        )}
      </section>
      <section className="rounded-3xl border p-5 lg:p-7">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">Upcoming reservations</h2>
          <Link
            className="trip-button"
            href={"/trips/" + tripId + "/reservations"}
          >
            <Ticket size={17} />
            Reservations <ArrowRight size={16} />
          </Link>
        </header>
        {bookings.length ? (
          <ol className="mt-4 divide-y">
            {bookings.map((b) => (
              <li
                key={b.id}
                className="flex flex-wrap items-center gap-x-5 py-3"
              >
                <span className="text-sm text-muted-foreground">
                  {wallTime(b.starts_local)} · {b.kind}
                </span>
                <Link
                  className="wrap-anywhere"
                  href={"/trips/" + tripId + "/reservations#" + b.id}
                >
                  {b.name}
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            No upcoming reservations.
          </p>
        )}
      </section>
      <div className="flex flex-wrap gap-3">
        <Link href={"/trips/" + tripId + "/flights"} className="trip-button">
          <Plane size={17} />
          Flight trackers
          <ArrowRight size={16} />
        </Link>
        <Link
          href={"/trips/" + tripId + "/accommodation"}
          className="trip-button"
        >
          <BedDouble size={17} />
          Accommodation <ArrowRight size={16} />
        </Link>
      </div>
      <section>
        <h2 className="mb-3 text-sm font-bold text-muted-foreground">
          Planned sections · Not yet available
        </h2>
        <div className="flex flex-wrap gap-2">
          {planned.map(({ path, title, icon: Icon }) => (
            <Link
              className="trip-button"
              key={path}
              href={"/trips/" + tripId + "/" + path}
              prefetch={false}
            >
              <Icon size={16} />
              {title}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
