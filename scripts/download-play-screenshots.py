#!/usr/bin/env python3
"""Download Play Store screenshots for F-Droid metadata."""
import re
import urllib.request
from pathlib import Path

PLAY_URL = (
    "https://play.google.com/store/apps/details"
    "?id=com.anonymous.claimlynative&hl=en_US"
)
OUT_DIR = Path(__file__).resolve().parents[1] / "fdroid" / "store-assets" / "en-US" / "images"


def fetch_html() -> str:
    req = urllib.request.Request(PLAY_URL, headers={"User-Agent": "Mozilla/5.0"})
    return urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")


def main() -> None:
    html = fetch_html()
    all_urls = sorted(set(re.findall(r"https://play-lh\.googleusercontent\.com/[^\s\"'<>]+", html)))
    phone = [u for u in all_urls if "w1052-h592" in u]
    # Deduplicate by image id (strip size suffix)
    seen: set[str] = set()
    unique: list[str] = []
    for u in phone:
        base = u.split("=")[0]
        if base in seen:
            continue
        seen.add(base)
        unique.append(u)

    phone_dir = OUT_DIR / "phoneScreenshots"
    phone_dir.mkdir(parents=True, exist_ok=True)
    for i, url in enumerate(unique[:8], start=1):
        dest = phone_dir / f"{i}.png"
        print(f"Downloading {url} -> {dest}")
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        data = urllib.request.urlopen(req, timeout=60).read()
        dest.write_bytes(data)

    # Icon / feature from play (best-effort)
    icon_candidates = [u for u in all_urls if "=s512" in u or "=w512-h512" in u]
    if icon_candidates:
        icon_url = icon_candidates[0].split("=")[0] + "=w512-h512"
        icon_dest = OUT_DIR / "icon.png"
        print(f"Icon {icon_url}")
        req = urllib.request.Request(icon_url, headers={"User-Agent": "Mozilla/5.0"})
        icon_dest.write_bytes(urllib.request.urlopen(req, timeout=60).read())

    print(f"Saved {len(unique)} phone screenshots under {phone_dir}")


if __name__ == "__main__":
    main()
