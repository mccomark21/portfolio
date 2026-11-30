// Tests for the release setup from issue #31: release-please on main, and the
// Conventional Commits check on PR titles. They also check that the release
// workflow stays apart from deploy.yml.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const release = parse(read(".github/workflows/release-please.yml"));
const prTitle = parse(read(".github/workflows/pr-title.yml"));
const deploy = parse(read(".github/workflows/deploy.yml"));
const config = JSON.parse(read("release-please-config.json"));
const manifest = JSON.parse(read(".release-please-manifest.json"));
const pkg = JSON.parse(read("package.json"));

const stepsOf = (workflow) => Object.values(workflow.jobs).flatMap((job) => job.steps);

test("release-please runs on a push to main only", () => {
  assert.deepEqual(Object.keys(release.on), ["push"]);
  assert.deepEqual(release.on.push.branches, ["main"]);
});

test("release-please uses major version 4 of the action with the manifest config", () => {
  const steps = stepsOf(release);
  assert.equal(steps.length, 1);
  assert.equal(steps[0].uses, "googleapis/release-please-action@v4");
  assert.equal(steps[0].with["config-file"], "release-please-config.json");
  assert.equal(steps[0].with["manifest-file"], ".release-please-manifest.json");
});

test("release-please has the permissions that its docs list, and no more", () => {
  assert.deepEqual(release.permissions, {
    contents: "write",
    issues: "write",
    "pull-requests": "write",
  });
});

test("the release workflow does not build, deploy or touch AWS", () => {
  const text = JSON.stringify(release);
  for (const word of ["npm ", "aws ", "id-token", "configure-aws-credentials"]) {
    assert.equal(text.includes(word), false, `release-please.yml must not contain "${word}"`);
  }
});

test("the release workflow and deploy.yml use different concurrency groups", () => {
  assert.notEqual(release.concurrency.group, deploy.concurrency.group);
});

test("deploy.yml runs on a push to main, not on a tag or a release", () => {
  assert.deepEqual(deploy.on.push.branches, ["main"]);
  assert.equal(deploy.on.push.tags, undefined);
  assert.equal(deploy.on.release, undefined);
});

test("the root package uses the node release type", () => {
  assert.deepEqual(Object.keys(config.packages), ["."]);
  assert.equal(config.packages["."]["release-type"], "node");
});

test("the manifest starts from the version in package.json", () => {
  assert.deepEqual(Object.keys(manifest), ["."]);
  assert.equal(manifest["."], pkg.version);
});

test("the PR title check runs on each title change and each push to the PR", () => {
  assert.deepEqual(Object.keys(prTitle.on), ["pull_request"]);
  for (const type of ["opened", "edited", "reopened", "synchronize"]) {
    assert.ok(prTitle.on.pull_request.types.includes(type), `missing the ${type} type`);
  }
  const steps = stepsOf(prTitle);
  assert.ok(steps.some((s) => s.uses === "amannn/action-semantic-pull-request@v6"));
  assert.deepEqual(prTitle.permissions, { "pull-requests": "read" });
});
