// Tests for .github/workflows/terraform.yml. The workflow plans and applies
// infra/site (#42). These tests hold it to the trust policies in
// infra/bootstrap/terraform_ci_roles.tf: the plan job runs on pull requests
// with no environment, and only the apply job, on a push to main, runs apply.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

const workflow = parse(readFileSync(new URL("../.github/workflows/terraform.yml", import.meta.url), "utf8"));
const { plan, apply } = workflow.jobs;
const forkNotice = workflow.jobs["plan-skipped-for-fork"];
const runOf = (step) => step.run ?? "";
const runsTerraformApply = (job) => job.steps.some((s) => /\bterraform\s+apply\b/.test(runOf(s)));
const awsStep = (job) => job.steps.find((s) => s.uses?.startsWith("aws-actions/configure-aws-credentials@"));

const paths = ["infra/site/**", ".github/workflows/terraform.yml"];

test("the workflow has a plan job, an apply job and a fork notice job", () => {
  assert.deepEqual(Object.keys(workflow.jobs).sort(), ["apply", "plan", "plan-skipped-for-fork"]);
});

test("the workflow runs on pull requests and on pushes to main that change infra/site", () => {
  assert.deepEqual(Object.keys(workflow.on).sort(), ["pull_request", "push"]);
  assert.deepEqual(workflow.on.pull_request.paths, paths);
  assert.deepEqual(workflow.on.push.branches, ["main"]);
  assert.deepEqual(workflow.on.push.paths, paths);
});

test("the workflow grants no permission outside a job", () => {
  assert.deepEqual(workflow.permissions, {});
  assert.deepEqual(forkNotice.permissions, {});
});

test("the plan job can request an OIDC token and comment on the PR, and nothing more", () => {
  assert.deepEqual(plan.permissions, { "id-token": "write", contents: "read", "pull-requests": "write" });
});

test("the apply job can request an OIDC token and cannot write to the repository", () => {
  assert.deepEqual(apply.permissions, { "id-token": "write", contents: "read" });
});

test("the plan job runs only on a pull request from this repository", () => {
  assert.match(plan.if, /github\.event_name == 'pull_request'/);
  assert.match(plan.if, /github\.event\.pull_request\.head\.repo\.full_name == github\.repository/);
  assert.match(forkNotice.if, /github\.event\.pull_request\.head\.repo\.full_name != github\.repository/);
});

test("the apply job runs only on a push to main", () => {
  assert.equal(apply.if, "github.event_name == 'push' && github.ref == 'refs/heads/main'");
});

test("each job assumes its own role through OIDC, with no stored key", () => {
  for (const [job, role] of [
    [plan, "portfolio-terraform-plan"],
    [apply, "portfolio-terraform-apply"],
  ]) {
    const step = awsStep(job);
    assert.ok(step, "a configure-aws-credentials step must exist");
    assert.equal(step.with["role-to-assume"], `arn:aws:iam::692112934115:role/${role}`);
    assert.equal(step.with["aws-region"], "us-east-1");
    assert.equal(step.with["aws-access-key-id"], undefined);
    assert.equal(step.with["aws-secret-access-key"], undefined);
  }
  assert.equal(forkNotice.steps.some((s) => s.uses), false);
});

// An environment changes the token sub to repo:...:environment:<name>. The plan
// role trusts repo:...:pull_request only, and the apply role trusts
// repo:...:environment:terraform-apply only.
test("only the apply job has a GitHub environment, and it is terraform-apply", () => {
  assert.equal(plan.environment, undefined);
  assert.equal(forkNotice.environment, undefined);
  assert.equal(apply.environment, "terraform-apply");
});

test("only the apply job runs terraform apply", () => {
  assert.equal(runsTerraformApply(plan), false);
  assert.equal(runsTerraformApply(forkNotice), false);
  assert.equal(runsTerraformApply(apply), true);
});

test("the plan job checks format, validates, tests and plans", () => {
  const runs = plan.steps.map(runOf).join("\n");
  for (const command of ["terraform fmt -check", "terraform init", "terraform validate", "terraform test", "terraform plan"]) {
    assert.ok(runs.includes(command), `the plan job must run ${command}`);
  }
  assert.ok(plan.steps.some((s) => s.uses?.startsWith("actions/github-script@")), "the plan job must post the plan");
});

test("both jobs pin an exact Terraform version", () => {
  assert.match(workflow.env.TERRAFORM_VERSION, /^\d+\.\d+\.\d+$/);
  for (const job of [plan, apply]) {
    const step = job.steps.find((s) => s.uses?.startsWith("hashicorp/setup-terraform@"));
    assert.ok(step, "a setup-terraform step must exist");
    assert.equal(step.with.terraform_version, "${{ env.TERRAFORM_VERSION }}");
  }
});

test("both jobs use the OIDC role directly and read the budget address from a secret", () => {
  assert.equal(workflow.env.TF_VAR_assume_terraform_role, "false");
  for (const job of [plan, apply]) {
    assert.equal(job.env.TF_VAR_budget_alert_email, "${{ secrets.TF_VAR_BUDGET_ALERT_EMAIL }}");
  }
});

test("two applies never run at the same time, and no apply is cancelled", () => {
  assert.equal(apply.concurrency.group, "terraform-site-apply");
  assert.equal(apply.concurrency["cancel-in-progress"], false);
});

test("every action is pinned to a major version or a commit SHA", () => {
  for (const job of Object.values(workflow.jobs)) {
    for (const step of job.steps.filter((s) => s.uses)) {
      assert.match(step.uses, /@(v\d+|[0-9a-f]{40})$/, `${step.uses} must be pinned`);
    }
  }
});
