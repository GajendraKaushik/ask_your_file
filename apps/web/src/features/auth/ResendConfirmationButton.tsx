"use client";

import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { getBrowserSupabaseClient } from "../../lib/supabase/get-browser-supabase-client";
import { buildEmailLinkUrl } from "./build-email-link-url";
import { describeAuthError } from "./describe-auth-error";
import type { useHumanCheck } from "./use-human-check";

const RESEND_COOLDOWN_SECONDS = 60;
const RATE_LIMITED_CODE = "over_email_send_rate_limit";

interface ResendConfirmationButtonProps {
  email: string;
  /** The parent renders the challenge; resending is captcha-protected like sign-up. */
  humanCheck: ReturnType<typeof useHumanCheck>;
}

export function ResendConfirmationButton({ email, humanCheck }: ResendConfirmationButtonProps) {
  const [secondsUntilResend, setSecondsUntilResend] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (secondsUntilResend === 0) return;
    const timer = setTimeout(() => setSecondsUntilResend((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsUntilResend]);

  async function resendConfirmationEmail() {
    setIsSending(true);
    const { error } = await getBrowserSupabaseClient().auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: buildEmailLinkUrl("/chat"),
        captchaToken: humanCheck.captchaToken ?? undefined,
      },
    });
    setIsSending(false);
    humanCheck.requestNewChallenge();
    setStatusMessage(error ? describeAuthError(error) : "Email sent. Check your inbox.");
    if (!error || error.code === RATE_LIMITED_CODE) setSecondsUntilResend(RESEND_COOLDOWN_SECONDS);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="secondary"
        isLoading={isSending}
        disabled={secondsUntilResend > 0 || !humanCheck.isSatisfied}
        onClick={resendConfirmationEmail}
      >
        {secondsUntilResend > 0 ? `Resend in ${secondsUntilResend}s` : "Resend confirmation email"}
      </Button>
      {statusMessage && (
        <span role="status" className="text-sm text-slate-600">
          {statusMessage}
        </span>
      )}
    </div>
  );
}
