import assert from "node:assert/strict";

function ok({ data, error }) {
  assert.ok(!error, error?.code);
  return data;
}

export async function issue(db, target, access_role = "viewer") {
  return ok(await db.rpc("issue_invitation", { target, access_role }).single());
}

export async function invite(db, guest, target, role) {
  const { secret } = await issue(db, target, role);
  assert.equal(ok(await guest.rpc("accept_invitation", { secret })), target);
}

async function membership(db, target, person) {
  return ok(
    await db
      .from("trip_members")
      .select("version,role")
      .match({ trip_id: target, user_id: person })
      .single(),
  );
}

export async function changeMember(db, target, person, operation = "remove") {
  const { version: expected } = await membership(db, target, person);
  assert.equal(
    ok(await db.rpc("change_member", { target, person, expected, operation })),
    true,
  );
}

export async function checkCollaboration(
  target,
  owner,
  editor,
  viewer,
  other,
  anon,
  localSQL,
) {
  const db = owner.db;
  const history = async (d) =>
    ok(await d.from("trip_history").select("summary").eq("trip_id", target));
  const signal = async (d) =>
    ok(
      await d
        .from("trip_sync")
        .select("stamp,revoked")
        .eq("trip_id", target)
        .single(),
    );
  assert.deepEqual(await history(other.db), []);
  assert.deepEqual(ok(await other.db.rpc("member_list", { target })), []);
  assert.deepEqual(
    ok(await other.db.from("trip_sync").select().eq("trip_id", target)),
    [],
  );
  assert.ok(
    (await db.rpc("issue_invitation", { target, access_role: "owner" })).error,
  );
  const initial = await signal(viewer.db);
  const link = await issue(db, target);
  assert.equal(ok(await db.rpc("pending_invitations", { target })).length, 1);
  for (const actor of [editor, viewer, other]) {
    assert.ok(
      (
        await actor.db.rpc("issue_invitation", {
          target,
          access_role: "editor",
        })
      ).error,
    );
    assert.deepEqual(
      ok(await actor.db.rpc("pending_invitations", { target })),
      [],
    );
    assert.equal(
      ok(
        await actor.db.rpc("revoke_invitation", {
          target,
          invite: link.invite_id,
        }),
      ),
      false,
    );
    assert.ok(
      !(await history(actor.db)).some((h) => h.summary.includes("invitation")),
    );
  }
  assert.equal(
    ok(await db.rpc("revoke_invitation", { target, invite: link.invite_id })),
    true,
  );
  const accept = (d, secret) => d.rpc("accept_invitation", { secret });
  assert.ok((await accept(other.db, link.secret)).error);
  const expired = await issue(db, target);
  assert.match(expired.invite_id, /^[0-9a-f-]{36}$/);
  localSQL(
    "update private.trip_invitations set expires_at=now()-interval '1 second' where id='" +
      expired.invite_id +
      "';",
  );
  assert.ok((await accept(other.db, expired.secret)).error);
  assert.deepEqual(await signal(viewer.db), initial);
  const { secret } = await issue(db, target, "editor");
  assert.ok((await accept(anon, secret)).error);
  assert.ok((await accept(viewer.db, secret)).error);
  const results = await Promise.all([
    accept(other.db, secret),
    accept(other.db, secret),
  ]);
  assert.equal(results.filter((r) => r.data === target).length, 1);
  assert.equal(results.filter((r) => r.error).length, 1);
  const person = other.id;
  const { version: expected, role } = await membership(db, target, person);
  assert.equal(role, "editor");
  const args = { target, person, expected, operation: "viewer" };
  assert.ok((await editor.db.rpc("change_member", args)).error);
  assert.equal(ok(await db.rpc("change_member", args)), true);
  assert.equal(
    ok(await db.rpc("change_member", { ...args, operation: "remove" })),
    false,
  );
  assert.equal((await membership(db, target, person)).role, "viewer");
  assert.equal(
    ok(
      await db.rpc("change_member", {
        target,
        person: owner.id,
        operation: "leave",
        expected: (await membership(db, target, owner.id)).version,
      }),
    ),
    false,
  );
  await changeMember(other.db, target, person, "leave");
  assert.ok((await accept(other.db, secret)).error);
  assert.deepEqual(await history(other.db), []);
  const revoked = await signal(other.db);
  assert.ok(revoked.revoked);
  await changeMember(db, target, viewer.id, "editor");
  await changeMember(db, target, viewer.id, "viewer");
  assert.deepEqual(await signal(other.db), revoked);
  assert.notEqual((await signal(viewer.db)).stamp, initial.stamp);
  assert.ok(
    (await history(editor.db)).some((h) => h.summary.includes("left the trip")),
  );
}
