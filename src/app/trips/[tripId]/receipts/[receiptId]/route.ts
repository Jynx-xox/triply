import { session } from "@/server/session";
import { tripAccess, validId } from "@/server/trips";
export async function GET(
  _request: Request,
  context: RouteContext<"/trips/[tripId]/receipts/[receiptId]">,
) {
  const { tripId, receiptId } = await context.params;
  const account = await session();
  const missing = () => new Response(null, { status: 404 });
  if (!account || !validId(receiptId) || !(await tripAccess(tripId)))
    return missing();
  const { client } = account;
  const { data } = await client
    .from("receipts")
    .select("bytes,mime,expenses!inner(trip_id)")
    .eq("id", receiptId)
    .eq("expenses.trip_id", tripId)
    .single();
  if (!data) return missing();
  const file = await client.storage
    .from("triply-documents")
    .download("receipts/" + receiptId);
  if (!file.data || file.data.size !== data.bytes) return missing();
  return new Response(file.data.stream(), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private, no-store",
      "Content-Disposition":
        'attachment; filename="receipt.' + data.mime.split("/")[1] + '"',
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
