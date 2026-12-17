import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireTrip, roster } from "@/server/trips";

export default async function TripSection({
  params,
}: PageProps<"/trips/[tripId]/[section]">) {
  const { tripId, section } = await params;
  const { trip } = await requireTrip(tripId);
  if (section !== "members") notFound();
  const members = await roster(tripId);
  return (
    <>
      <Link
        href={"/trips/" + tripId}
        className="inline-flex max-w-full items-center gap-2 text-sm"
      >
        <ArrowLeft className="shrink-0" size={16} />
        <span className="truncate">{trip.title}</span>
      </Link>
      <h1 className="my-6 text-3xl font-extrabold tracking-tight wrap-anywhere">
        Trip members
      </h1>

      <ul className="divide-y rounded-2xl border px-5">
        {members.map((m, i) => (
          <li key={i} className="flex items-center justify-between gap-4 py-4">
            <span className="font-bold wrap-anywhere">
              {m.member_name || (m.is_self ? "You" : "Member " + (i + 1))}
              {m.is_self && m.member_name ? " (you)" : ""}
            </span>
            <span className="text-sm text-muted-foreground capitalize">
              {m.member_role}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
