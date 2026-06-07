# Authenticate glab with a GitLab Personal Access Token (no browser OAuth).
# Create token: https://gitlab.com/-/user_settings/personal_access_tokens
# Scopes: api (required). Optional: write_repository for git push over HTTPS.
param(
  [string]$Token = $env:GITLAB_TOKEN
)

$ErrorActionPreference = "Stop"

if (-not $Token) {
  $Token = Read-Host "Paste GitLab PAT (glpat-...)"
}

$Token = $Token.Trim()
if (-not $Token) {
  Write-Error "No token provided. Set GITLAB_TOKEN or paste at prompt."
}

glab auth login --hostname gitlab.com --token $Token --api-protocol https --git-protocol https
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "glab authenticated. Test with: glab auth status"
Write-Host "Update MR: npm run fdroid:update-mr-description"
