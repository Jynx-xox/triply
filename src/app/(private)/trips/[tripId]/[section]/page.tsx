import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireTrip } from "@/server/trips";

import { requireAccount } from "@/server/session";
import { Members } from "@/features/collaboration/Members";
import { History } from "@/features/collaboration/History";

export default async function TripSection({
  params,
}: PageProps<"/trips/[tripId]/[section]">) {
  const { tripId, section } = await params;
  const { trip, role } = await requireTrip(tripId);
  if (section !== "members") notFound();
  const { client } = await requireAccount();
  const [members, links] = await Promise.all([
    client.rpc("member_list", { target: tripId }),
    role === "owner"
      ? client.rpc("pending_invitations", { target: tripId })
      : null,
  ]);
  if (members.error || links?.error) throw new Error("Members unavailable.");
  if (!members.data.length) notFound();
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

      <Members
        tripId={tripId}
        people={members.data}
        invites={links?.data ?? []}
      />
      <History id={tripId} />
    </>
  );
}
