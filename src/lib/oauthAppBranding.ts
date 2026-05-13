import { isFdroidBuild } from "./buildChannel";

/** Query param names on OAuth redirect URLs (visible in browser). F-Droid: avoid "claimly" in the bar. */
export const OAUTH_FLOW_PARAM = isFdroidBuild ? "oyster_flow" : "claimly_flow";
export const OAUTH_STATE_PARAM = isFdroidBuild ? "oyster_state" : "claimly_state";
export const OAUTH_NONCE_PARAM = isFdroidBuild ? "oyster_nonce" : "claimly_nonce";

/** Deep link returned to the app after OAuth (second arg to openAuthSessionAsync). */
export function getOAuthAppCallbackUrl(): string {
  return isFdroidBuild ? "oysterclaim://auth/callback" : "claimly://auth/callback";
}
