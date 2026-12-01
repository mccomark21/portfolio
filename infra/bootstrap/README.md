# infra/bootstrap

This stack creates the AWS resources that every other stack in `infra/` needs:

| Resource | Purpose |
| --- | --- |
| `portfolio-tfstate-692112934115` | S3 bucket for remote state. Versioned, private, encrypted, TLS only. |
| GitHub OIDC provider | Lets GitHub Actions assume a role with no stored AWS key. |
| `portfolio-terraform` | Role for a human to plan and apply the site stack (#12). |
| `portfolio-deploy` | Role for `deploy.yml` (#13). It can sync the site bucket and invalidate one distribution. |
| `portfolio-terraform-plan` | Role for the plan job in `terraform.yml` (#42). Read only, except the site state lock file. |
| `portfolio-terraform-apply` | Role for the apply job in `terraform.yml` (#42). It can change only the resources of `infra/site`. No IAM action. |

**A human applies this stack under `AWS_PROFILE=portfolio`.** No workflow runs it, because it creates the CI roles. The site stack runs as `portfolio-terraform` for the owner, and as a CI role in `terraform.yml`.

## The roles

| Role | Assumed by | Can do |
| --- | --- | --- |
| `portfolio-terraform` | The Identity Center `AdminAccess` role | S3, CloudFront, ACM, Route 53, Budgets and CloudWatch Logs. IAM writes only on `portfolio-site-*` roles and policies. It cannot weaken or delete the state bucket, or delete old state versions. |
| `portfolio-deploy` | GitHub Actions on `mccomark21/portfolio`, branch `main` only | `s3:ListBucket`, `s3:PutObject` and `s3:DeleteObject` on the site bucket. `cloudfront:CreateInvalidation` on one distribution. |
| `portfolio-terraform-plan` | GitHub Actions on `mccomark21/portfolio`, pull request events only | Read `site/terraform.tfstate`. Write, read and delete `site/terraform.tfstate.tflock`. Read the site and logs buckets, CloudFront, ACM, Route 53, Budgets, and the CloudWatch Logs deliveries. No IAM action. No other write. |
| `portfolio-terraform-apply` | GitHub Actions on `mccomark21/portfolio`, environment `terraform-apply` only | `s3:*` on the site and logs buckets and their objects. Read and write `site/terraform.tfstate` and its lock file. `route53:*` on the site hosted zone. `budgets:*` on the account budgets. `cloudfront:*` and `acm:*`. The CloudWatch Logs delivery and tag actions. No IAM action. The same deny statements as `portfolio-terraform` on the state bucket. |

The `portfolio-deploy` trust policy pins `sub` to `repo:mccomark21/portfolio:ref:refs/heads/main` and `aud` to `sts.amazonaws.com`. It has no wildcard. A wildcard in `sub` lets any GitHub repository assume the role.

The CI roles pin `aud` to `sts.amazonaws.com` and `sub` to one exact value each, with no wildcard:

| Role | `sub` |
| --- | --- |
| `portfolio-terraform-plan` | `repo:mccomark21/portfolio:pull_request` |
| `portfolio-terraform-apply` | `repo:mccomark21/portfolio:environment:terraform-apply` |

The `sub` of a job with a GitHub environment names the environment, not the branch. So the `terraform-apply` environment must allow deployments from `main` only. Set that rule in the repository settings. A required reviewer on the environment is optional. The variable `terraform_apply_environment` sets the environment name.

## First apply

Run these steps one time, from a clean checkout.

1. Sign in: `aws sso login --profile portfolio`
2. Go to this folder: `cd infra/bootstrap`
3. Set the profile: `export AWS_PROFILE=portfolio`
4. Initialise: `terraform init`
5. Review the plan: `terraform plan`. Expect 11 resources to add and nothing to change or destroy.
6. Apply: `terraform apply`
7. Plan again: `terraform plan`. Expect "No changes."

The first apply keeps state in a local `terraform.tfstate` file, because the state bucket does not exist before the apply. Git ignores that file.

## Move the bootstrap state into the bucket

Do this immediately after the first apply. Until you do it, the only copy of this stack's state is on your machine.

1. Create `backend.tf` in this folder:

   ```hcl
   terraform {
     backend "s3" {
       bucket       = "portfolio-tfstate-692112934115"
       key          = "bootstrap/terraform.tfstate"
       region       = "us-east-1"
       use_lockfile = true
       encrypt      = true
     }
   }
   ```

2. Run `terraform init -migrate-state`. Answer `yes` when Terraform asks to copy the state.
3. Run `terraform plan`. Expect "No changes."
4. Delete the local `terraform.tfstate` and `terraform.tfstate.backup` files.
5. Commit `backend.tf`.

`use_lockfile = true` enables S3 native state locking. It needs Terraform 1.10 or later. No DynamoDB table is needed.

## After the site stack exists

`portfolio-deploy` cannot invalidate a CloudFront distribution until you give this stack the distribution ARN. The site stack (#12) creates the distribution.

1. Create `terraform.tfvars` in this folder:

   ```hcl
   distribution_arn = "arn:aws:cloudfront::692112934115:distribution/<ID>"
   ```

2. Run `terraform apply`. Expect one change, to `aws_iam_role_policy.deploy`.
3. Commit `terraform.tfvars`. The ARN is not a secret.

## Rules for later stacks

These roles work only if the later stacks follow these rules.

| Rule | Stack | Reason |
| --- | --- | --- |
| Name the site bucket `portfolio-site-692112934115`, the `site_bucket_name` output. | #12 | The deploy role can write to that bucket name only. |
| Encrypt the site bucket with SSE-S3, not KMS. | #12 | The deploy role has no KMS permission. |
| Name every IAM role and policy `portfolio-site-*`. | #12 | `portfolio-terraform` can write IAM resources with that prefix only. |
| Do not give the deploy job a GitHub `environment:`. | #13 | An environment changes the token `sub` to `repo:...:environment:<name>`, and the trust policy then rejects it. |
| Do not give the plan job in `terraform.yml` a GitHub `environment:`. Keep the apply job in the `terraform-apply` environment. | #42 | Each CI role trust policy accepts one `sub` only. |
| Keep the Identity Center permission set named exactly `AdminAccess`. | all | The `portfolio-terraform` trust policy matches the role name `AWSReservedSSO_AdminAccess_*`. |

## Use portfolio-terraform

For the owner's local run, the site stack (`infra/site`) assumes `portfolio-terraform` itself. The provider assumes it when `assume_terraform_role` is true, which is the default. The backend assumes it from `infra/site/owner.s3.tfbackend`. Run it with `AWS_PROFILE=portfolio`, and initialise with this command:

```sh
terraform init -reconfigure -backend-config=owner.s3.tfbackend
```

Do not make a separate `portfolio-terraform` CLI profile. If you run as `portfolio-terraform`, the stack tries to assume that role again, and the trust policy rejects the request.

AWS limits a role assumed from an SSO session to a one-hour session. When it expires, run the command again.

## Tests

`terraform test` checks the deploy trust policy, the deploy permissions, the state bucket settings, and the trust policies and permissions of the two CI roles. The tests use a mock AWS provider, so they make no AWS call and need no credentials.

```sh
terraform init -backend=false
terraform test
```

The `terraform-tests` job in `.github/workflows/ci.yml` runs these tests on every pull request and every push to `main`.
