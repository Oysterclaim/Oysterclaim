/**
 * Play in-app updates are currently disabled.
 * Keeping a stable no-op preserves the app startup contract without pulling
 * additional native dependencies into Android builds.
 */
export async function maybeStartImmediatePlayUpdate(): Promise<void> {
  await Promise.resolve();
}
