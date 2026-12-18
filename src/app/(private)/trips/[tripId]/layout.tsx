import { requireAccount } from "@/server/session";
import { validId } from "@/server/trips";
import { redirect } from "next/navigation";
import { liveEnabled } from "@/server/live";
import { Live } from "@/features/collaboration/Live";

export default async function TripLayout({
  params,
  children,
}: LayoutProps<"/trips/[tripId]">) {
  const { tripId } = await params;
  if (!liveEnabled() || !validId(tripId)) return children;
  const { client } = await requireAccount();
  const { data } = await client
    .from("trip_sync")
    .select("stamp,revoked")
    .eq("trip_id", tripId)
    .maybeSingle();
  if (data?.revoked) redirect("/trips");
  return (
    <>
      {data && <Live key={tripId} trip={tripId} stamp={data.stamp} />}
      {children}
    </>
  );
}
