import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { session } from "@/server/session";
import { configuration, createClient } from "@/server/supabase/client";
import { recoveryCookie, recoveryId } from "@/server/recovery";

// Supabase's default email templates return to the configured Site URL.
export async function GET(request: NextRequest) {
  const config = configuration();
  const params = request.nextUrl.searchParams;
  function go(path: string) {
    return NextResponse.redirect(
      new URL(path, config?.origin ?? request.nextUrl.origin),
      {
        status: 303,
        headers: {
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  }
  if (!config) return go("/login");
  if (params.has("error") || params.has("error_code"))
    return go("/login?notice=link");
  const code = params.get("code");
  if (!code) return go((await session()) ? "/trips" : "/login");
  if (code.length > 1024) return go("/login?notice=link");
  const jar = await cookies();
  const client = createClient(
    config,
    () => jar.getAll(),
    (changes) => {
      for (const { name, value, options } of changes)
        jar.set(name, value, options);
    },
  );
  let recovery = false;
  client.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") recovery = true;
  });
  try {
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.session) return go("/login?notice=link");
    if (recovery) {
      jar.set(recoveryCookie, recoveryId(data.session.access_token), {
        maxAge: 900,
        httpOnly: true,
        sameSite: "lax",
        secure: config.origin.startsWith("https:"),
        path: "/",
      });
      return go("/reset");
    }
    return go(jar.has("triply-invite") ? "/join" : "/trips");
  } catch {
    return go("/login?notice=unavailable");
  }
}
