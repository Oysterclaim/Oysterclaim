let localOAuthFlowCount = 0;

/**
 * Marks an in-app OAuth flow started via openAuthSessionAsync.
 * While active, AuthContext should avoid exchanging the same code again.
 */
export function beginLocalOAuthFlow(): void {
  localOAuthFlowCount += 1;
}

export function endLocalOAuthFlow(): void {
  localOAuthFlowCount = Math.max(0, localOAuthFlowCount - 1);
}

export function isLocalOAuthFlowActive(): boolean {
  return localOAuthFlowCount > 0;
}

