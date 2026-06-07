#!/usr/bin/env python3
"""Push MR_DESCRIPTION.md to GitLab merge request (fdroiddata !38531)."""
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BODY_PATH = ROOT / "fdroid" / "fdroiddata-mr" / "MR_DESCRIPTION.md"
PROJECT = os.environ.get("FDROIDDATA_PROJECT", "fdroid%2Ffdroiddata")
MR_IID = os.environ.get("FDROID_MR_IID", "38531")
def _token_from_glab_config() -> str | None:
    cfg = Path.home() / ".config" / "glab-cli" / "config.yml"
    if not cfg.is_file():
        return None
    for line in cfg.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if stripped.startswith("token:"):
            value = stripped.split(":", 1)[1].strip()
            if value.startswith("!!null "):
                return value.split(" ", 1)[1]
            return value or None
    return None


TOKEN = os.environ.get("GITLAB_TOKEN") or os.environ.get("GLAB_TOKEN") or _token_from_glab_config()


def main() -> None:
    if not TOKEN:
        print(
            "No token. Prefer: npm run fdroid:update-mr-description (uses glab).\n"
            "Or set GITLAB_TOKEN / run: powershell -File scripts/glab-auth-pat.ps1",
            file=sys.stderr,
        )
        sys.exit(1)
    if not BODY_PATH.is_file():
        print(f"Missing {BODY_PATH}", file=sys.stderr)
        sys.exit(1)
    body = BODY_PATH.read_text(encoding="utf-8")
    url = f"https://gitlab.com/api/v4/projects/{PROJECT}/merge_requests/{MR_IID}"
    data = urllib.parse.urlencode({"description": body}).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        method="PUT",
        headers={
            "PRIVATE-TOKEN": TOKEN,
            "Content-Type": "application/x-www-form-urlencoded",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            payload = resp.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        print(f"GitLab API error {exc.code}: {exc.read().decode('utf-8', errors='replace')}", file=sys.stderr)
        sys.exit(1)
    print(f"Updated MR !{MR_IID} description ({len(body)} chars).")
    if '"web_url"' in payload:
        import json

        print(json.loads(payload).get("web_url", ""))


if __name__ == "__main__":
    import urllib.parse

    main()
