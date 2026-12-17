import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { itinerary } from "@/server/itinerary";
import { Builder } from "@/features/itinerary/Builder";

export default async function ItineraryPage({
  params,
  searchParams,
}: PageProps<"/trips/[tripId]/itinerary">) {
  const { trip, activities, role } = await itinerary((await params).tripId);
  const { id, start_date, end_date, time_zone, currency, revision } = trip;
  const selected = (await searchParams).activity;
  const target = activities.find((a) => a.id === selected)?.id;
  return (
    <>
      <Link
        className="mb-5 inline-flex max-w-full items-center gap-2 text-sm"
        href={"/trips/" + id}
      >
        <ArrowLeft className="shrink-0" size={16} />
        <span className="truncate">{trip.title}</span>
      </Link>
      <Builder
        key={target ?? id}
        target={target}
        trip={{ id, start_date, end_date, time_zone, currency, revision }}
        rows={activities}
        editable={role !== "viewer"}
      />
    </>
  );
}
