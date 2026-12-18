import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
async function query(sql) {
  const { stdout } = await run(
    "docker",
    [
      "exec",
      "supabase_db_triply",
      "psql",
      "-XqAt",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      sql,
    ],
    { timeout: 20000 },
  );
  return stdout.trim();
}

test("parallel workers share the final search across engines and renewals", async () => {
  // Each connection must see committed state. Isolate it from local Vault,
  // cron and real trip data, using the installed routines and table constraints.
  const schema = "race_" + randomUUID().replaceAll("-", "");
  const proof = randomUUID();
  await query(`begin;
    create schema ${schema};
    set local search_path = ${schema};
    create table travel_requests (like private.travel_requests including all);
    create table travel_control (like private.travel_control including all);
    create table flight_cache (like private.flight_cache including all);
    create table travel_queue(id uuid default gen_random_uuid(), criteria jsonb, monitored bool, next_check timestamptz);
    create table decrypted_secrets(name text, decrypted_secret text);
    insert into decrypted_secrets values ('triply_job_secret','${proof}');
    insert into travel_control default values;
    insert into travel_queue(criteria,monitored,next_check) values ('{"engine":"google_hotels"}',true,now());
    insert into travel_requests(token,engine,source,renewal,reserved_at)
      select gen_random_uuid(),'google_flights','manual',current_date-1,now()-interval '2 days' from generate_series(1,224);
    do $copy$
    declare routine text;
    begin
      foreach routine in array array['private.check_job(text)','private.allowance()','public.claim_flight(text,uuid)','public.reserve_travel(text,uuid,date,integer,integer)'] loop
        execute replace(replace(replace(pg_get_functiondef(routine::regprocedure),
          'private.', '${schema}.'), 'vault.', '${schema}.'), 'public.', '${schema}.');
      end loop;
    end $copy$;
    commit;`);
  try {
    const race = async (expression) =>
      Promise.all(
        Array.from({ length: 5 }, () =>
          query(`begin; select ${expression}; select pg_sleep(0.2); commit;`),
        ),
      );
    const claims = (await race(`${schema}.claim_flight('${proof}')`)).map((v) =>
      JSON.parse(v),
    );
    assert.equal(claims.filter((c) => c.state === "busy").length, 4);
    const job = claims.find((c) => c.state === "ready").token;
    assert.match(job, /^[a-f0-9-]{36}$/);
    const reservations = await race(
      `${schema}.reserve_travel('${proof}','${job}',current_date+28,250,50)`,
    );
    assert.deepEqual(reservations.sort(), ["f", "f", "f", "f", "t"]);
    assert.equal(
      await query(`select count(*) from ${schema}.travel_requests`),
      "225",
    );
    assert.equal(await query(`select ${schema}.allowance()`), "0");
    // Simulate a worker dying after reservation and a new flight coming due.
    assert.equal(
      await query(`update ${schema}.travel_control set expires=now();
      update ${schema}.travel_queue set criteria='{}';
      select ${schema}.claim_flight('${proof}')->>'state'`),
      "quota",
    );
  } finally {
    await query(`drop schema ${schema} cascade`);
  }
});
