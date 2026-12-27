import assert from "node:assert/strict";
import test from "node:test";
import { buildNumber } from "../tools/browser-release.mjs";
import { releasePlan } from "../tools/release-plan.mjs";

const version = "27.4.1";
const before = "a".repeat(40);
const main = {
  event: "push", ref: "refs/heads/main", before, version, buildTrain: "1E", build: 1,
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

test("Build Train follows the annual generation and minor, including Z to AA", () => {
  for (const [version, buildTrain] of [
    ["27.0.3", "1A"], ["27.2.0", "1C"], ["27.25.1", "1Z"], ["27.26.0", "1AA"], ["28.0.0", "2A"],
  ]) {
    assert.equal(buildNumber({ version, buildTrain, build: 91 }), buildTrain + "91");
  }
  for (const buildTrain of ["1A", "1D", "1F", "2E", "1e", "01E", undefined]) {
    assert.throws(() => releasePlan({ ...main, buildTrain }), /Build Train/);
  }
  for (const build of [0, "1", 1.2, -1, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => releasePlan({ ...main, build }), /serial/);
  }
});

test("only the explicit Beta baseline marks development builds", () => {
  const beta = { ...main, betaFrom: 1 };
  assert.equal(buildNumber(beta), "1E91");
  assert.equal(releasePlan({ ...beta, event: "pull_request" }), false);
  assert.throws(() => releasePlan({ ...beta, event: "workflow_dispatch", requested: version }), /Beta/);
  assert.throws(() => releasePlan({ ...beta, betaFrom: 2 }), /baseline/);
  assert.equal(releasePlan({ ...main, build: 91, event: "workflow_dispatch", requested: version }), true);
});
