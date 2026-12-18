import { tripMutation, fail } from "@/server/tripMutation";
import { validId } from "@/server/trips";
import { configuration } from "@/server/supabase/client";

export async function POST(
  request: Request,
  context: RouteContext<"/trips/[tripId]/membership">,
) {
  const { tripId: target } = await context.params;
  const input = await tripMutation(request, target);
  if (input instanceof Response) return input;
  const { client, role, field, action, user } = input;
  if (action === "leave" ? role === "owner" : role !== "owner")
    return fail("You cannot perform this membership change.", 403);
  const stale = () =>
    fail("This membership or invitation changed. Reload and try again.", 409);
  if (action === "invite") {
    const access_role = field("role");
    if (access_role !== "viewer" && access_role !== "editor")
      return fail("Choose viewer or editor.");
    const { data, error } = await client
      .rpc("issue_invitation", { target, access_role })
      .single();
    if (error)
      return fail(
        error.code === "23514"
          ? "Revoke a link before creating more. Limit of 10 active invitations."
          : "Unable to create the invitation.",
        409,
      );
    return Response.json(
      {
        link: configuration()!.origin + "/join#" + data.secret,
        id: data.invite_id,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (action === "revoke") {
    const invite = field("id");
    if (!validId(invite)) return fail("Invalid invitation.");
    return (await client.rpc("revoke_invitation", { target, invite })).data
      ? Response.json({ ok: true })
      : stale();
  }
  const person = action === "leave" ? user.id : field("id"),
    expected = field("version");
  if (
    !validId(person) ||
    !validId(expected) ||
    !["leave", "remove", "viewer", "editor"].includes(action)
  )
    return fail("Invalid request.");
  const { data } = await client.rpc("change_member", {
    target,
    person,
    expected,
    operation: action,
  });
  return data ? Response.json({ ok: true }) : stale();
}
