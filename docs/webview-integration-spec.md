# WebView Integration Spec (React Native MVP)

## Executive Summary

This spec defines the complete WebView Runner integration for Claimly Native MVP. The runner opens official settlement claim forms inside the app, prefills user data, guides users through steps, collects encrypted secrets, and tracks completion—all while maintaining legal-safe boundaries (user always submits on the official site).

## Architecture Decisions

### Adapter Loading
**Decision: Bundle JSON files for MVP**
- Copy `docs/adapters/top20/*.json` → `src/data/adapters/`
- Import adapters as static modules
- Fast, offline-capable, no API dependency
- Future: Add API fetching in v1.1

### Secrets Collection UX
**Decision: Gate before WebView opens**
- Check `adapter.requirements.required_secrets[]` on launch
- If missing → show native modal to collect secrets
- Save to Vault → then open WebView
- Prevents mid-flow interruption

### Prefill Feedback
**Decision: Silent success, error logging only**
- No "Prefilled!" toast (clean UX)
- Log errors to console for debugging
- Only show user-facing errors if critical fields fail

### Error Recovery
**Decision: Allow retry on WebView crashes**
- Catch errors gracefully
- Show error overlay with "Retry" + "Back to Queue" options
- Don't force user back immediately

### Documents
**Decision: Manual upload guidance for v1**
- Store docs in app (encrypted)
- Show guidance: "Tap upload on the page, then choose this file"
- Future: Auto-attach in v1.1 if platform allows

## File Structure

```
src/
├── screens/
│   └── WebViewRunnerScreen.tsx          # Main WebView screen
├── components/
│   ├── WebViewOverlay.tsx                # Instruction overlay card
│   ├── SecretsGateModal.tsx              # Pre-flight secrets collection
│   └── AllowlistBlockModal.tsx           # Navigation blocked UI
├── lib/
│   ├── adapters/
│   │   ├── index.ts                      # Adapter loader/registry
│   │   ├── types.ts                      # TypeScript types for adapters
│   │   └── validators.ts                 # Adapter validation
│   ├── webview/
│   │   ├── prefill-injector.ts           # JavaScript injection logic
│   │   ├── step-detector.ts              # Step matching logic
│   │   ├── allowlist-enforcer.ts        # Navigation allowlist logic
│   │   └── profile-mapper.ts             # Profile → adapter key mapping
│   └── transforms.ts                     # Value transform functions
└── data/
    └── adapters/
        ├── claim-01-amazon-prime-d31838ae.json
        ├── claim-02-google-play-antitrust-0303b989.json
        └── ... (all 20 adapters)
```

## Component Breakdown

### 1. WebViewRunnerScreen

**Purpose**: Main screen that orchestrates the WebView experience.

**Props**:
```typescript
type WebViewRunnerScreenProps = {
  route: {
    params: {
      claimId: string;
    };
  };
  navigation: NavigationProp<RootStackParamList>;
};
```

**State**:
```typescript
type RunnerState = {
  adapter: Adapter | null;
  loading: boolean;
  error: string | null;
  currentStep: Step | null;
  currentInstructionIndex: number;
  secretsGateOpen: boolean;
  allowlistBlocked: boolean;
  blockedUrl: string | null;
};
```

**Lifecycle**:
1. On mount: Load adapter JSON → validate → check required secrets
2. If secrets missing → show `SecretsGateModal`
3. If secrets OK → open WebView with `start_url`
4. On URL change → detect step → update overlay
5. On user tap "I submitted" → update queue → navigate back

**Key Methods**:
- `loadAdapter(claimId: string): Promise<Adapter>`
- `checkRequiredSecrets(adapter: Adapter): Promise<boolean>`
- `handleNavigationRequest(url: string): boolean`
- `detectStep(url: string, html?: string): Step | null`
- `injectPrefill(step: Step): Promise<void>`
- `handleSubmit(): Promise<void>`

### 2. WebViewOverlay

**Purpose**: Minimal instruction card that floats above WebView.

**Props**:
```typescript
type WebViewOverlayProps = {
  step: Step | null;
  instructionIndex: number;
  onNextInstruction: () => void;
  onSubmit: () => void;
  onExit: () => void;
};
```

