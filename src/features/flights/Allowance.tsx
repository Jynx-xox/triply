import { requireAccount } from "@/server/session";
import { enabled } from "@/server/serpapi/worker";
import { displayTime, states } from "./model";

export async function Allowance() {
  const { client } = await requireAccount();
  const { data } = await client.rpc("travel_allowance").single();
  return (
    <section className="mt-10 space-y-3 border-t pt-6 text-sm">
      <h2 className="text-xl font-extrabold">Travel searches</h2>
      {data ? (
        <>
          <p className="text-lg font-bold">
            {data.remaining} of 225 remaining in Triply
          </p>
          <p>
            {data.verified_at
              ? "Last provider check " +
                displayTime(data.verified_at) +
                " · Renewal " +
                data.renewal_date
              : "Provider balance unverified. A free-plan check is required before a search."}
          </p>
          {data.blocked_until &&
            Date.parse(data.blocked_until) > new Date().getTime() && (
              <p role="status">
                {states[data.reason]} Retry after{" "}
                {displayTime(data.blocked_until)}.
              </p>
            )}
        </>
      ) : (
        <p>Allowance unavailable. Check the flight migrations.</p>
      )}
      <p>
        Shared by all travelers and travel searches. Failed attempts count. A
        rolling 32-day limit can delay replenishment after renewal.
      </p>
      {!enabled() && (
        <p className="rounded-xl bg-muted p-4">
          External checks are disabled. The project owner must verify SerpApi
          Free, configure the server API key and job secret, and enable Supabase
          Cron as described in the README. Never enter credentials here.
        </p>
      )}
    </section>
  );
}
