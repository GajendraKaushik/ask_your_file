import type { NextRequest } from "next/server";
import { findRouteAccessRedirect } from "./lib/find-route-access-redirect";
import { redirectKeepingSessionCookies, refreshSession } from "./lib/supabase/refresh-session";

export async function middleware(request: NextRequest) {
  const { response, isSignedIn } = await refreshSession(request);
  const { pathname, search } = request.nextUrl;
  const redirectPath = findRouteAccessRedirect(pathname, search, isSignedIn);
  if (!redirectPath) return response;
  return redirectKeepingSessionCookies(new URL(redirectPath, request.url), response);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
