import type { ClaimCard } from "../types";

export type RootStackParamList = {
  Claims: undefined;
  BrowseClaims: undefined;
  DataBreachCheck: undefined;
  WatchedClaims: undefined;
  ClaimDetails: { claim: ClaimCard };
  Queue: undefined;
  MyClaims: undefined;
  ActiveClaims: undefined;
  ActiveClaimDetails: { claimId: string };
  PaidHistory: undefined;
  Updates: undefined;
  Profile: undefined;
  Feedback: undefined;
  WebViewRunner: { claimId: string; claim?: ClaimCard };
  ClaimPdfViewer: {
    url: string;
    title?: string;
  };
};
