/**
 * OysterClaim — navigation types.
 * SPDX-License-Identifier: GPL-3.0-only
 */
import type { ClaimCard } from "../types";

export type RootStackParamList = {
  Claims: undefined;
  BrowseClaims: undefined;
  DataBreachCheck: undefined;
  WatchedClaims: undefined;
  ClaimDetails: { claim: ClaimCard };
  Queue: undefined;
  MyClaims:
    | {
        requestPlayStoreReview?: boolean;
        requestPostSubmitDonation?: boolean;
      }
    | undefined;
  ActiveClaims: undefined;
  ActiveClaimDetails: { claimId: string };
  PaidHistory: undefined;
  Updates: undefined;
  Profile: undefined;
  Feedback: undefined;
  WebViewRunner: { claimId: string; claim?: ClaimCard };
  ClaimSubmitted: {
    claimId: string;
    brand?: string;
    title?: string;
  };
  ClaimPdfViewer: {
    url: string;
    title?: string;
  };
  Support: {
    url?: string;
    title?: string;
  };
};
