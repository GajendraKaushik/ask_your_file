/**
 * Accepts only same-site paths such as "/chat". Absolute URLs and protocol-relative "//host"
 * are replaced by the fallback so a crafted link can't send users to another site.
 */
export function toSafeRedirectPath(candidate: string | null | undefined, fallback: string): string {
  if (!candidate?.startsWith("/")) return fallback;
  if (candidate.startsWith("//") || candidate.startsWith("/\\")) return fallback;
  return candidate;
}
