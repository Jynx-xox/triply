import { cookies } from "next/headers";
import { configuration } from "@/server/supabase/client";
import { session } from "@/server/session";
import { fail } from "@/server/tripMutation";

export async function POST(request: Request) {
  const config = configuration();
  if (!config || request.headers.get("origin") !== config.origin)
    return fail("Invalid origin.", 403);
  const length = Number(request.headers.get("content-length"));
  if (!length || length > 2048) return fail("Invalid request.");
  const body = await request.formData().catch(() => null);
  if (!body) return fail("Invalid request.");
  const jar = await cookies();
  const action = body.get("action");
  const clear = () => jar.delete("triply-invite");
  if (action === "cancel") {
    clear();
    return Response.json({ ok: true });
  }
  const secret = String(
    body.get("secret") || jar.get("triply-invite")?.value || "",
  );
  const invalid = () =>
    fail(
      "This link is invalid, expired or already used, or you already belong to this trip. Check My trips or ask the owner for a fresh link.",
      409,
    );
  if (!/^[0-9a-f]{64}$/.test(secret)) return invalid();
  if (action === "login" || action === "register") {
    jar.set("triply-invite", secret, {
      httpOnly: true,
      secure: config.origin.startsWith("https:"),
      sameSite: "lax",
      path: "/",
      maxAge: 1800,
    });
    return Response.json({ ok: true });
  }
  if (action !== "join") return fail("Invalid request.");
  const account = await session();
  if (!account) return fail("Sign in again and reopen the invitation.", 401);
  const { data, error } = await account.client.rpc("accept_invitation", {
    secret,
  });
  if (error && error.code !== "42501")
    return fail("Unable to join. Please try again.", 503);
  clear();
  return data
    ? Response.json(
        { trip: data },
        { headers: { "Cache-Control": "no-store" } },
      )
    : invalid();
}
