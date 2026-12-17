import { notFound } from "next/navigation";
import { requireTrip } from "@/server/trips";
import { TripForm } from "@/features/trips/TripForm";
export default async function EditTrip({
  params,
}: PageProps<"/trips/[tripId]/edit">) {
  const { trip, role } = await requireTrip((await params).tripId);
  if (role === "viewer") notFound();
  return <TripForm key={trip.revision} trip={trip} />;
}
