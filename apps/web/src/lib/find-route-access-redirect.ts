const SIGNED_OUT_ONLY_PATHS = ["/login", "/signup", "/forgot-password"];
const PUBLIC_PATH_PREFIX = "/auth/";
const HOME_PATH = "/chat";

function isPublicPath(pathname: string): boolean {
  return SIGNED_OUT_ONLY_PATHS.includes(pathname) || pathname.startsWith(PUBLIC_PATH_PREFIX);
}

/**
 * Where a request must be sent instead, or null when it may proceed. Signed-out visitors go to
 * login (remembering where they were heading); signed-in users skip the sign-in pages.
 */
export function findRouteAccessRedirect(
  pathname: string,
  search: string,
  isSignedIn: boolean,
): string | null {
  if (!isSignedIn && !isPublicPath(pathname)) {
    return `/login?${new URLSearchParams({ next: `${pathname}${search}` }).toString()}`;
  }
  if (isSignedIn && SIGNED_OUT_ONLY_PATHS.includes(pathname)) return HOME_PATH;
  return null;
}
