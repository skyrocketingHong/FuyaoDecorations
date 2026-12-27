import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildNumber, isBrowserVersion } from "./browser-release.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const read = file => JSON.parse(readFileSync(file, "utf8"));

export function releasePlan({ event, ref, before, requested, lock, ...metadata }, run = git) {
  const { version, betaFrom } = metadata;
  if (!isBrowserVersion(version) || lock.version !== version || lock.packages[""].version !== version) {
    throw new Error("Expected matching stable Y.M.P versions in package.json and package-lock.json");
  }
  buildNumber(metadata);
  const publish = () => {
    if (betaFrom !== undefined) throw new Error("Cannot publish a Beta build");
    return true;
  };
  if (event === "workflow_dispatch") {
    if (ref !== "refs/heads/main" || requested !== version) throw new Error("Select main and enter its full version");
    return publish();
  }
  if (event !== "push") return false;
  if (ref.startsWith("refs/tags/")) {
    if (ref !== `refs/tags/v${version}`) throw new Error("Release tag does not match package.json");
    run("merge-base", "--is-ancestor", "HEAD", "origin/main");
    return publish();
  }
  if (ref !== "refs/heads/main" || !before || /^0+$/.test(before)) return false;
  if (!/^[a-f0-9]{40}$/.test(before)) throw new Error("Invalid push baseline");
  run("merge-base", "--is-ancestor", before, "HEAD");
  const subjects = run("log", "--first-parent", "--format=%s", `${before}..HEAD`).split("\n");
  const release = subjects.find(subject => subject.startsWith("chore(release):"));
  if (!release) return false;
  if (release !== `chore(release): ${version}`) throw new Error("Release subject does not match package.json");
  return publish();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { GITHUB_EVENT_NAME: event, GITHUB_REF: ref, BEFORE: before, REQUESTED: requested } = process.env;
  const metadata = read("package.json");
  const checkOnly = process.argv[2] === "--check";
  const publish = releasePlan({
    ...metadata, event: checkOnly ? undefined : event, ref, before, requested, lock: read("package-lock.json"),
  });
  const number = buildNumber(metadata);
  if (checkOnly) {
    console.log(`${metadata.version} (${number})`);
  } else {
    console.log(`version=${metadata.version}\nbuild=${number}\npublish=${publish}\ncommit=${git("rev-parse", "HEAD")}`);
  }
}
