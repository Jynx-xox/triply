import { requireAccount } from "@/server/session";
import { displayTime } from "@/features/flights/model";
export async function History({
  id,
  limit = 100,
}: {
  id: string;
  limit?: number;
}) {
  const { client } = await requireAccount();
  const { data, error } = await client
    .from("trip_history")
    .select("id,actor,summary,occurred_at")
    .eq("trip_id", id)
    .order("occurred_at", { ascending: false })
    .limit(limit);
  return (
    <section className="mt-6 rounded-3xl border p-5">
      <h2 className="text-xl font-extrabold">Recent changes</h2>
      {error || !data?.length ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {error ? "History unavailable." : "New changes will appear here."}
        </p>
      ) : (
        <ol className="mt-3 divide-y">
          {data.map((event) => (
            <li
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm"
              key={event.id}
            >
              <p className="wrap-anywhere">
                <strong>{event.actor}</strong> {event.summary}
              </p>
              <time
                className="text-xs text-muted-foreground"
                dateTime={event.occurred_at}
              >
                {displayTime(event.occurred_at)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
