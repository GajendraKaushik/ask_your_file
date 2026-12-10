import { MIN_PASSWORD_LENGTH } from "./password-policy";

export interface AuthErrorLike {
  code?: string;
  status?: number;
}

const MESSAGE_BY_AUTH_ERROR_CODE: Record<string, string> = {
  invalid_credentials: "Email or password is incorrect.",
  email_not_confirmed: "Confirm your email address first. We can send the link again.",
  weak_password: `Choose a stronger password: at least ${MIN_PASSWORD_LENGTH} characters.`,
  same_password: "Choose a password that is different from your current one.",
  over_email_send_rate_limit: "Too many emails were sent. Wait a minute and try again.",
  over_request_rate_limit: "Too many attempts. Wait a minute and try again.",
  captcha_failed: "Please complete the human check and try again.",
  otp_expired: "That link is invalid or has expired. Sign in, or request a new link.",
  session_expired: "Your session has ended. Please sign in again.",
  signup_disabled: "Sign-ups are paused right now. Please try again later.",
};

const NETWORK_FAILURE_MESSAGE = "Can't reach the server. Check your connection and try again.";
const GENERIC_FAILURE_MESSAGE = "Something went wrong. Please try again.";

/** Turns a Supabase Auth error into a short, actionable sentence; never reveals account existence. */
export function describeAuthError(error: AuthErrorLike): string {
  if (error.code && MESSAGE_BY_AUTH_ERROR_CODE[error.code]) {
    return MESSAGE_BY_AUTH_ERROR_CODE[error.code] ?? GENERIC_FAILURE_MESSAGE;
  }
  if (error.status === 0) return NETWORK_FAILURE_MESSAGE;
  return GENERIC_FAILURE_MESSAGE;
}
