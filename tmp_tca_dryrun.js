require("dotenv").config();
const base = process.env.EXPO_PUBLIC_SUPABASE_URL.replace(/\/+$/,"");
const url = base + "/functions/v1/tca-ingest";
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
fetch(url,{
  method:"POST",
  headers:{
    "Content-Type":"application/json",
    "apikey": key,
    "Authorization":"Bearer " + key,
    "x-sync-secret": process.env.TCA_INGEST_SECRET
  },
  body: JSON.stringify({ limit: 20, dryRun: true, maxPages: 7 })
}).then(r=>r.text()).then(console.log).catch(console.error);
