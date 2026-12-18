import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireTrip } from "@/server/trips";
import { requireAccount } from "@/server/session";
import { Ledger, type Entry } from "@/features/expenses/Ledger";
import { record } from "@/features/flights/model";

export default async function Expenses({
  params,
}: PageProps<"/trips/[tripId]/expenses">) {
  const { tripId } = await params;
  const { trip, role } = await requireTrip(tripId);
  const { client, user } = await requireAccount();
  const [{ data: people, error }, members] = await Promise.all([
    client
      .from("travelers")
      .select("id,name,member")
      .eq("trip_id", tripId)
      .order("name")
      .order("id"),
    client.from("trip_members").select("user_id").eq("trip_id", tripId),
  ]);
  if (error) throw Error("Travelers unavailable.");
  const counts = new Map<string, number>();
  for (const person of people)
    counts.set(person.name, (counts.get(person.name) ?? 0) + 1);
  if (members.error) throw Error("Membership unavailable.");
  const active = new Set(members.data.map((m) => m.user_id));
  const rows: Entry[] = [];
  for (;;) {
    const page = await client
      .from("expenses")
      .select("*,receipts(id)")
      .eq("trip_id", tripId)
      .order("spent_on", { ascending: false })
      .order("id")
      .range(rows.length, rows.length + 199);
    if (page.error) throw Error("Expenses unavailable.");
    rows.push(...page.data);
    if (page.data.length < 200) break;
  }
  const estimates: Record<string, number> = {};
  if (record(trip.estimates))
    for (const [k, v] of Object.entries(trip.estimates))
      if (typeof v === "number") estimates[k] = v;
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: trip.time_zone,
  }).format(new Date());
  return (
    <>
      <Link
        href={"/trips/" + tripId}
        className="mb-5 inline-flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} />
        {trip.title}
      </Link>
      <Ledger
        rows={rows}
        people={people.map((p, i) => ({
          id: p.id,
          self: p.member === user.id,
          included: !p.member || active.has(p.member),
          name:
            p.name +
            ((counts.get(p.name) ?? 0) > 1 ? " · " + (i + 1) : "") +
            (p.member === user.id
              ? " (you)"
              : p.member && !active.has(p.member)
                ? " (former member)"
                : ""),
        }))}
        path={"/trips/" + tripId + "/ledger"}
        base={trip.currency}
        budget={trip.budget_minor}
        estimates={estimates}
        revision={trip.revision}
        today={today}
        edit={role !== "viewer"}
        owner={role === "owner"}
      />
    </>
  );
}
