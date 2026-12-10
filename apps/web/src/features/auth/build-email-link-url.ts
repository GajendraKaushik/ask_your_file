/** The address an email link returns to; /auth/confirm signs the user in, then continues. */
export function buildEmailLinkUrl(nextPath: string): string {
  const url = new URL("/auth/confirm", window.location.origin);
  url.searchParams.set("next", nextPath);
  return url.toString();
}
