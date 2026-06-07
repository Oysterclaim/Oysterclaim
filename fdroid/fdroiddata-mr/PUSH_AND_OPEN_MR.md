# Push fdroiddata MR (one-time GitLab setup)

The branch **`add-com.oysterclaim.app`** is ready locally at:

`C:\Users\Ulofe\Downloads\fdroiddata-oysterclaim`

It includes `metadata/com.oysterclaim.app.yml` (pinned **`commit: v1.0.7`**) and phone screenshots from `fdroid/store-assets/`.

## Steps

1. **Fork** [fdroid/fdroiddata](https://gitlab.com/fdroid/fdroiddata/-/forks/new) on GitLab (sign in if prompted).

2. **Add your fork as remote** (replace `YOUR_GITLAB_USER`):

```powershell
cd C:\Users\Ulofe\Downloads\fdroiddata-oysterclaim
git remote add fork https://gitlab.com/YOUR_GITLAB_USER/fdroiddata.git
git push -u fork add-com.oysterclaim.app
```

3. **Open merge request** — GitLab shows a link after push, or:

https://gitlab.com/fdroid/fdroiddata/-/merge_requests/new?merge_request[source_branch]=add-com.oysterclaim.app

4. **Update MR description** (no browser OAuth required):

   ```powershell
   npm run fdroid:update-mr-description
   ```

   First-time GitLab auth (pick one):

   - **PAT (recommended):** create token at https://gitlab.com/-/user_settings/personal_access_tokens (`api` scope), then:
     ```powershell
     $env:GITLAB_TOKEN = "glpat-..."
     npm run fdroid:glab-auth-pat
     ```
   - **Device code:** `npm run fdroid:glab-auth-device` → open https://gitlab.com/oauth/device and enter the code.

   Manual fallback: paste [`MR_DESCRIPTION.md`](./MR_DESCRIPTION.md) at https://gitlab.com/fdroid/fdroiddata/-/merge_requests/38531/edit

## Re-run from oysterclaim repo (after metadata changes)

```bash
python scripts/download-play-screenshots.py
python scripts/prepare-fdroiddata-mr.py
```
