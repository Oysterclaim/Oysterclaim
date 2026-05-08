import type { Adapter } from "./types";
import { resolveCanonicalClaimId } from "../claimIdAliases";
import { logError } from "../runtimeLogger";
import { validateAdapter, AdapterValidationError } from "./validators";

// Load all adapter JSON files using require (React Native compatible)
const adapter001 = require("../../data/adapters/claim-01-amazon-prime-d31838ae.json");
const adapter002 = require("../../data/adapters/claim-02-google-play-store-antitrust-0303b989.json");
const adapter003 = require("../../data/adapters/claim-03-toyota-camry-hvac-california-e32435ae.json");
const adapter004 = require("../../data/adapters/claim-04-toyota-of-north-miami-unwanted-texts-996804c4.json");
const adapter005 = require("../../data/adapters/claim-05-branford-manor-2318a026.json");
const adapter006 = require("../../data/adapters/claim-06-ford-powershift-transmissions-e5c5052b.json");
const adapter007 = require("../../data/adapters/claim-07-toyota-airbag-control-units-1f372897.json");
const adapter008 = require("../../data/adapters/claim-08-wells-fargo-free-trial-billing-fc314139.json");
const adapter009 = require("../../data/adapters/claim-09-wells-fargo-cares-act-forbearance-california-9d86eb69.json");
const adapter010 = require("../../data/adapters/claim-10-robinhood-order-flow-8bb59ae1.json");
const adapter011 = require("../../data/adapters/claim-11-kaiser-permanente-out-of-network-claims-cdfa1229.json");
const adapter012 = require("../../data/adapters/claim-12-kaiser-data-privacy-727ecb28.json");
const adapter013 = require("../../data/adapters/claim-13-new-york-times-subscriptions-e3eb8652.json");
const adapter014 = require("../../data/adapters/claim-14-capital-one-credit-reports-06b2bf95.json");
const adapter015 = require("../../data/adapters/claim-15-simpson-strong-tie-data-breach-9e2b99c6.json");
const adapter016 = require("../../data/adapters/claim-16-the-lampo-group-unwanted-texts-81affb2f.json");
const adapter017 = require("../../data/adapters/claim-17-first-commonwealth-federal-credit-union-data-breach-c76c3afd.json");
const adapter018 = require("../../data/adapters/claim-18-word-and-brown-insurance-administrators-data-breach-2b1778ec.json");
const adapter019 = require("../../data/adapters/claim-19-university-of-southern-california-covid-tuition-ef9b1c49.json");
const adapter020 = require("../../data/adapters/claim-20-zoa-energy-preservatives-8960d047.json");
const adapter021 = require("../../data/adapters/claim-21-hyundai-kia-vehicle-theft-settlement-5cf8d3a7.json");
const adapter022 = require("../../data/adapters/claim-22-balance-of-nature-supplements-7df3b2e6.json");
const adapter023 = require("../../data/adapters/claim-23-doordash-california-driver-restitution-3f4c2c91.json");
const adapter024 = require("../../data/adapters/claim-24-siriusxm-tcpa-telemarketing-6ed7b7b9.json");
const adapter025 = require("../../data/adapters/claim-25-michael-kors-outlet-pricing-1178b6ae.json");
const adapter026 = require("../../data/adapters/claim-26-panda-express-data-breach-b0f10a74.json");
const adapter027 = require("../../data/adapters/claim-27-dollar-general-shelf-pricing-b8b0306b.json");
const adapter028 = require("../../data/adapters/claim-28-la-times-cipa-tracker-3b13aa5c.json");
const adapter029 = require("../../data/adapters/claim-29-justplay-bipa-biometric-illinois-33e8f9a1.json");
const adapter030 = require("../../data/adapters/claim-30-tinder-age-discrimination-california-9ad65f2b.json");
const adapter031 = require("../../data/adapters/claim-31-visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19.json");
const adapter037 = require("../../data/adapters/claim-37-hyundai-kia-airbag-control-unit.json");
const adapter038 = require("../../data/adapters/claim-38-mitsubishi-airbag-control-unit.json");
const adapter039 = require("../../data/adapters/claim-39-beef-antitrust.json");
const adapter040 = require("../../data/adapters/claim-40-23andme-data-breach.json");
const adapter041 = require("../../data/adapters/claim-41-facebook-user-privacy-settlement-2023-c0f9a8e1.json");
const adapter042 = require("../../data/adapters/claim-42-american-addiction-centers-data-breach.json");
const adapter043 = require("../../data/adapters/claim-43-gskill-dram-memory-settlement.json");
const adapter044 = require("../../data/adapters/claim-44-datamaxx-data-incident-settlement.json");
const adapter045 = require("../../data/adapters/claim-45-catholic-health-system-privacy-settlement.json");
const adapter046 = require("../../data/adapters/claim-46-gen-digital-lifelock-norton-ivr-settlement.json");
const adapter047 = require("../../data/adapters/claim-47-nrs-pay-tcpa-settlement.json");
const adapter048 = require("../../data/adapters/claim-48-gamespot-cipa-settlement.json");
const adapter049 = require("../../data/adapters/claim-49-usaa-late-fee-litigation.json");
const adapter050 = require("../../data/adapters/claim-50-pregon-v-state-farm-settlement.json");
const adapter051 = require("../../data/adapters/claim-51-northwestern-covid-tuition-refund.json");
const adapter052 = require("../../data/adapters/claim-52-nissan-north-america-data-breach-settlement-867e5f34.json");

