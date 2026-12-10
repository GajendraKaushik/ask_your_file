const PLACEHOLDER_ORIGIN = "http://same-site.invalid";
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F]/;

/**
 * Accepts only same-site paths such as "/chat". The candidate is resolved the way a browser
 * would (which strips tabs and newlines), so tricks like "/\t/evil.com" fall back too.
 */
export function toSafeRedirectPath(candidate: string | null | undefined, fallback: string): string {
  if (!candidate?.startsWith("/") || CONTROL_CHARACTERS.test(candidate)) return fallback;
  const resolved = new URL(candidate, PLACEHOLDER_ORIGIN);
  if (resolved.origin !== PLACEHOLDER_ORIGIN) return fallback;
  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}
