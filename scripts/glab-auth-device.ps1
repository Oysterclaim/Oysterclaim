# Device OAuth (no browser redirect on this machine). Open the URL on phone/another browser.
$ErrorActionPreference = "Stop"
Write-Host "Starting GitLab device authorization (alternative to web login)..."
Write-Host "When prompted, open https://gitlab.com/oauth/device and enter the one-time code."
glab auth login --hostname gitlab.com --device --git-protocol https
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Authenticated. Run: npm run fdroid:update-mr-description"