// Registry of all adapters
const ADAPTER_REGISTRY: Adapter[] = [];

// Validate and register adapters
function registerAdapter(data: unknown, name: string): void {
  try {
    validateAdapter(data);
    ADAPTER_REGISTRY.push(data as Adapter);
  } catch (err) {
    if (err instanceof AdapterValidationError) {
      logError(`Failed to load adapter ${name}`, err.message);
    } else {
      logError(`Unexpected error loading adapter ${name}`, err);
    }
  }
}

// Register all adapters
registerAdapter(adapter001, "claim-01-amazon-prime-d31838ae");
registerAdapter(adapter002, "claim-02-google-play-store-antitrust-0303b989");
registerAdapter(adapter003, "claim-03-toyota-camry-hvac-california-e32435ae");
registerAdapter(adapter004, "claim-04-toyota-of-north-miami-unwanted-texts-996804c4");
registerAdapter(adapter005, "claim-05-branford-manor-2318a026");
registerAdapter(adapter006, "claim-06-ford-powershift-transmissions-e5c5052b");
registerAdapter(adapter007, "claim-07-toyota-airbag-control-units-1f372897");
registerAdapter(adapter008, "claim-08-wells-fargo-free-trial-billing-fc314139");
registerAdapter(adapter009, "claim-09-wells-fargo-cares-act-forbearance-california-9d86eb69");
registerAdapter(adapter010, "claim-10-robinhood-order-flow-8bb59ae1");
registerAdapter(adapter011, "claim-11-kaiser-permanente-out-of-network-claims-cdfa1229");
registerAdapter(adapter012, "claim-12-kaiser-data-privacy-727ecb28");
registerAdapter(adapter013, "claim-13-new-york-times-subscriptions-e3eb8652");
registerAdapter(adapter014, "claim-14-capital-one-credit-reports-06b2bf95");
registerAdapter(adapter015, "claim-15-simpson-strong-tie-data-breach-9e2b99c6");
registerAdapter(adapter016, "claim-16-the-lampo-group-unwanted-texts-81affb2f");
registerAdapter(adapter017, "claim-17-first-commonwealth-federal-credit-union-data-breach-c76c3afd");
registerAdapter(adapter018, "claim-18-word-and-brown-insurance-administrators-data-breach-2b1778ec");
registerAdapter(adapter019, "claim-19-university-of-southern-california-covid-tuition-ef9b1c49");
registerAdapter(adapter020, "claim-20-zoa-energy-preservatives-8960d047");
registerAdapter(adapter021, "claim-21-hyundai-kia-vehicle-theft-settlement-5cf8d3a7");
registerAdapter(adapter022, "claim-22-balance-of-nature-supplements-7df3b2e6");
registerAdapter(adapter023, "claim-23-doordash-california-driver-restitution-3f4c2c91");
registerAdapter(adapter024, "claim-24-siriusxm-tcpa-telemarketing-6ed7b7b9");
registerAdapter(adapter025, "claim-25-michael-kors-outlet-pricing-1178b6ae");
registerAdapter(adapter026, "claim-26-panda-express-data-breach-b0f10a74");
registerAdapter(adapter027, "claim-27-dollar-general-shelf-pricing-b8b0306b");
registerAdapter(adapter028, "claim-28-la-times-cipa-tracker-3b13aa5c");
registerAdapter(adapter029, "claim-29-justplay-bipa-biometric-illinois-33e8f9a1");
registerAdapter(adapter030, "claim-30-tinder-age-discrimination-california-9ad65f2b");
registerAdapter(adapter031, "claim-31-visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19");
registerAdapter(adapter037, "claim-37-hyundai-kia-airbag-control-unit");
registerAdapter(adapter038, "claim-38-mitsubishi-airbag-control-unit");
registerAdapter(adapter039, "claim-39-beef-antitrust");
registerAdapter(adapter040, "claim-40-23andme-data-breach");
registerAdapter(adapter041, "claim-41-facebook-user-privacy-settlement-2023-c0f9a8e1");
registerAdapter(adapter042, "claim-42-american-addiction-centers-data-breach");
registerAdapter(adapter043, "claim-43-gskill-dram-memory-settlement");
registerAdapter(adapter044, "claim-44-datamaxx-data-incident-settlement");
registerAdapter(adapter045, "claim-45-catholic-health-system-privacy-settlement");
registerAdapter(adapter046, "claim-46-gen-digital-lifelock-norton-ivr-settlement");
registerAdapter(adapter047, "claim-47-nrs-pay-tcpa-settlement");
registerAdapter(adapter048, "claim-48-gamespot-cipa-settlement");
registerAdapter(adapter049, "claim-49-usaa-late-fee-litigation");
registerAdapter(adapter050, "claim-50-pregon-v-state-farm-settlement");
registerAdapter(adapter051, "claim-51-northwestern-covid-tuition-refund");
registerAdapter(adapter052, "claim-52-nissan-north-america-data-breach-settlement-867e5f34");

/**
 * Get an adapter by claim_id.
 * Returns null if not found or if adapter status is not "live" (in production).
 */
export function getAdapter(claimId: string, productionOnly: boolean = false): Adapter | null {
  const id = resolveCanonicalClaimId(claimId);
  const adapter = ADAPTER_REGISTRY.find((a) => a.claim_id === id);

  if (!adapter) {
    return null;
  }

  if (productionOnly && adapter.status !== "live") {
    return null;
  }

  return adapter;
}

/**
 * Get all adapters (optionally filtered by status).
 */
export function getAllAdapters(status?: "draft" | "qa" | "live"): Adapter[] {
  if (!status) {
    return [...ADAPTER_REGISTRY];
  }
  return ADAPTER_REGISTRY.filter((a) => a.status === status);
}

/**
 * Check if an adapter exists for a claim_id.
 */
export function hasAdapter(claimId: string): boolean {
  const id = resolveCanonicalClaimId(claimId);
  return ADAPTER_REGISTRY.some((a) => a.claim_id === id);
}

/**
 * Get adapter count.
 */
export function getAdapterCount(): number {
  return ADAPTER_REGISTRY.length;
}
