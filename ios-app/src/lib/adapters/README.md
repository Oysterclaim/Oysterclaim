# Adapter System

This module provides the adapter loading and validation system for Claimly WebView Runner.

## Files

- `types.ts` - TypeScript type definitions for adapters, steps, prefill actions, etc.
- `validators.ts` - Runtime validation functions to ensure adapter JSON is valid
- `index.ts` - Adapter registry and loader (loads all 20 bundled adapters)

## Usage

```typescript
import { getAdapter, hasAdapter, getAllAdapters } from "./lib/adapters";

// Get adapter for a specific claim
const adapter = getAdapter("amazon-prime-d31838ae");

// Check if adapter exists
if (hasAdapter("ford-powershift-transmissions-e5c5052b")) {
  // ...
}

// Get all live adapters (production)
const liveAdapters = getAllAdapters("live");
```

## Adapter Structure

Each adapter JSON file defines:
- `claim_id` - Unique identifier
- `mode` - "guided_webview" or "track_only"
- `status` - "draft", "qa", or "live"
- `urls.start_url` - URL to open in WebView
- `allowlist.allowed_hosts` - Security allowlist
- `requirements.required_secrets` - Secrets needed before opening
- `steps[]` - Step definitions with match rules and prefill actions
- `completion` - How to detect completion

## Validation

All adapters are validated on app startup. Invalid adapters are logged but don't crash the app.
