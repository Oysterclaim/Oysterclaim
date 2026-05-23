import type { NavigationProp } from "@react-navigation/native";
import type { RootStackParamList } from "../navigation/types";
import { hasRunnableClaimForm } from "./claims";
import type { ClaimCard } from "../types";

type FilingNavigation = NavigationProp<RootStackParamList>;

/** Opens the in-app guided WebView runner (not the system browser). */
export function openClaimFiling(
  navigation: FilingNavigation,
  claim: ClaimCard,
  _source?: string,
): void {
  if (claim.mode_default === "track_only" && !hasRunnableClaimForm(claim)) {
    navigation.navigate("ClaimDetails", { claim });
    return;
  }
  navigation.navigate("WebViewRunner", { claimId: claim.claim_id, claim });
}
