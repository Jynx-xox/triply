import { MapPinned } from "lucide-react";
import { requireAccount } from "@/server/session";

export default async function Trips() {
  const { client } = await requireAccount();
  const { data, error } = await client
    .from("trips")
    .select("id,title,destination")
    .is("archived_at", null)
    .order("start_date");
  if (error) throw new Error("Trips unavailable");
  return (
    <>
      <h1 className="mb-8 text-4xl font-extrabold tracking-tight">My trips</h1>
      {data.length ? (
        <ul className="divide-y">
          {data.map((trip) => (
            <li key={trip.id} className="break-words py-5">
              <h2 className="text-xl font-bold">{trip.title}</h2>
              <p>{trip.destination}</p>
            </li>
          ))}
        </ul>
      ) : (
        <section className="rounded-3xl bg-muted px-6 py-20 text-center">
          <MapPinned size={42} className="mx-auto text-accent" />
          <h2 className="mb-2 mt-5 text-xl font-bold">No trips yet</h2>
          <p className="text-muted-foreground">
            Trips you own or join will appear here.
          </p>
        </section>
      )}
    </>
  );
}
