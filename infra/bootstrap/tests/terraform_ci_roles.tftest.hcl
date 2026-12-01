# The CI roles let terraform.yml plan and apply the site stack (#42). These
# tests pin each trust policy to its exact sub and aud, and hold the
# permissions to the issue. A mock provider stands in for AWS, so even
# `command = apply` makes no AWS call.

mock_provider "aws" {
  mock_resource "aws_iam_openid_connect_provider" {
    defaults = {
      arn = "arn:aws:iam::692112934115:oidc-provider/token.actions.githubusercontent.com"
    }
  }
}

run "plan_trust_pins_pull_requests_of_the_repository" {
  command = apply

  assert {
    condition     = aws_iam_role.terraform_plan.name == "portfolio-terraform-plan"
    error_message = "The plan role must be named portfolio-terraform-plan."
  }

  assert {
    condition = jsondecode(aws_iam_role.terraform_plan.assume_role_policy) == {
      Version = "2012-10-17"
      Statement = [{
        Effect    = "Allow"
        Principal = { Federated = "arn:aws:iam::692112934115:oidc-provider/token.actions.githubusercontent.com" }
        Action    = "sts:AssumeRoleWithWebIdentity"
        Condition = {
          StringEquals = {
            "token.actions.githubusercontent.com:sub" = "repo:mccomark21/portfolio:pull_request"
            "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          }
        }
      }]
    }
    error_message = "The plan trust policy must allow only OIDC tokens with sub repo:mccomark21/portfolio:pull_request and aud sts.amazonaws.com."
  }

  assert {
    condition     = !strcontains(aws_iam_role.terraform_plan.assume_role_policy, "*")
    error_message = "The plan trust policy must contain no wildcard."
  }
}

run "apply_trust_pins_the_apply_environment" {
  command = apply

  assert {
    condition     = aws_iam_role.terraform_apply.name == "portfolio-terraform-apply"
    error_message = "The apply role must be named portfolio-terraform-apply."
  }

  assert {
    condition = jsondecode(aws_iam_role.terraform_apply.assume_role_policy) == {
      Version = "2012-10-17"
      Statement = [{
        Effect    = "Allow"
        Principal = { Federated = "arn:aws:iam::692112934115:oidc-provider/token.actions.githubusercontent.com" }
        Action    = "sts:AssumeRoleWithWebIdentity"
        Condition = {
          StringEquals = {
            "token.actions.githubusercontent.com:sub" = "repo:mccomark21/portfolio:environment:terraform-apply"
            "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          }
        }
      }]
    }
    error_message = "The apply trust policy must allow only OIDC tokens with sub repo:mccomark21/portfolio:environment:terraform-apply and aud sts.amazonaws.com."
  }

  assert {
    condition     = !strcontains(aws_iam_role.terraform_apply.assume_role_policy, "*")
    error_message = "The apply trust policy must contain no wildcard."
  }
}

run "apply_rejects_a_wildcard_environment" {
  command = plan

  variables {
    terraform_apply_environment = "*"
  }

  expect_failures = [var.terraform_apply_environment]
}

run "apply_permissions_reach_only_the_site_stack" {
  command = apply

  # With any IAM write, the role could make a new role with more access.
  assert {
    condition = !anytrue(flatten([
      for s in jsondecode(aws_iam_role_policy.terraform_apply.policy).Statement : [
        for a in flatten([s.Action]) : startswith(a, "iam:")
      ]
    ]))
    error_message = "The apply policy must hold no IAM action."
  }

  assert {
    condition = [
      for s in jsondecode(aws_iam_role_policy.terraform_apply.policy).Statement : s if s.Effect == "Deny"
      ] == [
      for s in jsondecode(aws_iam_role_policy.terraform.policy).Statement : s if s.Effect == "Deny"
    ]
    error_message = "The apply policy must keep the deny statements of portfolio-terraform."
  }

  # No S3 action may reach all resources.
  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_role_policy.terraform_apply.policy).Statement :
      !contains(flatten([s.Resource]), "*") if anytrue([for a in flatten([s.Action]) : startswith(a, "s3:")])
    ])
    error_message = "No S3 statement in the apply policy may have the resource \"*\"."
  }

  assert {
    condition = one([
      for s in jsondecode(aws_iam_role_policy.terraform_apply.policy).Statement : s.Resource if s.Sid == "ManageSiteBuckets"
      ]) == [
      "arn:aws:s3:::portfolio-site-692112934115",
      "arn:aws:s3:::portfolio-site-692112934115/*",
      "arn:aws:s3:::portfolio-logs-692112934115",
      "arn:aws:s3:::portfolio-logs-692112934115/*",
    ]
    error_message = "s3:* must reach only the site and logs buckets and their objects."
  }

  assert {
    condition = toset(flatten([
      for s in jsondecode(aws_iam_role_policy.terraform_apply.policy).Statement : flatten([s.Resource])
      if s.Effect == "Allow" && anytrue([for a in flatten([s.Action]) : startswith(a, "s3:")]) && s.Sid != "ManageSiteBuckets"
      ])) == toset([
      "arn:aws:s3:::portfolio-tfstate-692112934115",
      "arn:aws:s3:::portfolio-tfstate-692112934115/site/terraform.tfstate",
      "arn:aws:s3:::portfolio-tfstate-692112934115/site/terraform.tfstate.tflock",
    ])
    error_message = "In the state bucket, the apply role may reach only the bucket list, the site state and its lock file."
  }

  # Only these statements may have the resource "*". Each has a reason in
  # terraform_ci_roles.tf.
  assert {
    condition = toset([
      for s in jsondecode(aws_iam_role_policy.terraform_apply.policy).Statement : s.Sid
      if s.Effect == "Allow" && contains(flatten([s.Resource]), "*")
    ]) == toset(["ReadRoute53", "ManageSiteServices"])
    error_message = "Only ReadRoute53 and ManageSiteServices may have the resource \"*\"."
  }

  # A new action on the resource "*" must fail a test.
  assert {
    condition = one([
      for s in jsondecode(aws_iam_role_policy.terraform_apply.policy).Statement : s.Action if s.Sid == "ReadRoute53"
    ]) == ["route53:Get*", "route53:List*"]
    error_message = "ReadRoute53 must allow exactly route53:Get* and route53:List*."
  }

  assert {
    condition = one([
      for s in jsondecode(aws_iam_role_policy.terraform_apply.policy).Statement : s.Action if s.Sid == "ManageSiteServices"
      ]) == [
      "cloudfront:*",
      "acm:*",
      "logs:*Delivery*",
      "logs:TagResource",
      "logs:UntagResource",
      "logs:ListTagsForResource",
    ]
    error_message = "ManageSiteServices must allow exactly the CloudFront, ACM and log delivery actions in terraform_ci_roles.tf."
  }

  assert {
    condition     = aws_iam_role_policy.terraform_apply.role == "portfolio-terraform-apply"
    error_message = "The apply policy must attach to portfolio-terraform-apply."
  }
}

