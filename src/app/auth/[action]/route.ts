import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { configuration, createClient } from "@/server/supabase/client";
import { authIssue, type messages } from "@/features/auth/messages";

const pages = [
  "register",
  "login",
  "confirm",
  "forgot",
  "reset",
  "settings",
  "logout",
];

export async function POST(
  request: NextRequest,
  context: RouteContext<"/auth/[action]">,
) {
  const { action } = await context.params;
  const config = configuration();
  if (!config)
    return new Response("Authentication is not configured.", { status: 503 });
  if (!pages.includes(action)) return new Response(null, { status: 404 });
  if (
    request.headers.get("origin") !== config.origin ||
    request.headers.get("content-type")?.split(";")[0] !==
      "application/x-www-form-urlencoded"
  ) {
    return new Response("Invalid request origin or form.", { status: 403 });
  }
  const length = Number(request.headers.get("content-length"));
  if (
    action !== "logout" &&
    (!Number.isSafeInteger(length) || length < 1 || length > 16384)
  )
    return new Response("Invalid form size.", { status: 413 });
  const back = action === "logout" ? "settings" : action;
  const { origin } = config;
  function go(page: string, issue?: keyof typeof messages) {
    if (page === "trips" && jar.has("triply-invite")) page = "join";
    const target = new URL("/" + page, origin);
    if (issue) target.searchParams.set("notice", issue);
    return NextResponse.redirect(target, {
      status: 303,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const jar = await cookies();
  const client = createClient(
    config,
    () => jar.getAll(),
    (changes) => {
      for (const { name, value, options } of changes)
        jar.set(name, value, options);
    },
  );
  try {
    if (action === "logout") {
      jar.delete("triply-invite");
      const { error } = await client.auth.signOut({ scope: "local" });
      return error ? go(back, "unavailable") : go("login", "signedout");
    }
    const form = await request.formData();
    const field = (name: string) => String(form.get(name) ?? "");
    if (action === "settings") {
      const {
        data: { user },
      } = await client.auth.getUser();
      if (!user) return go("login");
      const name = field("display_name").trim();
      if (!name || name.length > 60) return go(back, "name");
      const { error } = await client
        .from("profiles")
        .update({ display_name: name })
        .eq("id", user.id)
        .select("id")
        .single();
      return go(back, error ? "unavailable" : "saved");
    }

    const email = field("email").trim();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return go(back, "email");
    if (action === "forgot") {
      const { error } = await client.auth.resetPasswordForEmail(email);
      return error && error.status !== 404
        ? go(back, authIssue(error))
        : go("reset");
    }

    const password = field("password");
    if (action === "login") {
      if (!password) return go(back, "invalid");
      const { error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error?.code === "email_not_confirmed")
        return go("confirm", "unconfirmed");
      return error ? go(back, authIssue(error)) : go("trips");
    }
    if (action !== "confirm" && password.length < 10)
      return go(back, "password");
    if (action === "register") {
      const { data, error } = await client.auth.signUp({ email, password });
      if (error && error.code !== "user_already_exists")
        return go(back, authIssue(error));
      return go(data.session ? "trips" : "confirm");
    }

    const token = field("code").trim();
    if (!/^\d{6,10}$/.test(token)) return go(back, "code");
    if (action === "reset" && password !== field("repeat"))
      return go(back, "mismatch");
    const { error } = await client.auth.verifyOtp({
      email,
      token,
      type: action === "confirm" ? "signup" : "recovery",
    });
    if (error) return go(back, error.status === 429 ? "wait" : "code");
    if (action === "confirm") return go("trips");

    const changed = await client.auth.updateUser({ password });
    const signedOut = await client.auth.signOut({ scope: "local" });
    if (signedOut.error) return go("settings", "unavailable");
    if (changed.error) return go("forgot", authIssue(changed.error));
    return go("login", "changed");
  } catch {
    return go(back, "unavailable");
  }
}
