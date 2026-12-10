"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { getBrowserSupabaseClient } from "../../lib/supabase/get-browser-supabase-client";
import { buildEmailLinkUrl } from "./build-email-link-url";
import { HumanCheckField } from "./HumanCheckField";
import { useAuthSubmission } from "./use-auth-submission";
import { useHumanCheck } from "./use-human-check";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [isLinkSent, setIsLinkSent] = useState(false);
  const humanCheck = useHumanCheck();
  const { isSubmitting, errorMessage, submit } = useAuthSubmission();

  async function sendResetLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const isSent = await submit(() =>
      getBrowserSupabaseClient().auth.resetPasswordForEmail(email, {
        redirectTo: buildEmailLinkUrl("/reset-password"),
        captchaToken: humanCheck.captchaToken ?? undefined,
      }),
    );
    if (isSent) setIsLinkSent(true);
    else humanCheck.requestNewChallenge();
  }

  if (isLinkSent) {
    return (
      <Alert tone="success">
        If an account exists for <strong>{email}</strong>, a reset link is on its way. It expires
        in one hour.
      </Alert>
    );
  }

  return (
    <form onSubmit={sendResetLink} className="flex flex-col gap-4" noValidate>
      {errorMessage && <Alert tone="error">{errorMessage}</Alert>}
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <HumanCheckField humanCheck={humanCheck} />
      <Button type="submit" isLoading={isSubmitting} disabled={!email || !humanCheck.isSatisfied}>
        Send reset link
      </Button>
    </form>
  );
}
