const USAGE_CHANGED_EVENT = "cwyd:usage-changed";

/** Tells the header to reload today's counts after a question or an upload. */
export function announceUsageChanged(): void {
  window.dispatchEvent(new Event(USAGE_CHANGED_EVENT));
}

/** Runs the listener on every announcement. Returns a function that stops listening. */
export function listenForUsageChanges(listener: () => void): () => void {
  window.addEventListener(USAGE_CHANGED_EVENT, listener);
  return () => window.removeEventListener(USAGE_CHANGED_EVENT, listener);
}
