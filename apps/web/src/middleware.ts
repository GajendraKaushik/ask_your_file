import type { NextRequest } from "next/server";
import { redirectKeepingSessionCookies, refreshSession } from "./lib/supabase/refresh-session";

const SIGNED_OUT_ONLY_PATHS = ["/login", "/signup", "/forgot-password"];
const PUBLIC_PATH_PREFIXES = [...SIGNED_OUT_ONLY_PATHS, "/auth/"];
const HOME_PATH = "/chat";

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}

export async function middleware(request: NextRequest) {
  const { response, isSignedIn } = await refreshSession(request);
  const { pathname, search } = request.nextUrl;

  if (!isSignedIn && !isPublicPath(pathname)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return redirectKeepingSessionCookies(loginUrl, response);
  }

  if (isSignedIn && SIGNED_OUT_ONLY_PATHS.includes(pathname)) {
    return redirectKeepingSessionCookies(new URL(HOME_PATH, request.url), response);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
