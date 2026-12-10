"use client";

import { useCallback, useState } from "react";
import { publicEnv } from "../../lib/public-env";

interface HumanCheck {
  /** False when no Turnstile site key is configured (local development). */
  isEnabled: boolean;
  siteKey: string;
  captchaToken: string | null;
  /** True when the form may be submitted as far as the human check is concerned. */
  isSatisfied: boolean;
  setCaptchaToken: (token: string | null) => void;
  resetSignal: number;
  /** Request a fresh challenge; Turnstile tokens can be used only once. */
  requestNewChallenge: () => void;
}

export function useHumanCheck(): HumanCheck {
  const siteKey = publicEnv.turnstileSiteKey ?? "";
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const requestNewChallenge = useCallback(() => setResetSignal((value) => value + 1), []);
  const isEnabled = siteKey.length > 0;

  return {
    isEnabled,
    siteKey,
    captchaToken,
    isSatisfied: !isEnabled || captchaToken !== null,
    setCaptchaToken,
    resetSignal,
    requestNewChallenge,
  };
}
