# Push fdroid/fdroiddata-mr/MR_DESCRIPTION.md to GitLab MR !38531 via glab (no browser).
param(
  [string]$Repo = "fdroid/fdroiddata",
  [string]$MrIid = "38531",
  [string]$BodyFile = (Join-Path $PSScriptRoot "..\fdroid\fdroiddata-mr\MR_DESCRIPTION.md")
)

$ErrorActionPreference = "Stop"
$BodyFile = (Resolve-Path $BodyFile).Path
# Read UTF-8 without BOM so em dashes and backticks are not corrupted on upload.
$utf8NoBom = New-Object System.Text.UTF8Encoding $false
$desc = [System.IO.File]::ReadAllText($BodyFile, $utf8NoBom)

glab auth status | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Not authenticated. Run one of:" -ForegroundColor Yellow
  Write-Host "  powershell -File scripts/glab-auth-pat.ps1    # paste a Personal Access Token"
  Write-Host "  powershell -File scripts/glab-auth-device.ps1 # device code at gitlab.com/oauth/device"
  exit 1
}

glab mr update $MrIid --repo $Repo --description $desc --yes
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Updated https://gitlab.com/$Repo/-/merge_requests/$MrIid"
