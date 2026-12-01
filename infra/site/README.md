# infra/site

This stack serves the static export at `https://markmccomiskey.com`.

| Resource | Purpose |
| --- | --- |
| `portfolio-site-692112934115` | Private S3 bucket that holds `out/`. Website hosting is off. |
| CloudFront distribution | Serves the bucket through Origin Access Control, over HTTPS, at the apex and `www`. `PriceClass_100`. |
| `portfolio-site-viewer-request` | CloudFront Function. See [The viewer request function](#the-viewer-request-function). |
| ACM certificate | Covers the apex and `www`. It lives in `us-east-1`, because CloudFront reads certificates only from that region. DNS validates it. |
| Route 53 records | A and AAAA aliases for the apex and `www`, plus the certificate validation records, in zone `Z10409132A5F5TMYYU7NL`. |
| `portfolio-logs-692112934115` | Private bucket for CloudFront standard logging (v2). Objects expire after 90 days. |
| `monthly-cost-10usd` | The existing account budget. An `import` block adopts it. |

Two kinds of run change this stack:

| Run | Credentials | Backend config |
| --- | --- | --- |
| The owner, on a local machine | `AWS_PROFILE=portfolio`. The provider and the backend assume `portfolio-terraform`. | `terraform init -backend-config=owner.s3.tfbackend` |
| `.github/workflows/terraform.yml` | A GitHub OIDC token for `portfolio-terraform-plan` or `portfolio-terraform-apply`. The job sets `TF_VAR_assume_terraform_role=false`, so the provider assumes no other role. | `terraform init`, with no extra file |

`infra/bootstrap` creates all three roles. A backend block cannot read variables, so the owner's role for the backend is in `owner.s3.tfbackend`, not in `backend.tf`.

## The viewer request function

The site is a Next.js static export with `trailingSlash: true`. S3 behind Origin Access Control does not resolve folder indexes. The function in `functions/viewer-request.js` does four things:

| Request | Result |
| --- | --- |
| `/projects/` | Serves `/projects/index.html`. |
| `/projects` | 301 to `/projects/`, with the same query string. |
| `www.markmccomiskey.com/...` | 301 to `https://markmccomiskey.com/...` in one hop, with the slash fix applied. |
| A moved page, such as `/writing/fantasy-edge/` | 301 to its new path, with the same query string. |

A path whose last segment has a dot, such as `/favicon.ico`, is a file. The function passes it through unchanged.

### Moved pages

`MOVED_PAGES` in `functions/viewer-request.js` is the one list of moved pages. It maps each old path to its new path:

| Old path | New path |
| --- | --- |
| `/writing/fantasy-edge/` | `/projects/fantasy-edge/` |
| `/writing/copilot-bootstrap/` | `/projects/copilot-bootstrap/` |

The old path without the trailing slash, or with `index.html` at the end, reaches the new path in one hop. A `www` request for an old path reaches the apex new path in one hop.

The deploy workflow does not run Terraform. A change to the function goes live only after the apply job in `terraform.yml` passes. The deploy deletes the old pages from S3, so apply the function change before the deploy that removes them.

## The budget alert address

The three budget alerts send email to one address. This repository is public, so the address is never committed. Set it in one of two ways:

- Create `terraform.tfvars` in this folder with `budget_alert_email = "<address>"`. Git ignores that file.
- Or set `TF_VAR_budget_alert_email` in your shell.

## The workflow

`.github/workflows/terraform.yml` runs this stack. After the workflow is live, nobody runs `terraform apply` here by hand.

| Event | Job | Role | What it does |
| --- | --- | --- | --- |
| A pull request from this repository that changes `infra/site/**` or the workflow | `plan` | `portfolio-terraform-plan` | `terraform fmt -check`, `init`, `validate`, `test` and `plan`. It posts the plan as one PR comment and updates that comment on later pushes. |
| A pull request from a fork | `plan-skipped-for-fork` | None | A fork gets no OIDC token and no secrets. The job writes a notice, and the plan does not run. |
| A push to `main` that changes `infra/site/**` or the workflow | `apply` | `portfolio-terraform-apply` | `terraform init` and `terraform apply -auto-approve`. It runs in the GitHub environment `terraform-apply`. |

- The plan role can read the state and the site resources. Its only write is the state lock file. So the plan job cannot apply.
- The apply role trust policy accepts only a token from the `terraform-apply` environment. Restrict that environment to `main` in the repository settings. A required reviewer on the environment holds each apply until the reviewer approves it.
- The apply job uses a concurrency group, so two applies never run at the same time. A new push does not cancel an apply in progress.
- Both jobs read the budget alert address from the repository secret `TF_VAR_BUDGET_ALERT_EMAIL`. The variable is sensitive, so the plan comment shows `(sensitive value)`.
- The workflow pins the Terraform version in `TERRAFORM_VERSION`.

### Order with the deploy

A push to `main` that changes `infra/site/**` and the site content starts `deploy.yml` and `terraform.yml` at the same time. GitHub does not order the two workflows. If the deploy depends on an infra change, such as a new redirect in the viewer request function, merge the infra change first. Merge the content change after the apply passes.

## Apply by hand

Use these steps only when the workflow cannot run, for example before `infra/bootstrap` has the CI roles.

1. Sign in: `aws sso login --profile portfolio`
2. Go to this folder: `cd infra/site`
3. Set the profile: `export AWS_PROFILE=portfolio`
4. Initialise: `terraform init -reconfigure -backend-config=owner.s3.tfbackend`. The `-reconfigure` flag is necessary once, on a checkout that ran `terraform init` before this file existed.
5. Review the plan: `terraform plan`. Expect "No changes." unless you changed the configuration.
6. Apply: `terraform apply`. The certificate validation can take several minutes.
7. Plan again: `terraform plan`. Expect "No changes."

## After the apply

The deploy role cannot invalidate the distribution until the bootstrap stack knows its ARN.

1. Read the ARN: `terraform output -raw distribution_arn`
2. Create `infra/bootstrap/terraform.tfvars` with `distribution_arn = "<ARN>"`.
3. In `infra/bootstrap`, run `terraform apply`. Expect one change, to `aws_iam_role_policy.deploy`.
4. Commit `infra/bootstrap/terraform.tfvars`. The ARN is not a secret.

## Tests

```sh
terraform init -backend=false
terraform test
```

The `terraform-tests` job in `.github/workflows/ci.yml` runs these tests on every pull request, with no AWS call. The Terraform tests check the site bucket access and the distribution settings against a mock AWS provider. They make no AWS call. The budget import cannot run against a mock, so the tests override that resource. The live plan checks the budget instead.

`npm test` at the repository root runs `functions/viewer-request.test.mjs`. That file runs the function in a Node VM, in the same form CloudFront loads it.
