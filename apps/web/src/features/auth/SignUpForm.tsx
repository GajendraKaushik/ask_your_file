"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { getBrowserSupabaseClient } from "../../lib/supabase/get-browser-supabase-client";
import { buildEmailLinkUrl } from "./build-email-link-url";
import { HumanCheckField } from "./HumanCheckField";
import { findNewPasswordProblem, MIN_PASSWORD_LENGTH } from "./password-policy";
import { ResendConfirmationButton } from "./ResendConfirmationButton";
import { useAuthSubmission } from "./use-auth-submission";
import { useHumanCheck } from "./use-human-check";

export function SignUpForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [hasTriedSubmitting, setHasTriedSubmitting] = useState(false);
  const [isAwaitingConfirmation, setIsAwaitingConfirmation] = useState(false);
  const humanCheck = useHumanCheck();
  const { isSubmitting, errorMessage, submit } = useAuthSubmission();
  const passwordProblem = findNewPasswordProblem(password);

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHasTriedSubmitting(true);
    if (passwordProblem) return;
    const isCreated = await submit(() =>
      getBrowserSupabaseClient().auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: buildEmailLinkUrl("/chat"),
          captchaToken: humanCheck.captchaToken ?? undefined,
        },
      }),
    );
    humanCheck.requestNewChallenge();
    if (isCreated) setIsAwaitingConfirmation(true);
  }

  if (isAwaitingConfirmation) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success">
          Check your inbox. If <strong>{email}</strong> is new to us, we&apos;ve sent a link to
          confirm it. The link signs you in.
        </Alert>
        <HumanCheckField humanCheck={humanCheck} />
        <ResendConfirmationButton email={email} humanCheck={humanCheck} />
      </div>
    );
  }

  return (
    <form onSubmit={createAccount} className="flex flex-col gap-4" noValidate>
      {errorMessage && <Alert tone="error">{errorMessage}</Alert>}
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD_LENGTH}
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        errorMessage={hasTriedSubmitting ? passwordProblem : null}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <HumanCheckField humanCheck={humanCheck} />
      <Button
        type="submit"
        isLoading={isSubmitting}
        disabled={!email || !password || !humanCheck.isSatisfied}
      >
        Create account
      </Button>
    </form>
  );
}
