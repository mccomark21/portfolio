# Two roles let .github/workflows/terraform.yml run the site stack (infra/site)
# through GitHub OIDC (#42). They do not widen portfolio-terraform or
# portfolio-deploy.
#
# - portfolio-terraform-plan: assumed by the plan job on a pull request. It can
#   read the site stack state and the resources that the plan refreshes. Its
#   only write is the state lock file.
# - portfolio-terraform-apply: assumed by the apply job on a push to main,
#   through the GitHub environment named by var.terraform_apply_environment.
#   It has the same permissions as portfolio-terraform.
#
# Each trust policy pins `sub` and `aud` with StringEquals and no wildcard.
# No workflow runs this stack, because this stack creates the CI roles.

locals {
  site_state_key        = "site/terraform.tfstate"
  site_logs_bucket_name = "portfolio-logs-${var.account_id}"

  terraform_plan_sub  = "repo:${var.github_repository}:pull_request"
  terraform_apply_sub = "repo:${var.github_repository}:environment:${var.terraform_apply_environment}"

  terraform_plan_trust_policy = {
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "${local.github_oidc_host}:sub" = local.terraform_plan_sub
          "${local.github_oidc_host}:aud" = "sts.amazonaws.com"
        }
      }
    }]
  }

  terraform_apply_trust_policy = {
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "${local.github_oidc_host}:sub" = local.terraform_apply_sub
          "${local.github_oidc_host}:aud" = "sts.amazonaws.com"
        }
      }
    }]
  }

  # Read only, except for the state lock file. The plan job runs with the
  # default lock, so it writes, reads and deletes site/terraform.tfstate.tflock.
  # The S3 backend reads the lock file to check its ID before it deletes it.
  # infra/site has no IAM resource, so the role has no IAM action.
  terraform_plan_permissions = {
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ListStateBucket"
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = local.state_bucket_arn
      },
      {
        Sid      = "ReadSiteState"
        Effect   = "Allow"
        Action   = "s3:GetObject"
        Resource = "${local.state_bucket_arn}/${local.site_state_key}"
      },
      {
        Sid      = "WriteSiteStateLock"
        Effect   = "Allow"
        Action   = ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"]
        Resource = "${local.state_bucket_arn}/${local.site_state_key}.tflock"
      },
      {
        # The refresh of aws_s3_bucket also reads the accelerate and the
        # replication configuration. s3:GetBucket* does not match those names.
        Sid    = "ReadSiteBuckets"
        Effect = "Allow"
        Action = [
          "s3:GetBucket*",
          "s3:GetEncryptionConfiguration",
          "s3:GetLifecycleConfiguration",
          "s3:GetAccelerateConfiguration",
          "s3:GetReplicationConfiguration",
          "s3:List*",
        ]
        Resource = [
          "arn:aws:s3:::${var.site_bucket_name}",
          "arn:aws:s3:::${local.site_logs_bucket_name}",
        ]
      },
      {
        # The refresh of aws_cloudfront_function calls DescribeFunction.
        Sid    = "ReadSiteServices"
        Effect = "Allow"
        Action = [
          "cloudfront:Get*",
          "cloudfront:List*",
          "cloudfront:DescribeFunction",
          "acm:Describe*",
          "acm:List*",
          "route53:Get*",
          "route53:List*",
          "budgets:ViewBudget",
          "budgets:ListTagsForResource",
          "logs:Describe*",
          "logs:Get*",
          "logs:List*",
        ]
        Resource = "*"
      },
    ]
  }
}

resource "aws_iam_role" "terraform_plan" {
  name               = "portfolio-terraform-plan"
  description        = "Plans the portfolio site stack from pull requests on ${var.github_repository}. Read only, except the state lock file."
  assume_role_policy = jsonencode(local.terraform_plan_trust_policy)
}

resource "aws_iam_role_policy" "terraform_plan" {
  name   = "portfolio-terraform-plan-site-stack"
  role   = aws_iam_role.terraform_plan.name
  policy = jsonencode(local.terraform_plan_permissions)
}

resource "aws_iam_role" "terraform_apply" {
  name               = "portfolio-terraform-apply"
  description        = "Applies the portfolio site stack from ${var.github_repository} through the ${var.terraform_apply_environment} environment."
  assume_role_policy = jsonencode(local.terraform_apply_trust_policy)
}

# The same policy document as portfolio-terraform, with the same deny
# statements on the state bucket.
resource "aws_iam_role_policy" "terraform_apply" {
  name   = "portfolio-terraform-apply-site-stack"
  role   = aws_iam_role.terraform_apply.name
  policy = jsonencode(local.terraform_permissions)
}
