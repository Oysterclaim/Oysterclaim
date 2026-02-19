import type { ClaimCard } from "../types";

export type RootStackParamList = {
  Claims: undefined;
  ClaimDetails: { claim: ClaimCard };
  Queue: undefined;
  Run: undefined;
  Profile: undefined;
  WebViewRunner: { claimId: string };
};

