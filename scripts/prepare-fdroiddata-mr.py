#!/usr/bin/env python3
"""Copy metadata + Play screenshots into a local fdroiddata clone branch."""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FDROIDDATA = Path(
    sys.argv[1] if len(sys.argv) > 1 else Path.home() / "Downloads" / "fdroiddata-oysterclaim"
)
APP_ID = "com.oysterclaim.app"
BRANCH = "add-com.oysterclaim.app"
META_SRC = ROOT / "fdroid" / "metadata" / "com.oysterclaim.app.fdroid.yml"
ASSETS = ROOT / "fdroid" / "store-assets" / "en-US" / "images"
RELEASE_TAG = "v1.0.7"
try:
    COMMIT_SHA = subprocess.check_output(
        ["git", "rev-parse", f"{RELEASE_TAG}^{{commit}}"], cwd=ROOT, text=True
    ).strip()
except subprocess.CalledProcessError:
    COMMIT_SHA = "(tag not pushed yet — run: git tag -a v1.0.6 && git push origin v1.0.6)"


def main() -> None:
    if not FDROIDDATA.is_dir():
        print(f"Clone fdroiddata first: git clone https://gitlab.com/fdroid/fdroiddata.git {FDROIDDATA}")
        sys.exit(1)

    subprocess.run(["git", "fetch", "origin", "master"], cwd=FDROIDDATA, check=False)
    subprocess.run(["git", "fetch", "fork", BRANCH], cwd=FDROIDDATA, check=False)
    # Reuse existing MR branch when present; only create from master when new.
    branch_exists = (
        subprocess.run(
            ["git", "rev-parse", "--verify", BRANCH],
            cwd=FDROIDDATA,
            capture_output=True,
        ).returncode
        == 0
    )
    if branch_exists:
        subprocess.run(["git", "checkout", BRANCH], cwd=FDROIDDATA, check=True)
        subprocess.run(["git", "rebase", "origin/master"], cwd=FDROIDDATA, check=False)
    else:
        subprocess.run(["git", "checkout", "-B", BRANCH, "origin/master"], cwd=FDROIDDATA, check=True)

    meta_yml = FDROIDDATA / "metadata" / f"{APP_ID}.yml"
    meta_dir = FDROIDDATA / "metadata" / APP_ID / "en-US" / "images"

    text = META_SRC.read_text(encoding="utf-8")
    # Tag pin (fdroid resolves GitHub tags); COMMIT_SHA logged in commit message.
    _ = COMMIT_SHA
    meta_yml.write_text(text, encoding="utf-8", newline="\n")

    if meta_dir.exists():
        shutil.rmtree(meta_dir.parent.parent.parent)
    phone_dst = meta_dir / "phoneScreenshots"
    phone_dst.mkdir(parents=True, exist_ok=True)
    src_phone = ASSETS / "phoneScreenshots"
    if src_phone.is_dir():
        for png in sorted(src_phone.glob("*.png")):
            shutil.copy2(png, phone_dst / png.name)
    icon_src = ASSETS / "icon.png"
    if icon_src.is_file():
        shutil.copy2(icon_src, meta_dir / "icon.png")

    summary_src = ASSETS.parent / "summary.txt"
    if summary_src.is_file():
        (meta_dir.parent / "summary.txt").write_text(
            summary_src.read_text(encoding="utf-8"), encoding="utf-8", newline="\n"
        )

    subprocess.run(["git", "add", f"metadata/{APP_ID}.yml", f"metadata/{APP_ID}/"], cwd=FDROIDDATA, check=True)
    status = subprocess.run(["git", "status", "--short"], cwd=FDROIDDATA, capture_output=True, text=True)
    print(status.stdout)
    if not status.stdout.strip():
        print("Nothing to commit.")
        return
    subprocess.run(
        [
            "git",
            "commit",
            "-m",
            f"metadata: add {APP_ID} (OysterClaim v1.0.7)\n\n"
            f"Upstream: https://github.com/Oysterclaim/oysterclaim\n"
            f"Pinned: {COMMIT_SHA} (tag {RELEASE_TAG})\n"
            "Screenshots from Play Store listing (same app UI).",
        ],
        cwd=FDROIDDATA,
        check=True,
    )
    print(f"\nBranch '{BRANCH}' ready in {FDROIDDATA}")
    print("Push to your GitLab fork, then open MR:")
    print("  git push -u origin add-com.oysterclaim.app")
    print("  https://gitlab.com/fdroid/fdroiddata/-/merge_requests/new")


if __name__ == "__main__":
    main()