**UI**:
- Small card at bottom (doesn't block WebView)
- Step label (e.g., "Login (Claim ID + PIN)")
- One instruction at a time
- "Next tip" button (if multiple instructions)
- "I submitted" button (primary CTA)
- "Not now" button (exit without marking)

**Behavior**:
- Auto-advance instruction after 5 seconds (optional)
- Tap "Next tip" to cycle through `instructions[]`
- Tap "I submitted" → calls parent's `handleSubmit()`

### 3. SecretsGateModal

**Purpose**: Collect required secrets before opening WebView.

**Props**:
```typescript
type SecretsGateModalProps = {
  visible: boolean;
  requiredSecrets: SecretType[];
  onComplete: (secrets: Record<SecretType, string>) => void;
  onCancel: () => void;
};
```

**UI**:
- Native modal (not WebView)
- One input per required secret
- Labels: "Enter your Claim ID", "Enter your PIN", etc.
- Input masking for sensitive secrets (PIN, SSN)
- "Save & Continue" button
- "Cancel" button (goes back to Queue)

**Behavior**:
- Validate inputs (non-empty)
- Save to Vault via `storeSecret()`
- Show hint after save: "Saved as •••• 4821"
- Call `onComplete()` → parent opens WebView

### 4. AllowlistBlockModal

**Purpose**: Handle blocked navigation attempts.

**Props**:
```typescript
type AllowlistBlockModalProps = {
  visible: boolean;
  blockedUrl: string;
  onOpenBrowser: () => void;
  onBackToQueue: () => void;
};
```

**UI**:
- Modal overlay
- Message: "This page isn't supported in Claimly yet."
- "Open in browser" button
- "Back to queue" button

**Behavior**:
- Show when navigation blocked by allowlist
- "Open in browser" → `Linking.openURL(blockedUrl)`
- "Back to queue" → navigate back

## Data Flow

### Adapter Loading Flow

```
RunScreen (user taps "Open form")
  ↓
WebViewRunnerScreen mounts
  ↓
loadAdapter(claimId)
  ↓
Read JSON from src/data/adapters/claim-XX-*.json
  ↓
Validate adapter (check required fields)
  ↓
Store adapter in state
  ↓
checkRequiredSecrets(adapter)
  ↓
If missing → show SecretsGateModal
If OK → open WebView
```

### Prefill Injection Flow

```
WebView onLoadEnd fires
  ↓
detectStep(currentUrl)
  ↓
Find matching step from adapter.steps[]
  ↓
If step found:
  ↓
  For each prefill_actions[]:
    ↓
    Resolve value:
      - profile → profile-mapper.ts
      - secret → getSecret() from Vault
      - constant → literal string
    ↓
    Apply transforms (if any)
    ↓
    Find DOM element (byName/byId/bySelector)
    ↓
    Set element.value
    ↓
    Dispatch input + change events
  ↓
Update overlay with step instructions
```

### Step Detection Flow

```
WebView onNavigationStateChange fires
  ↓
Extract current URL
  ↓
For each step in adapter.steps[]:
  ↓
  Check match.url_contains (any match?)
  ↓
  OR check match.url_regex (if defined)
  ↓
  OR check match.selector_exists (if defined, requires DOM query)
  ↓
First match wins → set as currentStep
  ↓
If no match → show generic instruction
```

### Secrets Collection Flow

```
checkRequiredSecrets(adapter)
  ↓
For each adapter.requirements.required_secrets[]:
  ↓
  Check if secret exists in Vault (listVaultItems())
  ↓
  If missing → add to missingSecrets array
  ↓
If missingSecrets.length > 0:
  ↓
  Show SecretsGateModal
  ↓
  User enters secrets
  ↓
  For each secret:
    ↓
    storeSecret(secretType, plaintext, displayHint)
    ↓
    Encrypt → SecureStore
    ↓
    Update Vault index
  ↓
  Modal closes → open WebView
```

## Implementation Details

### 1. Adapter Types

```typescript
// src/lib/adapters/types.ts

export type SecretType = "claim_id" | "pin" | "account_number" | "ssn_last4" | "vin" | "other";

export type DocType = "repair_order" | "receipt" | "id_document" | "proof_of_purchase" | "other";

export type Adapter = {
  claim_id: string;
  mode: "guided_webview" | "track_only";
  version: string;
  status: "draft" | "qa" | "live";
  urls: {
    landing_url: string;
    start_url: string;
    portal_url?: string;
    claim_form_url?: string;
  };
  allowlist: {
    allowed_hosts: string[];
    allowed_url_prefixes?: string[];
  };
  requirements: {
    required_secrets: SecretType[];
    recommended_docs: DocType[];
  };
  steps: Step[];
  completion: {
    type: "user_confirmed_submit";
  };
};

export type Step = {
  id: string;
  label: string;
  match: {
    url_contains?: string[];
    url_regex?: string;
    selector_exists?: string[];
  };
  instructions: string[];
  prefill_actions?: PrefillAction[];
  doc_prompts?: DocPrompt[];
};

export type PrefillAction = {
  target: {
    byName?: string;
    byId?: string;
    bySelector?: string;
  };
  value: {
    source: "profile" | "secret" | "constant";
    key?: string; // for profile/secret
    value?: string; // for constant
    transform?: Transform[];
  };
  when?: {
    url_contains?: string[];
  };
};

export type Transform = 
  | "trim"
  | "upper"
  | "lower"
  | { type: "phone_national"; country: string }
  | { type: "postal_normalize"; country: string }
  | { type: "date_format"; pattern: string };

export type DocPrompt = {
  doc_type: DocType;
  label: string;
  why: string;
  site_file_selector?: string;
};
```

### 2. Profile Mapper

```typescript
// src/lib/webview/profile-mapper.ts

import type { ProfileData } from "../../storage/profile";

export function resolveProfileValue(key: string, profile: ProfileData): string {
  const normalized = key.toLowerCase().trim();
  
  // Identity
  if (normalized === "identity.first_name" || normalized === "identity.firstname") {
    return profile.firstName;
  }
  if (normalized === "identity.last_name" || normalized === "identity.lastname") {
    return profile.lastName;
  }
  if (normalized === "identity.full_name" || normalized === "identity.name") {
    return `${profile.firstName} ${profile.lastName}`.trim();
  }
  
  // Address
  if (normalized === "address.street1" || normalized === "address.street") {
    return profile.street;
  }
  if (normalized === "address.city") {
    return profile.city;
  }
  if (normalized === "address.region" || normalized === "address.state") {
    return profile.region;
  }
  if (normalized === "address.postal_code" || normalized === "address.postalcode" || normalized === "address.zip") {
    return profile.postalCode;
  }
  if (normalized === "address.country") {
    return profile.country;
  }
  
  // Contact
  if (normalized === "contact.email") {
    return profile.email;
  }
  if (normalized === "contact.phone" || normalized === "contact.phone_number") {
    return profile.phone;
  }
  
  return "";
}
```

### 3. Prefill Injector

```typescript
// src/lib/webview/prefill-injector.ts

import type { PrefillAction, Step } from "../adapters/types";
import type { ProfileData } from "../../storage/profile";
import { resolveProfileValue } from "./profile-mapper";
import { getSecret } from "../../storage/vault";
import { applyTransforms } from "../transforms";

export function generatePrefillScript(
  step: Step,
  profile: ProfileData,
  secrets: Record<string, string>
): string {
  if (!step.prefill_actions || step.prefill_actions.length === 0) {
    return "";
  }

  const actions: string[] = [];

  for (const action of step.prefill_actions) {
    // Resolve value
    let value: string = "";
    
    if (action.value.source === "profile") {
      value = resolveProfileValue(action.value.key || "", profile);
    } else if (action.value.source === "secret") {
      value = secrets[action.value.key || ""] || "";
    } else if (action.value.source === "constant") {
      value = action.value.value || "";
    }

    // Apply transforms
    if (action.value.transform) {
      value = applyTransforms(value, action.value.transform);
    }

    if (!value) continue; // Skip empty values

    // Find target element
    let selector = "";
    if (action.target.byName) {
      selector = `input[name="${action.target.byName}"], select[name="${action.target.byName}"]`;
    } else if (action.target.byId) {
      selector = `#${action.target.byId}`;
    } else if (action.target.bySelector) {
      selector = action.target.bySelector;
    }

    if (!selector) continue;

    // Generate injection code
    actions.push(`
      (function() {
        const el = document.querySelector('${selector}');
        if (!el) return;
        el.value = ${JSON.stringify(value)};
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      })();
    `);
  }

  return actions.join("\n");
}
```

### 4. Step Detector

```typescript
// src/lib/webview/step-detector.ts

