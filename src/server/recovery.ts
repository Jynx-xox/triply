import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import type { createClient } from "./supabase/client";

export const recoveryCookie = "triply-recovery";
export function recoveryId(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function canReset(client: ReturnType<typeof createClient>) {
  const marker = (await cookies()).get(recoveryCookie)?.value;
  if (!marker) return false;
  const {
    data: { session },
  } = await client.auth.getSession();
  if (!session || marker !== recoveryId(session.access_token)) return false;
  const {
    data: { user },
  } = await client.auth.getUser();
  return Boolean(user);
}
