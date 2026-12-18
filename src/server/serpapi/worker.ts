import "server-only";
import { get } from "node:https";
import { timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/server/supabase/database.types";
import { configuration } from "@/server/supabase/client";
import { normalize, parameters, record } from "@/features/flights/model";
import { minorUnits } from "@/features/trips/model";
import { allowance, parseFare } from "./parse";
import { stayCriteria, parseHotels } from "./hotels";

function secrets() {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")
    return null;
  const key = process.env.SERPAPI_API_KEY?.trim();
  const proof = process.env.TRAVEL_JOB_SECRET;
  return key && proof && proof.length >= 32 ? { key, proof } : null;
}
export function enabled() {
  return !!secrets();
}
export function authorized(header: string | null) {
  const secret = secrets();
  if (!secret || !header) return false;
  const expected = Buffer.from("Bearer " + secret.proof);
  const actual = Buffer.from(header);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Single fixed-host request. Never follow redirects, retry implicitly or log credentialed URLs.
function request(
  path: "account.json" | "search.json",
  params: Record<string, string>,
  key: string,
) {
  return new Promise<unknown>((resolve, reject) => {
    const fail = () => reject(new Error("failed"));
    const query = new URLSearchParams({ ...params, api_key: key });
    const req = get(
      {
        hostname: "serpapi.com",
        path: "/" + path + "?" + query,
        agent: false,
        signal: AbortSignal.timeout(path === "account.json" ? 6000 : 20000),
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.destroy();
          reject(
            new Error(
              res.statusCode === 429
                ? "limited"
                : path === "account.json"
                  ? "account"
                  : "failed",
            ),
          );
          return;
        }
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          body += chunk;
          if (body.length > 6000000) {
            res.destroy();
            fail();
          }
        });
        res.on("error", fail);
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch {
            fail();
          }
        });
      },
    );
    req.on("error", fail);
  });
}

export async function runTravel(manual?: {
  client: SupabaseClient<Database>;
  id: string;
}) {
  const config = configuration(),
    secret = secrets();
  if (!config || !secret) return "disabled";
  const { proof, key } = secret;
  const client =
    manual?.client ??
    createClient<Database>(config.url, config.key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  const { data, error } = await client.rpc("claim_flight", {
    proof,
    manual_id: manual?.id,
  });
  if (error || !record(data) || typeof data.state !== "string")
    return "configuration";
  if (data.state !== "ready") return data.state;
  const job = data.token;
  if (typeof job !== "string") return "configuration";
  const finish = async (
    outcome: string,
    quote?: NonNullable<ReturnType<typeof parseFare | typeof parseHotels>>,
  ) => {
    const result = await client.rpc("finish_flight", {
      job,
      proof,
      outcome,
      quote,
    });
    return result.data === true ? outcome : "configuration";
  };
  const hotel =
    record(data.criteria) && data.criteria.engine === "google_hotels";
  const c = hotel ? stayCriteria(data.criteria) : normalize(data.criteria);
  if (
    !c ||
    !record(data.criteria) ||
    Object.keys(data.criteria).length !== Object.keys(c).length ||
    Object.entries(c).some(
      ([k, v]) => !record(data.criteria) || data.criteria[k] !== v,
    )
  )
    return finish("invalid");
  let reserved = false;
  try {
    const account = allowance(await request("account.json", {}, key));
    if (!account) return finish("account");
    const reservation = await client.rpc("reserve_travel", {
      job,
      proof,
      ...account,
    });
    if (reservation.error) return finish("account");
    if (!reservation.data) return account.hour_left <= 5 ? "limited" : "quota";
    reserved = true;
    const fare =
      "engine" in c
        ? parseHotels(
            await request("search.json", { ...c, gl: "us", hl: "en" }, key),
            c,
            minorUnits,
          )
        : parseFare(
            await request("search.json", parameters(c), key),
            c,
            minorUnits,
          );
    return fare ? finish("ok", fare) : finish("unavailable");
  } catch (error) {
    return finish(
      error instanceof Error && error.message === "limited"
        ? "limited"
        : reserved
          ? "failed"
          : "account",
    );
  }
}
