terraform {
  # 1.10 adds S3 native state locking (use_lockfile).
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

# For the owner, every call runs as portfolio-terraform, assumed from the
# AdminAccess role behind AWS_PROFILE=portfolio. In terraform.yml, the job
# sets TF_VAR_assume_terraform_role=false and the provider uses the OIDC
# credentials of portfolio-terraform-plan or portfolio-terraform-apply. The
# bootstrap stack (infra/bootstrap) creates all three roles.
provider "aws" {
  # CloudFront reads certificates only from us-east-1.
  region = "us-east-1"

  # Stop before any change if the credentials point at a different account.
  allowed_account_ids = [var.account_id]

  dynamic "assume_role" {
    for_each = var.assume_terraform_role ? [1] : []

    content {
      role_arn     = "arn:aws:iam::${var.account_id}:role/portfolio-terraform"
      session_name = "portfolio-site"
    }
  }

  default_tags {
    tags = {
      Project   = "portfolio"
      Stack     = "site"
      ManagedBy = "terraform"
    }
  }
}
