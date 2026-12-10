import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "../../../lib/supabase/create-server-supabase-client";
import { toSafeRedirectPath } from "../../../lib/to-safe-redirect-path";

const EMAIL_LINK_TYPES: EmailOtpType[] = ["signup", "email", "recovery", "invite", "email_change"];

function isEmailLinkType(value: string | null): value is EmailOtpType {
  return EMAIL_LINK_TYPES.includes(value as EmailOtpType);
}

/**
 * Landing point for links in confirmation and password-reset emails. Supports both the
 * token-hash link format and the PKCE code format, then signs the user in via cookies.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const linkType = searchParams.get("type");
  const tokenHash = searchParams.get("token_hash");
  const code = searchParams.get("code");
  const defaultDestination = linkType === "recovery" ? "/reset-password" : "/chat";
  const destination = toSafeRedirectPath(searchParams.get("next"), defaultDestination);

  const supabase = await createServerSupabaseClient();
  let isVerified = false;
  if (code) {
    isVerified = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && isEmailLinkType(linkType)) {
    isVerified = !(await supabase.auth.verifyOtp({ type: linkType, token_hash: tokenHash })).error;
  }

  const redirectPath = isVerified ? destination : "/login?error=link_invalid";
  return NextResponse.redirect(new URL(redirectPath, request.url));
}
