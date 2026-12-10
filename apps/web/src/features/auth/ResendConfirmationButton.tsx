"use client";

import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { getBrowserSupabaseClient } from "../../lib/supabase/get-browser-supabase-client";
import { buildEmailLinkUrl } from "./build-email-link-url";

const RESEND_COOLDOWN_SECONDS = 60;

export function ResendConfirmationButton({ email }: { email: string }) {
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
      options: { emailRedirectTo: buildEmailLinkUrl("/chat") },
    });
    setIsSending(false);
    setStatusMessage(error ? "We couldn't send the email. Try again shortly." : "Email sent.");
    setSecondsUntilResend(RESEND_COOLDOWN_SECONDS);
  }

  return (
    <div className="flex items-center gap-3">
      <Button
        variant="secondary"
        isLoading={isSending}
        disabled={secondsUntilResend > 0}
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
