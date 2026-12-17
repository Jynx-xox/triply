import { session } from "@/server/session";
import { validId } from "@/server/trips";

export async function GET(
  _: Request,
  context: RouteContext<"/trips/[tripId]/cover">,
) {
  const { tripId } = await context.params;
  const account = await session();
  const missing = () => new Response(null, { status: 404 });
  if (!account || !validId(tripId)) return missing();
  const { data } = await account.client
    .from("trips")
    .select("cover")
    .eq("id", tripId)
    .maybeSingle();
  if (!data?.cover) return missing();
  return new Response(new Uint8Array(Buffer.from(data.cover, "base64")), {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
