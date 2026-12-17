import { TripForm } from "@/features/trips/TripForm";
import { requireAccount } from "@/server/session";

export default async function NewTrip() {
  await requireAccount();
  return <TripForm />;
}
