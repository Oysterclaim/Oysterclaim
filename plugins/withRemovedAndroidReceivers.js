const fs = require("node:fs");
const path = require("node:path");
const { withAndroidManifest, withDangerousMod } = require("@expo/config-plugins");

const RECEIVERS_TO_REMOVE = [
  "androidx.profileinstaller.ProfileInstallReceiver",
  "com.google.android.datatransport.runtime.scheduling.jobscheduling.AlarmManagerSchedulerBroadcastReceiver",
  "com.google.firebase.iid.FirebaseInstanceIdReceiver",
];

const SERVICES_TO_REMOVE = ["expo.modules.notifications.service.NotificationsService"];

function ensureToolsNamespace(manifest) {
  manifest.manifest.$ = manifest.manifest.$ || {};
  if (!manifest.manifest.$["xmlns:tools"]) {
    manifest.manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
  }
}

function ensureReceiverRemovalEntries(application) {
  application.receiver = application.receiver || [];

  for (const receiverName of RECEIVERS_TO_REMOVE) {
    const exists = application.receiver.some(
      (receiver) =>
        receiver?.$?.["android:name"] === receiverName && receiver?.$?.["tools:node"] === "remove",
    );
    if (exists) continue;

    application.receiver.push({
      $: {
        "android:name": receiverName,
        "tools:node": "remove",
      },
    });
  }
}

function ensureServiceRemovalEntries(application) {
  application.service = application.service || [];

  for (const serviceName of SERVICES_TO_REMOVE) {
    const exists = application.service.some(
      (service) => service?.$?.["android:name"] === serviceName && service?.$?.["tools:node"] === "remove",
    );
    if (exists) continue;

    application.service.push({
      $: {
        "android:name": serviceName,
        "tools:node": "remove",
      },
    });
  }
}

function hardenApplicationFlags(application) {
  application.$ = application.$ || {};
  application.$["android:allowBackup"] = "false";
  application.$["android:fullBackupContent"] = "false";
  application.$["android:dataExtractionRules"] = "@xml/data_extraction_rules";
}

function ensureDataExtractionRulesFile(androidProjectRoot) {
  const xmlDir = path.join(androidProjectRoot, "app", "src", "main", "res", "xml");
  const targetPath = path.join(xmlDir, "data_extraction_rules.xml");
  const contents = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    <exclude domain="root" path="." />
  </cloud-backup>
  <device-transfer>
    <exclude domain="root" path="." />
  </device-transfer>
</data-extraction-rules>
`;

  fs.mkdirSync(xmlDir, { recursive: true });
  fs.writeFileSync(targetPath, contents, "utf8");
}

module.exports = function withRemovedAndroidReceivers(config) {
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults;
    ensureToolsNamespace(manifest);

    const application = manifest.manifest.application?.[0];
    if (application) {
      hardenApplicationFlags(application);
      ensureReceiverRemovalEntries(application);
      ensureServiceRemovalEntries(application);
    }

    return mod;
  });

  return withDangerousMod(config, [
    "android",
    async (mod) => {
      ensureDataExtractionRulesFile(mod.modRequest.platformProjectRoot);
      return mod;
    },
  ]);
};
