import { NextResponse, type NextRequest } from "next/server";
import { configuration, createClient } from "@/server/supabase/client";

export async function proxy(request: NextRequest) {
  const config = configuration();
  let response = NextResponse.next({ request });
  if (
    config &&
    request.cookies.getAll().some(({ name }) => name.startsWith("sb-"))
  ) {
    const client = createClient(
      config,
      () => request.cookies.getAll(),
      (changes, headers) => {
        for (const { name, value } of changes) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of changes)
          response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers))
          response.headers.set(key, value);
      },
    );
    await client.auth.getClaims();
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/register",
    "/confirm",
    "/check-email",
    "/forgot",
    "/reset",
    "/trips/:path*",
    "/settings/:path*",
    "/join",
    "/invitations",
  ],
};
