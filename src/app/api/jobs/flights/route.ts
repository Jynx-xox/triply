import { authorized, runFlight } from "@/server/serpapi/worker";

export const maxDuration = 45;
export async function POST(request: Request) {
  if (!authorized(request.headers.get("authorization")))
    return new Response(null, { status: 401 });
  return Response.json(
    { state: await runFlight() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
