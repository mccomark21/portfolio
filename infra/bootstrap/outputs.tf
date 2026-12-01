output "state_bucket" {
  description = "Bucket for the backend \"s3\" block of every stack in infra/."
  value       = aws_s3_bucket.state.bucket
}

output "terraform_role_arn" {
  description = "The role to assume for the site stack. Put it in the AWS CLI profile named portfolio-terraform."
  value       = aws_iam_role.terraform.arn
}

output "deploy_role_arn" {
  description = "Role for deploy.yml to assume through OIDC (#13)."
  value       = aws_iam_role.deploy.arn
}

output "site_bucket_name" {
  description = "Bucket name the site stack (#12) must create. The deploy role is scoped to it."
  value       = var.site_bucket_name
}

output "terraform_plan_role_arn" {
  description = "Role for the plan job in terraform.yml to assume through OIDC on a pull request (#42)."
  value       = aws_iam_role.terraform_plan.arn
}

output "terraform_apply_role_arn" {
  description = "Role for the apply job in terraform.yml to assume through OIDC from the terraform-apply environment (#42)."
  value       = aws_iam_role.terraform_apply.arn
}
