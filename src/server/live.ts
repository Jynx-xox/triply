import "server-only";
import { configuration } from "./supabase/client";
export function liveEnabled() {
  const config = configuration();
  return !!config && process.env.TRIPLY_REALTIME === "1";
}
