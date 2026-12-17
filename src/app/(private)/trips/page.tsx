import Link from "next/link";
import { CalendarDays, MapPin, Plus } from "lucide-react";
import { requireAccount } from "@/server/session";
import { columns } from "@/server/trips";
import { dates, locations, phase } from "@/features/trips/model";
import { Cover } from "@/features/trips/Cover";

const views = ["All", "Upcoming", "Ongoing", "Past", "Archived"];

export default async function Trips({ searchParams }: PageProps<"/trips">) {
  const { client } = await requireAccount();
  const params = await searchParams;
  const view = views.find((v) => v === params.view) ?? "All";
  const query = client.from("trips").select(columns).order("start_date");
  const { data, error } = await (view === "Archived"
    ? query.not("archived_at", "is", null)
    : query.is("archived_at", null));
  if (error) throw new Error("Trips unavailable");
  const now = new Date();
  const trips = data
    .map((t) => ({ ...t, status: phase(t, now) }))
    .filter((t) => view === "All" || t.status === view);
  if (view === "All")
    trips.sort(
      (a, b) => Number(a.status === "Past") - Number(b.status === "Past"),
    );
  if (view === "Past" || view === "Archived") trips.reverse();
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">
          My trips
        </h1>
        <Link className="trip-button primary" href="/trips/new">
          <Plus size={18} />
          New trip
        </Link>
      </div>
      <nav
        aria-label="Filter trips"
        className="my-6 flex flex-wrap gap-x-4 border-b sm:gap-x-7"
      >
        {views.map((v) => (
          <Link
            key={v}
            href={v === "All" ? "/trips" : "/trips?view=" + v}
            aria-current={v === view ? "page" : undefined}
            className="border-b-2 border-transparent py-3 text-sm text-muted-foreground hover:text-foreground hover:no-underline aria-[current=page]:border-primary aria-[current=page]:text-primary"
          >
            {v}
          </Link>
        ))}
      </nav>
      {!trips.length ? (
        <section className="grid justify-items-center gap-3 rounded-3xl border px-4 py-14 text-center">
          <div className="mb-3 h-32 w-full max-w-72 overflow-hidden rounded-[50%]">
            <Cover />
          </div>
          <h2 className="text-2xl font-extrabold">
            {view === "All"
              ? "No trips yet"
              : "No " + view.toLowerCase() + " trips"}
          </h2>
          {view === "All" ? (
            <Link href="/trips/new">Plan a new trip</Link>
          ) : (
            <Link href="/trips">View all active trips</Link>
          )}
        </section>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3">
          {trips.map((t) => (
            <li key={t.id} className="min-w-0">
              <Link
                href={"/trips/" + t.id}
                className="block overflow-hidden rounded-3xl border text-foreground transition hover:border-primary hover:no-underline hover:shadow-md"
              >
                <div className="relative aspect-[5/2]">
                  <Cover trip={t} />
                </div>
                <div className="space-y-2 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate text-xl font-extrabold">
                      {t.title}
                    </h2>
                    {view === "All" && (
                      <span className="text-xs text-accent">{t.status}</span>
                    )}
                  </div>
                  <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <MapPin size={16} className="shrink-0" />
                    <span className="truncate">{locations(t).join(" → ")}</span>
                  </p>
                  <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <CalendarDays size={16} />
                    {dates(t)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
