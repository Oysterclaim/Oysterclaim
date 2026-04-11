export type SecretType = "claim_id" | "pin" | "account_number" | "ssn_last4" | "vin" | "vin_last7" | "other";

export type DocType = "repair_order" | "receipt" | "id_document" | "proof_of_purchase" | "invoice" | "other";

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
    vin_lookup_url?: string;
    docs_url?: string;
    faq_url?: string;
  };
  allowlist: {
    allowed_hosts: string[];
    allowed_url_prefixes?: string[];
  };
  requirements: {
    required_secrets: SecretType[];
    recommended_docs: DocType[];
  };
  field_inventory?: {
    updated_at?: string;
    fields: FieldInventoryEntry[];
  };
  steps: Step[];
  completion: {
    type: "user_confirmed_submit";
  };
};

export type FieldInventoryEntry = {
  key: string;
  source: "profile" | "secret" | "constant";
  required?: boolean;
  targets?: PrefillTarget[];
  notes?: string;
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

export type PrefillTarget = {
  byName?: string;
  byId?: string;
  bySelector?: string;
};

export type PrefillAction = {
  /** Single target (legacy). Use targets for multiple fallbacks. */
  target?: PrefillTarget;
  /** Multiple targets tried in order; first match wins. Use for cross-site field names. */
  targets?: PrefillTarget[];
  value: {
    source: "profile" | "secret" | "constant";
    key?: string; // for profile: "identity.first_name", for secret: "claim_id"
    type?: string; // legacy: for secret type (use key instead)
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
