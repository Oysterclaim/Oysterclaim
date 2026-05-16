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
  MyClaims: undefined;
  ActiveClaims: undefined;
  ActiveClaimDetails: { claimId: string };
  PaidHistory: undefined;
  Updates: undefined;
  Profile: undefined;
  Feedback: undefined;
  ClaimPdfViewer: {
    url: string;
    title?: string;
  };
};
