# A backend block cannot read variables. So the role that the backend assumes
# is not here. The owner passes it with
# `terraform init -backend-config=owner.s3.tfbackend`. terraform.yml passes
# nothing, and the backend uses the OIDC credentials of the job.
terraform {
  backend "s3" {
    bucket       = "portfolio-tfstate-692112934115"
    key          = "site/terraform.tfstate"
    region       = "us-east-1"
    use_lockfile = true
    encrypt      = true
  }
}
