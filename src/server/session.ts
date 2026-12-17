import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { readClient } from "@/server/supabase/client";

export const session = cache(async () => {
  const client = await readClient();
  if (!client) return null;
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error && (error.status === 0 || (error.status ?? 0) >= 500))
    throw new Error("Authentication unavailable");
  return user ? { client, user } : null;
});

export const requireAccount = cache(async () => {
  const identity = await session();
  if (!identity) redirect("/login");
  const { data, error } = await identity.client
    .from("profiles")
    .select("display_name")
    .eq("id", identity.user.id)
    .single();
  if (error) throw new Error("Profile unavailable");
  return { ...identity, name: data.display_name };
});