import type { Adapter, Step } from "../adapters/types";

export function detectStep(url: string, adapter: Adapter): Step | null {
  for (const step of adapter.steps) {
    // Check url_contains
    if (step.match.url_contains) {
      const matches = step.match.url_contains.some((pattern) => url.includes(pattern));
      if (matches) return step;
    }

    // Check url_regex
    if (step.match.url_regex) {
      try {
        const regex = new RegExp(step.match.url_regex);
        if (regex.test(url)) return step;
      } catch (e) {
        console.warn("Invalid regex in step", step.id, e);
      }
    }

    // selector_exists requires DOM query (handled separately in WebView)
  }

  return null;
}
```

### 5. Allowlist Enforcer

```typescript
// src/lib/webview/allowlist-enforcer.ts

import type { Adapter } from "../adapters/types";

const COMMON_CAPTCHA_HOSTS = [
  "challenges.cloudflare.com",
  "www.google.com",
  "www.gstatic.com",
  "www.recaptcha.net",
];

export function isUrlAllowed(url: string, adapter: Adapter): boolean {
  try {
    const urlObj = new URL(url);
    const host = urlObj.hostname;

    // Auto-allow common CAPTCHA hosts
    if (COMMON_CAPTCHA_HOSTS.includes(host)) {
      return true;
    }

    // Check allowed_url_prefixes (strongest)
    if (adapter.allowlist.allowed_url_prefixes) {
      return adapter.allowlist.allowed_url_prefixes.some((prefix) => url.startsWith(prefix));
    }

    // Check allowed_hosts
    return adapter.allowlist.allowed_hosts.includes(host);
  } catch (e) {
    return false; // Invalid URL
  }
}
```

### 6. Transforms

```typescript
// src/lib/transforms.ts

