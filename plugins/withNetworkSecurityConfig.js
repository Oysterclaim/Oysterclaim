const fs = require("node:fs");
const path = require("node:path");
const { withAndroidManifest, withDangerousMod } = require("@expo/config-plugins");
const { AndroidConfig } = require("@expo/config-plugins");

function mergeToolsReplace(application, attr) {
  application.$ = application.$ || {};
  const existing = application.$["tools:replace"];
  const parts = existing
    ? String(existing)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  if (!parts.includes(attr)) parts.push(attr);
  application.$["tools:replace"] = parts.join(",");
}

/**
 * Phase 4 (F-Droid): ship a committed network security baseline without legacy domain pins
 * (e.g. tryclaimly.app). Cleartext is off; TLS uses the system trust store so official
 * settlement sites and your APIs work normally.
 */
module.exports = function withNetworkSecurityConfig(config) {
  config = withDangerousMod(config, [
    "android",
    async (mod) => {
      const xmlDir = path.join(mod.modRequest.platformProjectRoot, "app", "src", "main", "res", "xml");
      const targetPath = path.join(xmlDir, "network_security_config.xml");
      const contents = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <!-- No cleartext; no custom pins. User-initiated HTTPS to settlement admins + configured APIs. -->
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors>
      <certificates src="system" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(targetPath, contents, "utf8");
      return mod;
    },
  ]);

  return withAndroidManifest(config, (mod) => { // NOSONAR — Expo config-plugin contract: return `mod` after mutation.
    const manifest = mod.modResults;
    AndroidConfig.Manifest.ensureToolsAvailable(manifest);
    const application = manifest.manifest.application?.[0];
    if (!application) return mod;
    mergeToolsReplace(application, "android:networkSecurityConfig");
    application.$ = application.$ || {};
    application.$["android:networkSecurityConfig"] = "@xml/network_security_config";
    return mod;
  });
};