run "plan_permissions_write_only_the_state_lock_file" {
  command = apply

  assert {
    condition     = aws_iam_role_policy.terraform_plan.role == "portfolio-terraform-plan"
    error_message = "The plan policy must attach to portfolio-terraform-plan."
  }

  assert {
    condition     = alltrue([for s in jsondecode(aws_iam_role_policy.terraform_plan.policy).Statement : s.Effect == "Allow"])
    error_message = "The plan policy must hold only Allow statements."
  }

  # Every action outside the lock statement is a read: s3:ListBucket,
  # s3:GetObject, or an action that starts with Get, List, Describe or View.
  assert {
    condition = alltrue(flatten([
      for s in jsondecode(aws_iam_role_policy.terraform_plan.policy).Statement : [
        for a in flatten([s.Action]) : can(regex("^[a-z0-9]+:(Get|List|Describe|View)", a))
      ] if s.Sid != "WriteSiteStateLock"
    ]))
    error_message = "Outside the lock statement, the plan policy must allow only Get, List, Describe and View actions."
  }

  assert {
    condition = one([
      for s in jsondecode(aws_iam_role_policy.terraform_plan.policy).Statement : s if s.Sid == "WriteSiteStateLock"
      ]) == {
      Sid      = "WriteSiteStateLock"
      Effect   = "Allow"
      Action   = ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"]
      Resource = "arn:aws:s3:::portfolio-tfstate-692112934115/site/terraform.tfstate.tflock"
    }
    error_message = "The plan policy may write, read and delete the site state lock file and nothing else."
  }

  # infra/site manages no IAM resource, so the plan needs no IAM read.
  assert {
    condition = !anytrue(flatten([
      for s in jsondecode(aws_iam_role_policy.terraform_plan.policy).Statement : [
        for a in flatten([s.Action]) : startswith(a, "iam:")
      ]
    ]))
    error_message = "The plan policy must hold no IAM action."
  }

  assert {
    condition = one([
      for s in jsondecode(aws_iam_role_policy.terraform_plan.policy).Statement : s.Resource if s.Sid == "ReadSiteState"
    ]) == "arn:aws:s3:::portfolio-tfstate-692112934115/site/terraform.tfstate"
    error_message = "The plan role may read the site state only, not the bootstrap state."
  }

  # ReadSiteServices is the only plan statement with the resource "*". A new
  # action on "*" must fail a test.
  assert {
    condition = toset([
      for s in jsondecode(aws_iam_role_policy.terraform_plan.policy).Statement : s.Sid
      if contains(flatten([s.Resource]), "*")
    ]) == toset(["ReadSiteServices"])
    error_message = "Only ReadSiteServices may have the resource \"*\" in the plan policy."
  }

  assert {
    condition = one([
      for s in jsondecode(aws_iam_role_policy.terraform_plan.policy).Statement : s.Action if s.Sid == "ReadSiteServices"
      ]) == [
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
    error_message = "ReadSiteServices must allow exactly the read actions in terraform_ci_roles.tf."
  }
}
