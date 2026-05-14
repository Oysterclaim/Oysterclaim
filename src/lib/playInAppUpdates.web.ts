/** Play in-app updates are Android-only; web is a no-op. */
export async function maybeStartImmediatePlayUpdate(): Promise<void> {
  await Promise.resolve();
}
