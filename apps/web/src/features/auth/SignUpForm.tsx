"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { getBrowserSupabaseClient } from "../../lib/supabase/get-browser-supabase-client";
import { buildEmailLinkUrl } from "./build-email-link-url";
import { EmailField } from "./EmailField";
import { HumanCheckField } from "./HumanCheckField";
import { findNewPasswordProblem, MIN_PASSWORD_LENGTH } from "./password-policy";
import { ResendConfirmationButton } from "./ResendConfirmationButton";
import { useAuthSubmission } from "./use-auth-submission";
import { useHumanCheck } from "./use-human-check";
import { useSignUpsPaused } from "./use-signups-paused";

export function SignUpForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [hasTriedSubmitting, setHasTriedSubmitting] = useState(false);
  const [isAwaitingConfirmation, setIsAwaitingConfirmation] = useState(false);
  const humanCheck = useHumanCheck();
  const { isSubmitting, errorMessage, submit } = useAuthSubmission();
  const passwordProblem = findNewPasswordProblem(password);
  const signUpsPaused = useSignUpsPaused();

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHasTriedSubmitting(true);
    if (passwordProblem || signUpsPaused) return;
    let hasSession = false;
    const isCreated = await submit(async () => {
      const result = await getBrowserSupabaseClient().auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: buildEmailLinkUrl("/chat"),
          captchaToken: humanCheck.captchaToken ?? undefined,
        },
      });
      hasSession = result.data.session !== null;
      return result;
    });
    humanCheck.requestNewChallenge();
    if (!isCreated) return;
    if (hasSession) router.replace("/chat");
    else setIsAwaitingConfirmation(true);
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
      {signUpsPaused && (
        <Alert tone="error">
          New sign-ups are paused while the free service is busy. Please try again tomorrow.
        </Alert>
      )}
      {errorMessage && <Alert tone="error">{errorMessage}</Alert>}
      <EmailField value={email} onChange={setEmail} />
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
        disabled={!email || !password || !humanCheck.isSatisfied || signUpsPaused === true}
      >
        Create account
      </Button>
    </form>
  );
}
