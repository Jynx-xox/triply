import "server-only";
import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./database.types";

export function configuration() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const origin = process.env.APP_ORIGIN;
  if (!url || !key?.startsWith("sb_publishable_") || !origin) return null;
  try {
    for (const address of [origin, url]) {
      const parsed = new URL(address);
      if (
        parsed.origin !== address ||
        (parsed.protocol !== "https:" &&
          !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(address))
      )
        return null;
    }
    return { url, key, origin };
  } catch {
    return null;
  }
}

export function createClient(
  config: NonNullable<ReturnType<typeof configuration>>,
  getAll: () => { name: string; value: string }[],
  setAll: SetAllCookies,
) {
  return createServerClient<Database>(config.url, config.key, {
    cookieOptions: {
      httpOnly: true,
      secure: config.origin.startsWith("https:"),
      sameSite: "lax",
      path: "/",
    },
    cookies: { getAll, setAll },
  });
}

// The proxy persists refreshed cookies before server components render.
export async function readClient() {
  const config = configuration();
  if (!config) return null;
  const jar = await cookies();
  return createClient(
    config,
    () => jar.getAll(),
    () => {},
  );
}
