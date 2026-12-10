"use client";

import { TurnstileWidget } from "./TurnstileWidget";
import type { useHumanCheck } from "./use-human-check";

export function HumanCheckField({ humanCheck }: { humanCheck: ReturnType<typeof useHumanCheck> }) {
  if (!humanCheck.isEnabled) return null;
  return (
    <TurnstileWidget
      siteKey={humanCheck.siteKey}
      onTokenChange={humanCheck.setCaptchaToken}
      resetSignal={humanCheck.resetSignal}
    />
  );
}
