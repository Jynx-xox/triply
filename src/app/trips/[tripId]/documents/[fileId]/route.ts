import { session } from "@/server/session";
import { tripAccess } from "@/server/trips";
import { download } from "@/server/documents";
export async function GET(
  _request: Request,
  context: RouteContext<"/trips/[tripId]/documents/[fileId]">,
) {
  const { tripId, fileId } = await context.params;
  const account = await session();
  if (!account || !(await tripAccess(tripId)))
    return new Response(null, { status: 404 });
  return download(account.client, tripId, fileId);
}
