"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { getBrowserSupabaseClient } from "../../lib/supabase/get-browser-supabase-client";
import { toSafeRedirectPath } from "../../lib/to-safe-redirect-path";
import { HumanCheckField } from "./HumanCheckField";
import { ResendConfirmationButton } from "./ResendConfirmationButton";
import { useAuthSubmission } from "./use-auth-submission";
import { useHumanCheck } from "./use-human-check";

const LINK_ERROR_MESSAGE = "That link is invalid or has expired. Sign in, or request a new link.";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const humanCheck = useHumanCheck();
  const { isSubmitting, errorMessage, errorCode, submit } = useAuthSubmission();
  const linkError = searchParams.get("error") === "link_invalid" ? LINK_ERROR_MESSAGE : null;

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const isSignedIn = await submit(() =>
      getBrowserSupabaseClient().auth.signInWithPassword({
        email,
        password,
        options: { captchaToken: humanCheck.captchaToken ?? undefined },
      }),
    );
    if (!isSignedIn) {
      humanCheck.requestNewChallenge();
      return;
    }
    router.replace(toSafeRedirectPath(searchParams.get("next"), "/chat"));
    router.refresh();
  }

  return (
    <form onSubmit={signIn} className="flex flex-col gap-4" noValidate>
      {linkError && !errorMessage && <Alert tone="error">{linkError}</Alert>}
      {errorMessage && <Alert tone="error">{errorMessage}</Alert>}
      {errorCode === "email_not_confirmed" && (
        <ResendConfirmationButton email={email} humanCheck={humanCheck} />
      )}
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
        autoComplete="current-password"
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <div className="-mt-2 text-right">
        <Link href="/forgot-password" className="text-sm text-brand-700 hover:underline">
          Forgot password?
        </Link>
      </div>
      <HumanCheckField humanCheck={humanCheck} />
      <Button
        type="submit"
        isLoading={isSubmitting}
        disabled={!email || !password || !humanCheck.isSatisfied}
      >
        Sign in
      </Button>
    </form>
  );
}