import type { Transform } from "./adapters/types";

export function applyTransforms(value: string, transforms: Transform[]): string {
  let result = value;

  for (const transform of transforms) {
    if (transform === "trim") {
      result = result.trim();
    } else if (transform === "upper") {
      result = result.toUpperCase();
    } else if (transform === "lower") {
      result = result.toLowerCase();
    } else if (typeof transform === "object") {
      if (transform.type === "phone_national") {
        result = formatPhoneNational(result, transform.country);
      } else if (transform.type === "postal_normalize") {
        result = normalizePostal(result, transform.country);
      } else if (transform.type === "date_format") {
        result = formatDate(result, transform.pattern);
      }
    }
  }

  return result;
}

function formatPhoneNational(phone: string, country: string): string {
  // Remove all non-digits
  const digits = phone.replace(/\D/g, "");
  
  if (country === "US" && digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  
  return phone; // Fallback to original
}

function normalizePostal(postal: string, country: string): string {
  if (country === "US") {
    // US ZIP: 12345 or 12345-6789
    return postal.replace(/\s+/g, "").toUpperCase();
  } else if (country === "CA") {
    // Canadian: A1A 1A1
    return postal.replace(/\s+/g, "").toUpperCase();
  }
  
  return postal.toUpperCase();
}

function formatDate(dateStr: string, pattern: string): string {
  // Simple date formatting (can be enhanced)
  try {
    const date = new Date(dateStr);
    if (pattern === "MM/DD/YYYY") {
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      const year = date.getFullYear();
      return `${month}/${day}/${year}`;
    }
  } catch (e) {
    // Invalid date
  }
  
  return dateStr;
}
```

## Navigation Integration

### Update RunScreen

Replace "Open form" button with navigation to WebViewRunnerScreen:

```typescript
// In RunScreen.tsx

<Pressable
  onPress={() => navigation.navigate("WebViewRunner", { claimId: c.claim_id })}
  style={styles.primaryButton}
>
  <Text style={styles.primaryButtonText}>Open form</Text>
</Pressable>
```

### Update Navigation Types

```typescript
// src/navigation/types.ts

export type RootStackParamList = {
  Claims: undefined;
  ClaimDetails: { claim: ClaimCard };
  Queue: undefined;
  Run: undefined;
  Profile: undefined;
  WebViewRunner: { claimId: string };
};
```

### Update App.tsx

```typescript
import { WebViewRunnerScreen } from "./src/screens/WebViewRunnerScreen";

<Stack.Screen name="WebViewRunner" component={WebViewRunnerScreen} />
```

## Testing Plan

### Unit Tests (Future)

- `profile-mapper.ts`: Test all key mappings
- `transforms.ts`: Test each transform function
- `step-detector.ts`: Test URL matching logic
- `allowlist-enforcer.ts`: Test allowlist rules

### Integration Tests

1. **Claim 1 (Amazon Prime)** - Simple form, no secrets
   - ✅ Adapter loads
   - ✅ WebView opens start_url
   - ✅ Prefill works (name, email, address)
   - ✅ "I submitted" updates queue

2. **Claim 6 (Ford PowerShift)** - KCC portal, requires Claim ID + PIN
   - ✅ Secrets gate appears
   - ✅ Secrets save to Vault
   - ✅ Prefill works with secrets
   - ✅ Multi-step navigation works

3. **Claim 7 (Toyota Airbag)** - Kroll DynamicForms
   - ✅ Complex form prefill
   - ✅ Upload guidance shows
   - ✅ CAPTCHA hosts allowed

### Manual QA Checklist

- [ ] Adapter loads for all 20 claims
- [ ] Secrets gate appears when required
- [ ] Secrets save and reuse across claims
- [ ] Prefill works on KCC, Kroll, Verita portals
- [ ] Allowlist blocks unauthorized domains
- [ ] Step detection matches URLs correctly
- [ ] "I submitted" updates queue status
- [ ] Navigation back to Queue works
- [ ] WebView crashes handled gracefully
- [ ] No secrets logged to console

## Implementation Order

1. **Phase 1: Foundation**
   - Install `react-native-webview`
   - Copy adapter JSON files to `src/data/adapters/`
   - Create adapter types and validators
   - Create adapter loader/registry

2. **Phase 2: Core WebView**
   - Create `WebViewRunnerScreen` skeleton
   - Implement adapter loading
   - Implement allowlist enforcement
   - Basic WebView rendering

3. **Phase 3: Step Detection**
   - Implement `step-detector.ts`
   - Create `WebViewOverlay` component
   - Wire up step detection → overlay updates

4. **Phase 4: Prefill**
   - Implement `profile-mapper.ts`
   - Implement `prefill-injector.ts`
   - Implement `transforms.ts`
   - Wire up injection on page load

5. **Phase 5: Secrets**
   - Create `SecretsGateModal`
   - Implement secrets check on launch
   - Wire up secrets → prefill injection

6. **Phase 6: Completion**
   - Wire up "I submitted" button
   - Update queue status
   - Navigate back to Queue

7. **Phase 7: Error Handling**
   - Create `AllowlistBlockModal`
   - Handle WebView crashes
   - Add retry logic

8. **Phase 8: Polish**
   - Test all 20 claims
   - Fix edge cases
   - Add loading states
   - Add error messages

## Success Criteria

✅ User can open any guided claim from Run screen  
✅ Required secrets collected before WebView opens  
✅ Profile data prefills automatically  
✅ Secrets prefills automatically (if stored)  
✅ Step instructions show in overlay  
✅ User submits on official site  
✅ "I submitted" updates queue status  
✅ No crashes on KCC/Kroll/Verita portals  
✅ Allowlist blocks unauthorized domains  
✅ Secrets never logged or exposed  

---

**Ready to build?** This spec provides the complete blueprint. Start with Phase 1 and work through sequentially.
