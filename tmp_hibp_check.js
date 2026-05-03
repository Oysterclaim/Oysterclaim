require("dotenv").config();

const base = String(process.env.EXPO_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
const key = String(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "");
const email = "ulofeuduokhai@gmail.com";

if (!base) throw new Error("Missing EXPO_PUBLIC_SUPABASE_URL");
if (!key) throw new Error("Missing EXPO_PUBLIC_SUPABASE_ANON_KEY");

const url = base + "/functions/v1/hibp-breach-scan";

fetch(url, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    apikey: key,
    Authorization: "Bearer " + key,
  },
  body: JSON.stringify({ email, trigger: "manual" }),
})
  .then(async (r) => {
    const text = await r.text();
    let json = {};
    try { json = text ? JSON.parse(text) : {}; } catch {}
    console.log("status", r.status);
    console.log("scannedBreaches", json.scannedBreaches);
    console.log("usableBreaches", json.usableBreaches);
    console.log("previewBreaches", Array.isArray(json.previewBreaches) ? json.previewBreaches.length : "(missing)");
    if (json.error) console.log("error", json.error);
    if (!r.ok) process.exit(1);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
