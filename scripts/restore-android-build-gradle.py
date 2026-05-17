#!/usr/bin/env python3
"""Restore apps/mobile/android/app/build.gradle from git HEAD with signing-config fix."""
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / "apps/mobile/android/app/build.gradle"
text = subprocess.check_output(
    ["git", "show", "HEAD:apps/mobile/android/app/build.gradle"],
    cwd=root,
    text=True,
)
old = """        release {
            if (!claimlyUnsignedRelease) {
                if (!hasCompleteReleaseSigningConfig) {
                    throw new GradleException("Missing release signing config. Provide android/keystore.properties or CLAIMLY_RELEASE_* environment variables.")
                }

                signingConfig signingConfigs.release
            }"""
new = """        release {
            if (!claimlyUnsignedRelease && hasCompleteReleaseSigningConfig) {
                signingConfig signingConfigs.release
            }"""
if old not in text:
    raise SystemExit("Expected release signing block not found in HEAD build.gradle")
text = text.replace(old, new)
insert = """
gradle.taskGraph.whenReady { graph ->
    if (claimlyUnsignedRelease) {
        return
    }
    def needsPlayReleaseSigning = graph.allTasks.any { task ->
        task.name == "assemblePlayRelease" || task.name == "bundlePlayRelease"
    }
    if (needsPlayReleaseSigning && !hasCompleteReleaseSigningConfig) {
        throw new GradleException(
            "Missing release signing config. Provide android/keystore.properties or CLAIMLY_RELEASE_* environment variables, or pass -PclaimlyUnsignedRelease=true for unsigned fdroid builds."
        )
    }
}

"""
marker = "// Ensure Metro / app.config.js see EXPO_PUBLIC_BUILD_CHANNEL"
text = text.replace(marker, insert + marker)
out.write_bytes(text.encode("utf-8").replace(b"\r\n", b"\n"))
print(f"Wrote {out} ({out.stat().st_size} bytes)")
