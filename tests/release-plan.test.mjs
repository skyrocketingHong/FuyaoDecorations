import assert from "node:assert/strict";
import test from "node:test";
import { releasePlan } from "../tools/release-plan.mjs";

const version = "27.4.1";
const before = "a".repeat(40);
const main = {
  event: "push", ref: "refs/heads/main", before, version,
  lock: { version, packages: { "": { version } } },
};

test("only explicit releases of a validated main version may publish", () => {
  const noGit = () => assert.fail("no history lookup expected");
  assert.equal(releasePlan({ ...main, event: "pull_request" }, noGit), false);
  assert.equal(releasePlan({ ...main, ref: "refs/heads/dev" }, noGit), false);
  assert.equal(releasePlan({ ...main, before: "0".repeat(40) }, noGit), false);
  const dispatch = { ...main, event: "workflow_dispatch", requested: version };
  assert.equal(releasePlan(dispatch, noGit), true);
  assert.throws(() => releasePlan({ ...dispatch, ref: "refs/heads/dev" }, noGit), /main/);
  assert.throws(() => releasePlan({ ...dispatch, requested: "27.4.0" }, noGit), /full version/);
  assert.throws(() => releasePlan({ ...main, lock: { version, packages: { "": { version: "27.4.0" } } } }), /matching/);
  for (const invalid of ["27.4", "27.04.1", "27.4.1-rc", "27.4.1+dev", "27.4.1\n"]) {
    assert.throws(() => releasePlan({ ...main, version: invalid }), /matching/);
  }
});

test("a batch uses its last release marker and a tag must match a main commit", () => {
  function plan(subjects) {
    return releasePlan(main, (...args) => {
      if (args[0] === "merge-base") {
        assert.deepEqual(args, ["merge-base", "--is-ancestor", before, "HEAD"]);
        return "";
      }
      assert.deepEqual(args, ["log", "--first-parent", "--format=%s", before + "..HEAD"]);
      return subjects;
    });
  }
  assert.equal(plan("ci: verify archives\nchore(release): 27.4.1\nchore(release): 27.4.0"), true);
  assert.equal(plan("fix: timing\ndocs: mention chore(release): 27.4.1"), false);
  assert.throws(() => plan("chore(release): 27.4.0"), /subject/);
  const tagged = { ...main, ref: "refs/tags/v27.4.1" };
  assert.equal(releasePlan(tagged, (...args) => {
    assert.deepEqual(args, ["merge-base", "--is-ancestor", "HEAD", "origin/main"]);
  }), true);
  assert.throws(() => releasePlan(tagged, () => { throw new Error("not on main"); }), /not on main/);
  assert.throws(() => releasePlan({ ...main, ref: "refs/tags/v27.4.0" }), /tag/);
});
