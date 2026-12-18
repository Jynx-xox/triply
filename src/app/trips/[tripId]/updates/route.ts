import { session } from "@/server/session";
import { validId } from "@/server/trips";
import { liveEnabled } from "@/server/live";
import { configuration } from "@/server/supabase/client";

export const maxDuration = 60;
const headers = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "private, no-store, no-transform",
  "X-Accel-Buffering": "no",
};
export async function GET(
  request: Request,
  context: RouteContext<"/trips/[tripId]/updates">,
) {
  const { tripId } = await context.params;
  const origin = request.headers.get("origin");
  if (
    !liveEnabled() ||
    !validId(tripId) ||
    (origin && origin !== configuration()?.origin) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 });
  const account = await session();
  if (!account) return new Response(null, { status: 401 });
  const { client, user } = account;
  const current = () =>
    client
      .from("trip_sync")
      .select("id,stamp,revoked")
      .eq("trip_id", tripId)
      .eq("recipient", user.id)
      .maybeSingle();
  const start = await current();
  if (start.error) return new Response(null, { status: 503 });
  if (!start.data || start.data.revoked)
    return new Response(null, { status: 403 });
  const signal = start.data.id;
  await client.realtime.setAuth();
  const channel = client.channel("trip-" + signal);
  let dispose = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let stopped = false;
      const encoder = new TextEncoder();
      function send(value: string) {
        if (!stopped)
          controller.enqueue(encoder.encode("data: " + value + "\n\n"));
      }
      const timeout = setTimeout(() => {
        send("renew");
        close();
      }, 45000);
      function close() {
        if (stopped) return;
        stopped = true;
        clearTimeout(timeout);
        request.signal.removeEventListener("abort", close);
        void client
          .removeChannel(channel)
          .finally(() => client.realtime.disconnect());
        controller.close();
      }
      dispose = close;
      request.signal.addEventListener("abort", close, { once: true });
      if (request.signal.aborted) {
        close();
        return;
      }
      controller.enqueue(encoder.encode("retry: 5000\n\n"));
      channel
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "trip_sync",
            filter: "id=eq." + signal,
          },
          ({ new: row }) => {
            if (row.revoked) {
              send("revoked");
              close();
            } else if (typeof row.stamp === "string") send(row.stamp);
          },
        )
        .subscribe(async (status) => {
          if (stopped) return;
          if (status === "SUBSCRIBED") {
            // Close the race between rendering and opening the subscription.
            const { data, error } = await current();
            if (error) {
              close();
              return;
            }
            if (!data || data.revoked) {
              send("revoked");
              close();
              return;
            }
            send(data.stamp);
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            close();
          }
        });
    },
    cancel() {
      dispose();
    },
  });
  return new Response(body, { headers });
}
