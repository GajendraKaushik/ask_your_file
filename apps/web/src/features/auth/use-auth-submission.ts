"use client";

import { useCallback, useState } from "react";
import { describeAuthError } from "./describe-auth-error";

interface AuthErrorLike {
  code?: string;
  status?: number;
}

/** Tracks one auth request at a time and turns its failure into a readable message. */
export function useAuthSubmission() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const submit = useCallback(
    async (request: () => Promise<{ error: AuthErrorLike | null }>): Promise<boolean> => {
      setIsSubmitting(true);
      setErrorMessage(null);
      setErrorCode(null);
      try {
        const { error } = await request();
        if (!error) return true;
        setErrorMessage(describeAuthError(error));
        setErrorCode(error.code ?? null);
        return false;
      } catch {
        setErrorMessage(describeAuthError({ status: 0 }));
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [],
  );

  return { isSubmitting, errorMessage, errorCode, submit };
}
