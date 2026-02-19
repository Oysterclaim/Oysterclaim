import type { Adapter } from "./types";
import { validateAdapter, AdapterValidationError } from "./validators";

// Load all adapter JSON files using require (React Native compatible)
const adapter01 = require("../../data/adapters/claim-01-amazon-prime-d31838ae.json");
const adapter02 = require("../../data/adapters/claim-02-google-play-store-antitrust-0303b989.json");
const adapter03 = require("../../data/adapters/claim-03-toyota-camry-hvac-california-e32435ae.json");
const adapter04 = require("../../data/adapters/claim-04-toyota-of-north-miami-unwanted-texts-996804c4.json");
const adapter05 = require("../../data/adapters/claim-05-branford-manor-2318a026.json");
const adapter06 = require("../../data/adapters/claim-06-ford-powershift-transmissions-e5c5052b.json");
const adapter07 = require("../../data/adapters/claim-07-toyota-airbag-control-units-1f372897.json");
const adapter08 = require("../../data/adapters/claim-08-wells-fargo-free-trial-billing-fc314139.json");
const adapter09 = require("../../data/adapters/claim-09-wells-fargo-cares-act-forbearance-california-9d86eb69.json");
const adapter10 = require("../../data/adapters/claim-10-robinhood-order-flow-8bb59ae1.json");
const adapter11 = require("../../data/adapters/claim-11-kaiser-permanente-out-of-network-claims-cdfa1229.json");
const adapter12 = require("../../data/adapters/claim-12-kaiser-data-privacy-727ecb28.json");
const adapter13 = require("../../data/adapters/claim-13-new-york-times-subscriptions-e3eb8652.json");
const adapter14 = require("../../data/adapters/claim-14-capital-one-credit-reports-06b2bf95.json");
const adapter15 = require("../../data/adapters/claim-15-simpson-strong-tie-data-breach-9e2b99c6.json");
const adapter16 = require("../../data/adapters/claim-16-the-lampo-group-unwanted-texts-81affb2f.json");
const adapter17 = require("../../data/adapters/claim-17-first-commonwealth-federal-credit-union-data-breach-c76c3afd.json");
const adapter18 = require("../../data/adapters/claim-18-word-and-brown-insurance-administrators-data-breach-2b1778ec.json");
const adapter19 = require("../../data/adapters/claim-19-university-of-southern-california-covid-tuition-ef9b1c49.json");
const adapter20 = require("../../data/adapters/claim-20-zoa-energy-preservatives-8960d047.json");

// Registry of all adapters
const ADAPTER_REGISTRY: Adapter[] = [];

// Validate and register adapters
function registerAdapter(data: unknown, name: string): void {
  try {
    validateAdapter(data);
    ADAPTER_REGISTRY.push(data as Adapter);
  } catch (err) {
    if (err instanceof AdapterValidationError) {
      console.error(`Failed to load adapter ${name}:`, err.message);
    } else {
      console.error(`Unexpected error loading adapter ${name}:`, err);
    }
  }
}

// Register all adapters
registerAdapter(adapter01, "claim-01-amazon-prime");
registerAdapter(adapter02, "claim-02-google-play");
registerAdapter(adapter03, "claim-03-toyota-hvac");
registerAdapter(adapter04, "claim-04-toyota-north-miami");
registerAdapter(adapter05, "claim-05-branford-manor");
registerAdapter(adapter06, "claim-06-ford-powershift");
registerAdapter(adapter07, "claim-07-toyota-airbag");
registerAdapter(adapter08, "claim-08-wells-fargo-free-trial");
registerAdapter(adapter09, "claim-09-wells-fargo-cares");
registerAdapter(adapter10, "claim-10-robinhood");
registerAdapter(adapter11, "claim-11-kaiser-out-of-network");
registerAdapter(adapter12, "claim-12-kaiser-privacy");
registerAdapter(adapter13, "claim-13-ny-times");
registerAdapter(adapter14, "claim-14-capital-one");
registerAdapter(adapter15, "claim-15-simpson-strong-tie");
registerAdapter(adapter16, "claim-16-lampo-group");
registerAdapter(adapter17, "claim-17-first-commonwealth");
registerAdapter(adapter18, "claim-18-word-brown");
registerAdapter(adapter19, "claim-19-usc");
registerAdapter(adapter20, "claim-20-zoa-energy");

/**
 * Get an adapter by claim_id.
 * Returns null if not found or if adapter status is not "live" (in production).
 */
export function getAdapter(claimId: string, productionOnly: boolean = false): Adapter | null {
  const adapter = ADAPTER_REGISTRY.find((a) => a.claim_id === claimId);
  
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
  return ADAPTER_REGISTRY.some((a) => a.claim_id === claimId);
}

/**
 * Get adapter count.
 */
export function getAdapterCount(): number {
  return ADAPTER_REGISTRY.length;
}

// Log registration status on module load
console.log(`[Adapters] Loaded ${ADAPTER_REGISTRY.length} adapters`);
