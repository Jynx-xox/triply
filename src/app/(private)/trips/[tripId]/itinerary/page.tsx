import { TripTools } from "@/components/TripTools";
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
      <div className="mb-3 flex items-center justify-between gap-x-2">
        <Link
          className="inline-flex min-w-0 flex-1 items-center gap-2 text-sm"
          href={"/trips/" + id}
        >
          <ArrowLeft className="shrink-0" size={16} />
          <span className="truncate">{trip.title}</span>
        </Link>
        <TripTools id={id} />
      </div>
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
