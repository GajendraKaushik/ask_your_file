/**
 * Loads a model on first use and shares the result. A failed load is forgotten, so the next call
 * tries again, and the failure is reported as the caller's own error type.
 */
export function createLazyModel<T>(
  load: () => Promise<T>,
  toFailure: (error: unknown) => Error,
): () => Promise<T> {
  let loaded: Promise<T> | null = null;
  return () => {
    loaded ??= load().catch((error: unknown) => {
      loaded = null;
      throw toFailure(error);
    });
    return loaded;
  };
}
