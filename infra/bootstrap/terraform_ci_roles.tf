# Two roles let .github/workflows/terraform.yml run the site stack (infra/site)
# through GitHub OIDC (#42). They do not widen portfolio-terraform or
# portfolio-deploy.
#
# - portfolio-terraform-plan: assumed by the plan job on a pull request. It can
#   read the site stack state and the resources that the plan refreshes. Its
#   only write is the state lock file.
# - portfolio-terraform-apply: assumed by the apply job on a push to main,
#   through the GitHub environment named by var.terraform_apply_environment.
#   It can change only the resources that infra/site manages, and its own
#   state. It has no IAM action. It keeps the deny statements of
#   portfolio-terraform on the state bucket.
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
        # The logs actions read the CloudFront standard logging (v2) delivery
        # source, destination and delivery, and their tags.
        # tests/terraform_ci_roles.tftest.hcl pins this exact list.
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
          "logs:GetDelivery*",
          "logs:DescribeDeliver*",
          "logs:ListTagsForResource",
        ]
        Resource = "*"
      },
    ]
  }

  site_bucket_arns = [
    "arn:aws:s3:::${var.site_bucket_name}",
    "arn:aws:s3:::${var.site_bucket_name}/*",
    "arn:aws:s3:::${local.site_logs_bucket_name}",
    "arn:aws:s3:::${local.site_logs_bucket_name}/*",
  ]

  # The apply role can change only what infra/site manages. It has no IAM
  # action, because infra/site manages no IAM resource. With iam:* on any
  # name, the role could create a role, attach an admin policy to it, and so
  # get more access than it has.
  terraform_apply_permissions = {
    Version = "2012-10-17"
    Statement = concat(
      [
        {
          Sid      = "ManageSiteBuckets"
          Effect   = "Allow"
          Action   = "s3:*"
          Resource = local.site_bucket_arns
        },
        {
          Sid      = "ListStateBucket"
          Effect   = "Allow"
          Action   = "s3:ListBucket"
          Resource = local.state_bucket_arn
        },
        {
          Sid      = "ReadWriteSiteState"
          Effect   = "Allow"
          Action   = ["s3:GetObject", "s3:PutObject"]
          Resource = "${local.state_bucket_arn}/${local.site_state_key}"
        },
        {
          Sid      = "UseSiteStateLock"
          Effect   = "Allow"
          Action   = ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"]
          Resource = "${local.state_bucket_arn}/${local.site_state_key}.tflock"
        },
        {
          # GetChange reads the status of a record change, and its resource
          # is a change ID that Route 53 makes for each change.
          Sid    = "ManageSiteZoneRecords"
          Effect = "Allow"
          Action = "route53:*"
          Resource = [
            "arn:aws:route53:::hostedzone/${var.hosted_zone_id}",
            "arn:aws:route53:::change/*",
          ]
        },
        {
          # Some Route 53 list actions, such as ListHostedZones, support no
          # resource ARN. These actions are reads.
          Sid      = "ReadRoute53"
          Effect   = "Allow"
          Action   = ["route53:Get*", "route53:List*"]
          Resource = "*"
        },
        {
          Sid      = "ManageBudgets"
          Effect   = "Allow"
          Action   = "budgets:*"
          Resource = "arn:aws:budgets::${var.account_id}:budget/*"
        },
        {
          # These services need "*":
          # - CloudFront and ACM: the create actions (CreateDistribution,
          #   CreateOriginAccessControl, CreateFunction, RequestCertificate)
          #   support no resource ARN, and AWS makes the ID of each resource
          #   at create time.
          # - CloudWatch Logs: the delivery source, destination and delivery
          #   for CloudFront standard logging (v2) get their ARNs at create
          #   time, and the DescribeDeliver* list actions support no resource
          #   ARN. The logs actions are limited to deliveries and tags.
          # tests/terraform_ci_roles.tftest.hcl pins this exact list.
          Sid    = "ManageSiteServices"
          Effect = "Allow"
          Action = [
            "cloudfront:*",
            "acm:*",
            "logs:*Delivery*",
            "logs:TagResource",
            "logs:UntagResource",
            "logs:ListTagsForResource",
          ]
          Resource = "*"
        },
      ],
      # The same deny statements as portfolio-terraform, on the state bucket
      # and its old versions.
      [for s in local.terraform_permissions.Statement : s if s.Effect == "Deny"],
    )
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

resource "aws_iam_role_policy" "terraform_apply" {
  name   = "portfolio-terraform-apply-site-stack"
  role   = aws_iam_role.terraform_apply.name
  policy = jsonencode(local.terraform_apply_permissions)
}
