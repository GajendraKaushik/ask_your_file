const PLACEHOLDER_ORIGIN = "http://same-site.invalid";
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F]/;

/**
 * Accepts only same-site paths such as "/chat". The candidate is resolved the way a browser
 * would (stripping tabs and newlines, collapsing "." and ".." segments), and the *result* is
 * checked too, so tricks like "/\t/evil.com" or "/a/..//evil.com" fall back.
 */
export function toSafeRedirectPath(candidate: string | null | undefined, fallback: string): string {
  if (!candidate?.startsWith("/") || CONTROL_CHARACTERS.test(candidate)) return fallback;
  const resolved = new URL(candidate, PLACEHOLDER_ORIGIN);
  if (resolved.origin !== PLACEHOLDER_ORIGIN) return fallback;
  const normalisedPath = `${resolved.pathname}${resolved.search}${resolved.hash}`;
  const isStillSameSite =
    !normalisedPath.startsWith("//") &&
    new URL(normalisedPath, PLACEHOLDER_ORIGIN).origin === PLACEHOLDER_ORIGIN;
  return isStillSameSite ? normalisedPath : fallback;
}
