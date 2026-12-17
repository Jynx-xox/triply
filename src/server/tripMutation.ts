import "server-only";
import { session } from "./session";
import { configuration } from "./supabase/client";
import { tripAccess } from "./trips";

export const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
export async function tripMutation(
  request: Request,
  tripId: string,
  max = 32000,
) {
  if (request.headers.get("origin") !== configuration()?.origin)
    return fail("Invalid request origin.", 403);
  const account = await session();
  if (!account) return fail("Please sign in again.", 401);
  const access = await tripAccess(tripId);
  if (!access) return fail("Trip unavailable.", 403);
  const length = Number(request.headers.get("content-length"));
  if (!length || length > max)
    return fail("Request missing a size or too large.", 413);
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Invalid form.");
  const field = (name: string) => String(form.get(name) ?? "").trim();
  return { ...account, ...access, form, field, action: field("action") };
}
