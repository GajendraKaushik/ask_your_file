"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { getBrowserSupabaseClient } from "../../lib/supabase/get-browser-supabase-client";
import { findNewPasswordProblem, MIN_PASSWORD_LENGTH } from "./password-policy";
import { useAuthSubmission } from "./use-auth-submission";

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [hasTriedSubmitting, setHasTriedSubmitting] = useState(false);
  const { isSubmitting, errorMessage, submit } = useAuthSubmission();
  const passwordProblem = findNewPasswordProblem(password);
  const confirmationProblem =
    passwordConfirmation === password ? null : "The two passwords don't match.";

  async function saveNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHasTriedSubmitting(true);
    if (passwordProblem || confirmationProblem) return;
    const isSaved = await submit(() => getBrowserSupabaseClient().auth.updateUser({ password }));
    if (!isSaved) return;
    router.replace("/chat");
    router.refresh();
  }

  return (
    <form onSubmit={saveNewPassword} className="flex flex-col gap-4" noValidate>
      {errorMessage && <Alert tone="error">{errorMessage}</Alert>}
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD_LENGTH}
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        errorMessage={hasTriedSubmitting ? passwordProblem : null}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <TextField
        label="Repeat new password"
        type="password"
        autoComplete="new-password"
        required
        errorMessage={hasTriedSubmitting ? confirmationProblem : null}
        value={passwordConfirmation}
        onChange={(event) => setPasswordConfirmation(event.target.value)}
      />
      <Button type="submit" isLoading={isSubmitting} disabled={!password || !passwordConfirmation}>
        Save new password
      </Button>
    </form>
  );
}
